"""
Safe production deployment script for PPIT Doc.
Usage:
  npm run deploy                # build client -> run isolated local tests -> upload -> restart -> read-only smoke check
  python scripts/deploy.py --skip-tests

Reads connection config from environment variables or gitignored `.deploy.env`:
  PPIT_DEPLOY_HOST=10.188.120.149
  PPIT_DEPLOY_USER=siravith
  PPIT_DEPLOY_PASS=...
  PPIT_PUBLIC_URL=https://183.89.207.216:3443

NEVER runs mutating tests on production. Preserves data/, uploads/, and สัญญาจริง/ on the VM.
"""
import argparse
import getpass
import os
import ssl
import subprocess
import sys
import tarfile
import tempfile
import urllib.request
from pathlib import Path

import paramiko

ROOT = Path(__file__).resolve().parent.parent


def load_deploy_env():
    env_file = ROOT / ".deploy.env"
    if not env_file.exists():
        return
    for raw in env_file.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        os.environ.setdefault(k.strip(), v.strip())


def run_local(cmd, label):
    print(f"\n==> {label}", flush=True)
    res = subprocess.run(cmd, cwd=str(ROOT), shell=True)
    if res.returncode != 0:
        raise SystemExit(f"Failed at step: {label} (exit {res.returncode})")


def build_archive(archive_path: Path):
    include_paths = ["server", "client/dist", "package.json", "package-lock.json", "tests", "tools"]
    with tarfile.open(archive_path, "w:gz") as tf:
        for rel in include_paths:
            full = ROOT / rel
            if full.exists():
                tf.add(full, arcname=rel)


def smoke_check_public(url: str):
    if not url:
        return
    target = url.rstrip("/") + "/api/public/brand"
    ctx = ssl._create_unverified_context()
    req = urllib.request.Request(target, method="GET")
    with urllib.request.urlopen(req, timeout=10, context=ctx) as resp:
        if resp.status != 200:
            raise RuntimeError(f"Public smoke check returned HTTP {resp.status}")
        print(f"Public smoke check OK: {target} -> HTTP {resp.status}", flush=True)


def main():
    parser = argparse.ArgumentParser(description="Safe deploy for PPIT Doc")
    parser.add_argument("--skip-tests", action="store_true", help="Skip isolated local tests before deploy")
    parser.add_argument("--skip-build", action="store_true", help="Skip client Vite build")
    args = parser.parse_args()

    load_deploy_env()
    host = os.environ.get("PPIT_DEPLOY_HOST", "10.188.120.149")
    user = os.environ.get("PPIT_DEPLOY_USER", "siravith")
    password = os.environ.get("PPIT_DEPLOY_PASS") or getpass.getpass(f"SSH password for {user}@{host}: ")
    remote_dir = os.environ.get("PPIT_DEPLOY_DIR", "/opt/ppit-doc")
    public_url = os.environ.get("PPIT_PUBLIC_URL", "https://183.89.207.216:3443")

    if not args.skip_build:
        run_local("npm run build:client", "1. Building React client")

    if not args.skip_tests:
        run_local("npm test", "2. Running isolated local test suite (never touches live DB)")

    print(f"\n==> 3. Packaging & uploading to {user}@{host}:{remote_dir}", flush=True)
    with tempfile.TemporaryDirectory() as tmp:
        archive = Path(tmp) / "ppit-deploy.tar.gz"
        build_archive(archive)
        remote_archive = "/tmp/ppit-deploy.tar.gz"

        client = paramiko.SSHClient()
        client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
        client.connect(host, username=user, password=password, timeout=15)
        try:
            sftp = client.open_sftp()
            sftp.put(str(archive), remote_archive)
            sftp.close()

            remote_cmd = (
                f"set -e\n"
                f"rm -rf {remote_dir}/client/dist/assets\n"
                f"tar -xzf {remote_archive} -C {remote_dir}\n"
                f"rm -f {remote_archive}\n"
                f"cd {remote_dir}\n"
                f"LOCK_HASH=$(sha256sum package-lock.json | awk '{{print $1}}')\n"
                f"PREV_HASH=$(cat .deploy-lock.sha256 2>/dev/null || true)\n"
                f"if [ \"$LOCK_HASH\" != \"$PREV_HASH\" ] || [ ! -d node_modules/@simplewebauthn/server ] || [ ! -d node_modules/tesseract.js ] || [ ! -d node_modules/thai-data ]; then\n"
                f"  npm install --omit=dev --no-audit --no-fund\n"
                f"  echo \"$LOCK_HASH\" > .deploy-lock.sha256\n"
                f"fi\n"
                f"sudo -S systemctl restart ppit-doc\n"
                f"sleep 2\n"
                f"systemctl is-active ppit-doc\n"
                f"curl -fsS http://127.0.0.1:3000/api/public/brand >/dev/null && echo 'LOCAL_HEALTH:OK'\n"
            )
            stdin, stdout, stderr = client.exec_command(remote_cmd, timeout=180)
            stdin.write(password + "\n")
            stdin.flush()
            out = stdout.read().decode(errors="replace").strip()
            err = stderr.read().decode(errors="replace").strip()
            rc = stdout.channel.recv_exit_status()
            print(out, flush=True)
            if rc != 0:
                print(err, file=sys.stderr)
                raise SystemExit(f"Remote deploy failed with exit code {rc}")
        finally:
            client.close()

    print("\n==> 4. Verifying public endpoint (read-only)", flush=True)
    smoke_check_public(public_url)
    print("\nDeploy completed cleanly!", flush=True)


if __name__ == "__main__":
    main()
