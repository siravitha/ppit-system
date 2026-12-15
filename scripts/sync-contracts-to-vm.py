import os, time, base64, getpass, paramiko

HOST = os.environ.get('PPIT_DEPLOY_HOST', '10.188.120.149')
USER = os.environ.get('PPIT_DEPLOY_USER', 'siravith')
PASS = os.environ.get('PPIT_DEPLOY_PASS') or getpass.getpass(f'SSH password for {USER}@{HOST}: ')
LOCAL_DIR = r'c:\ppit-doc\สัญญาจริง'
REMOTE_DIR = '/opt/ppit-doc/สัญญาจริง'

def connect():
  c = paramiko.SSHClient()
  c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
  c.connect(HOST, username=USER, password=PASS, timeout=20)
  c.get_transport().set_keepalive(10)
  return c

def main():
  c = connect()
  _, out, _ = c.exec_command(f'mkdir -p "{REMOTE_DIR}" && ls -l "{REMOTE_DIR}"')
  existing = out.read().decode('utf-8', 'ignore')

  files = sorted([f for f in os.listdir(LOCAL_DIR) if f.lower().endswith('.pdf')])
  total = len(files)
  uploaded = 0
  skipped = 0

  for idx, fname in enumerate(files, 1):
    lpath = os.path.join(LOCAL_DIR, fname)
    lsize = os.path.getsize(lpath)
    if fname in existing and str(lsize) in existing:
      skipped += 1
      continue

    with open(lpath, 'rb') as f:
      data = f.read()

    rpath_b64 = base64.b64encode(f"{REMOTE_DIR}/{fname}".encode('utf-8')).decode('ascii')
    remote_cmd = f"python3 -c \"import sys,base64; p=base64.b64decode('{rpath_b64}').decode('utf-8'); open(p,'wb').write(sys.stdin.buffer.read())\""

    for attempt in range(1, 4):
      try:
        print(f"[{idx}/{total}] Uploading {fname} ({lsize/1024/1024:.1f} MB) try {attempt}...", flush=True)
        chan = c.get_transport().open_session()
        chan.exec_command(remote_cmd)
        pos = 0
        while pos < len(data):
          chunk = data[pos:pos + 16384]
          chan.sendall(chunk)
          pos += len(chunk)
        chan.shutdown_write()
        rc = chan.recv_exit_status()
        if rc == 0:
          uploaded += 1
          print(f"  OK ({idx}/{total})", flush=True)
          break
        else:
          err = chan.recv_stderr(2048).decode('utf-8', 'ignore')
          raise RuntimeError(f"exit {rc}: {err}")
      except Exception as e:
        print(f"  RETRY ({e})", flush=True)
        try: c.close()
        except: pass
        time.sleep(2)
        c = connect()
  print(f"Done: {uploaded} uploaded, {skipped} skipped (total {total})", flush=True)
  c.close()

if __name__ == '__main__':
  main()
