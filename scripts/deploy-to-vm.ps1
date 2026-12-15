# Safe deploy wrapper — delegates to scripts/deploy.py (reads credentials from .deploy.env or env vars)
$ErrorActionPreference = "Stop"
python "$PSScriptRoot\deploy.py" @args
