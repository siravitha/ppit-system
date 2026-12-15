const workspacePorts = new Map([
  [3001, { key: 'sale', name: 'PPIT Sale', path: '/sale/login' }],
  [3002, { key: 'doc', name: 'PPIT Doc', path: '/doc/login' }],
  [3003, { key: 'egp', name: 'PPIT e-GP', path: '/egp/login' }]
]);

function workspaceEntry(req) {
  if (process.env.PPIT_WORKSPACE_PORTS !== '1') return undefined;
  return workspacePorts.get(req.socket.localPort);
}

function requireEntryPermission(req, res, permissions) {
  const entry = workspaceEntry(req);
  if (!entry || permissions[`workspace_${entry.key}`]) return true;
  res.status(403).json({
    code: 'WORKSPACE_ACCESS_DENIED',
    error: `บัญชีนี้ไม่มีสิทธิ์เข้า ${entry.name}`
  });
  return false;
}

module.exports = { workspacePorts, workspaceEntry, requireEntryPermission };
