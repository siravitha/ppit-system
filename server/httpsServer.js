const fs = require('fs');
const path = require('path');
const https = require('https');
const { DATA_DIR } = require('./db');

const PFX_PATH = path.join(DATA_DIR, 'ssl', 'ppit-doc.pfx');
const PFX_PASS_FILE = path.join(DATA_DIR, 'ssl', 'pfx.pass');
const HTTPS_PORT = parseInt(process.env.HTTPS_PORT || '3443', 10);
const LEGACY_PASSPHRASE = 'ppitdoc';

let started = false;

/**
 * Passphrase resolution order:
 *   1. env PPIT_PFX_PASSPHRASE
 *   2. data/ssl/pfx.pass (plain text file, keep it out of git / chmod 600)
 *   3. legacy shipped default (still works for the existing certificate, but warns)
 */
function resolvePassphrase() {
  if (process.env.PPIT_PFX_PASSPHRASE) return { value: process.env.PPIT_PFX_PASSPHRASE, legacy: false };
  try {
    if (fs.existsSync(PFX_PASS_FILE)) {
      return { value: fs.readFileSync(PFX_PASS_FILE, 'utf8').trim(), legacy: false };
    }
  } catch {}
  return { value: LEGACY_PASSPHRASE, legacy: true };
}

function startHttpsServer(app) {
  if (started || process.env.PPIT_WORKSPACE_PORTS === '1') return null;
  if (!fs.existsSync(PFX_PATH)) return null;
  started = true;

  try {
    const pfx = fs.readFileSync(PFX_PATH);
    const pass = resolvePassphrase();
    if (pass.legacy) {
      console.warn(
        '[HTTPS] WARNING: using the legacy default PFX passphrase. Set PPIT_PFX_PASSPHRASE or data/ssl/pfx.pass ' +
          'after re-exporting the certificate with a new passphrase.'
      );
    }
    const server = https.createServer({ pfx, passphrase: pass.value }, app);
    server.on('error', (err) => {
      if (err.code !== 'EADDRINUSE') {
        console.warn('[HTTPS] Server warning:', err.message);
      }
    });
    server.listen(HTTPS_PORT, '0.0.0.0', () => {
      console.log(`  HTTPS:   https://localhost:${HTTPS_PORT}`);
    });
    return server;
  } catch (err) {
    console.warn('[HTTPS] Failed to start:', err.message);
    return null;
  }
}

module.exports = { startHttpsServer, HTTPS_PORT, resolvePassphrase };
