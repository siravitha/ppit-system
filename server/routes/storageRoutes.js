const fs = require('fs');
const os = require('os');
const path = require('path');
const multer = require('multer');
const { db, logActivity } = require('../db');
const { authenticate, requirePermission } = require('../auth');

const ROOT_DIR = path.join(__dirname, '..', '..');

const STORAGE_ROOTS = {
  source: {
    key: 'source',
    label: 'โฟลเดอร์ สัญญาจริง/',
    relPrefix: 'สัญญาจริง',
    dir: path.resolve(ROOT_DIR, 'สัญญาจริง')
  },
  uploads: {
    key: 'uploads',
    label: 'uploads/contracts/',
    relPrefix: 'uploads/contracts',
    dir: path.resolve(ROOT_DIR, 'uploads', 'contracts')
  }
};

const PREVIEWABLE_EXTS = new Set(['.pdf', '.png', '.jpg', '.jpeg', '.webp']);

function normalizeSlashes(p) {
  return String(p || '').replace(/\\/g, '/').replace(/^\/+/, '').replace(/\/+$/, '');
}

function resolveSafeTarget(rootKey, subPath = '') {
  const root = STORAGE_ROOTS[String(rootKey || 'source')];
  if (!root) {
    const err = new Error('ไม่พบหมวดโฟลเดอร์ที่ระบุ');
    err.status = 400;
    throw err;
  }

  const raw = String(subPath || '');
  if (raw.includes('\0')) {
    const err = new Error('เส้นทางโฟลเดอร์ไม่ถูกต้อง');
    err.status = 400;
    throw err;
  }

  const cleanSub = normalizeSlashes(raw);
  const segments = cleanSub ? cleanSub.split('/').filter(Boolean) : [];
  if (segments.some((s) => s === '..' || s === '.')) {
    const err = new Error('ไม่อนุญาตให้เข้าถึงเส้นทางนอกโฟลเดอร์ที่กำหนด');
    err.status = 400;
    throw err;
  }

  const fullPath = segments.length ? path.resolve(root.dir, ...segments) : root.dir;
  if (fullPath !== root.dir && !fullPath.startsWith(root.dir + path.sep)) {
    const err = new Error('เส้นทางโฟลเดอร์ไม่ถูกต้อง');
    err.status = 400;
    throw err;
  }

  const normalizedSub = segments.join('/');
  const relPath = normalizedSub ? `${root.relPrefix}/${normalizedSub}` : root.relPrefix;
  return { root, subPath: normalizedSub, segments, fullPath, relPath };
}

function getRootStats(rootDir, depth = 0) {
  if (!fs.existsSync(rootDir)) return { fileCount: 0, totalSize: 0 };
  let fileCount = 0;
  let totalSize = 0;
  try {
    const entries = fs.readdirSync(rootDir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;
      const full = path.join(rootDir, entry.name);
      if (entry.isDirectory()) {
        if (depth < 3) {
          const sub = getRootStats(full, depth + 1);
          fileCount += sub.fileCount;
          totalSize += sub.totalSize;
        }
      } else if (entry.isFile()) {
        try {
          const st = fs.statSync(full);
          fileCount += 1;
          totalSize += st.size || 0;
        } catch {}
      }
    }
  } catch {}
  return { fileCount, totalSize };
}

function buildLinkedContractMap() {
  const byPath = new Map();
  const byName = new Map();

  const contracts = db
    .prepare(`SELECT id, ref_no, contract_no, agency, file_path, file_name FROM contracts ORDER BY id DESC`)
    .all();

  for (const c of contracts) {
    const info = {
      contractId: c.id,
      ref_no: c.ref_no || '',
      contract_no: c.contract_no || '',
      agency: c.agency || ''
    };
    const fp = normalizeSlashes(c.file_path).toLowerCase();
    if (fp) byPath.set(fp, info);
    const fn = String(c.file_name || '').trim().toLowerCase();
    if (fn && !byName.has(fn)) byName.set(fn, info);
  }

  const attachments = db
    .prepare(
      `SELECT a.contract_id, a.file_path, c.ref_no, c.contract_no, c.agency
       FROM contract_attachments a
       JOIN contracts c ON a.contract_id = c.id`
    )
    .all();

  for (const a of attachments) {
    const fp = normalizeSlashes(a.file_path).toLowerCase();
    if (fp && !byPath.has(fp)) {
      byPath.set(fp, {
        contractId: a.contract_id,
        ref_no: a.ref_no || '',
        contract_no: a.contract_no || '',
        agency: a.agency || '',
        isAttachment: true
      });
    }
  }

  return { byPath, byName };
}

function findLinkedContractsSet() {
  const linked = new Map();
  for (const c of db.prepare(`SELECT id, contract_no, file_path FROM contracts WHERE file_path != ''`).all()) {
    linked.set(normalizeSlashes(c.file_path).toLowerCase(), `สัญญาเลขที่ ${c.contract_no}`);
  }
  for (const a of db
    .prepare(
      `SELECT a.file_path, c.contract_no FROM contract_attachments a JOIN contracts c ON a.contract_id = c.id WHERE a.file_path != ''`
    )
    .all()) {
    const key = normalizeSlashes(a.file_path).toLowerCase();
    if (!linked.has(key)) linked.set(key, `เอกสารแนบของสัญญาเลขที่ ${a.contract_no}`);
  }
  return linked;
}

const storageUpload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, os.tmpdir()),
    filename: (req, file, cb) => cb(null, `ppit-st-${Date.now()}-${Math.round(Math.random() * 1e6)}`)
  }),
  limits: { fileSize: 50 * 1024 * 1024, files: 30 }
});

function registerStorageRoutes(app) {
  app.get('/api/contracts/storage/list', authenticate, (req, res) => {
    try {
      const rootKey = String(req.query.root || 'source');
      const subPath = String(req.query.path || '');
      const q = String(req.query.q || '').trim().toLowerCase();

      const target = resolveSafeTarget(rootKey, subPath);
      const roots = Object.values(STORAGE_ROOTS).map((r) => ({
        key: r.key,
        label: r.label,
        relPrefix: r.relPrefix,
        exists: fs.existsSync(r.dir),
        ...getRootStats(r.dir)
      }));

      const breadcrumbs = [{ name: target.root.relPrefix, path: '' }];
      let acc = '';
      for (const seg of target.segments) {
        acc = acc ? `${acc}/${seg}` : seg;
        breadcrumbs.push({ name: seg, path: acc });
      }

      if (!fs.existsSync(target.fullPath)) {
        return res.json({
          roots,
          currentRoot: target.root.key,
          currentPath: target.subPath,
          displayPath: target.relPath,
          absPath: target.fullPath,
          breadcrumbs,
          folders: [],
          files: []
        });
      }

      const stat = fs.statSync(target.fullPath);
      if (!stat.isDirectory()) {
        return res.status(400).json({ error: 'เส้นทางที่ระบุไม่ใช่โฟลเดอร์' });
      }

      const { byPath, byName } = buildLinkedContractMap();
      const entries = fs.readdirSync(target.fullPath, { withFileTypes: true });
      const folders = [];
      const files = [];

      for (const entry of entries) {
        if (entry.name.startsWith('.')) continue;
        const entryFull = path.join(target.fullPath, entry.name);
        const entrySub = target.subPath ? `${target.subPath}/${entry.name}` : entry.name;
        const entryRel = `${target.root.relPrefix}/${entrySub}`;

        if (entry.isDirectory()) {
          let itemCount = 0;
          let mtimeMs = 0;
          try {
            const st = fs.statSync(entryFull);
            mtimeMs = st.mtimeMs || 0;
            itemCount = fs.readdirSync(entryFull).filter((n) => !n.startsWith('.')).length;
          } catch {}
          folders.push({
            name: entry.name,
            path: entrySub,
            relPath: entryRel,
            itemCount,
            mtimeMs
          });
        } else if (entry.isFile()) {
          let size = 0;
          let mtimeMs = 0;
          try {
            const st = fs.statSync(entryFull);
            size = st.size || 0;
            mtimeMs = st.mtimeMs || 0;
          } catch {}
          const ext = path.extname(entry.name).toLowerCase();
          const linkedContract =
            byPath.get(entryRel.toLowerCase()) || byName.get(entry.name.toLowerCase()) || null;

          files.push({
            name: entry.name,
            ext,
            size,
            mtimeMs,
            path: entrySub,
            relPath: entryRel,
            isPreviewable: PREVIEWABLE_EXTS.has(ext),
            linkedContract
          });
        }
      }

      folders.sort((a, b) => a.name.localeCompare(b.name, 'th'));
      files.sort((a, b) => b.mtimeMs - a.mtimeMs || a.name.localeCompare(b.name, 'th'));

      const filteredFolders = q
        ? folders.filter((f) => f.name.toLowerCase().includes(q))
        : folders;
      const filteredFiles = q
        ? files.filter(
            (f) =>
              f.name.toLowerCase().includes(q) ||
              (f.linkedContract?.contract_no || '').toLowerCase().includes(q) ||
              (f.linkedContract?.ref_no || '').toLowerCase().includes(q) ||
              (f.linkedContract?.agency || '').toLowerCase().includes(q)
          )
        : files;

      res.json({
        roots,
        currentRoot: target.root.key,
        currentPath: target.subPath,
        displayPath: target.relPath,
        absPath: target.fullPath,
        breadcrumbs,
        folders: filteredFolders,
        files: filteredFiles
      });
    } catch (err) {
      res.status(err.status || 500).json({ error: err.message });
    }
  });

  app.post('/api/contracts/storage/mkdir', authenticate, requirePermission('can_write_docs'), (req, res) => {
    try {
      const rootKey = String(req.body?.root || 'source');
      const subPath = String(req.body?.path || '');
      const folderName = String(req.body?.name || '').trim();

      if (!folderName || folderName.length > 80) {
        return res.status(400).json({ error: 'กรุณาระบุชื่อโฟลเดอร์ (ไม่เกิน 80 ตัวอักษร)' });
      }
      if (/[<>:"/\\|?*\0]/.test(folderName) || folderName === '.' || folderName === '..') {
        return res.status(400).json({ error: 'ชื่อโฟลเดอร์มีอักขระที่ไม่อนุญาต (< > : " / \\ | ? *)' });
      }

      const parent = resolveSafeTarget(rootKey, subPath);
      const childSub = parent.subPath ? `${parent.subPath}/${folderName}` : folderName;
      const child = resolveSafeTarget(rootKey, childSub);

      if (!fs.existsSync(parent.fullPath)) {
        fs.mkdirSync(parent.fullPath, { recursive: true });
      }
      if (fs.existsSync(child.fullPath)) {
        return res.status(409).json({ error: `โฟลเดอร์ "${folderName}" มีอยู่แล้ว` });
      }

      fs.mkdirSync(child.fullPath, { recursive: false });
      logActivity(req.user, 'CREATE', 'contracts', null, `สร้างโฟลเดอร์เก็บไฟล์สัญญา: ${child.relPath}`, req);
      res.status(201).json({ ok: true, path: child.subPath, relPath: child.relPath });
    } catch (err) {
      res.status(err.status || 500).json({ error: err.message });
    }
  });

  app.post(
    '/api/contracts/storage/upload',
    authenticate,
    requirePermission('can_write_docs'),
    storageUpload.array('files', 30),
    (req, res) => {
      const tempFiles = req.files || [];
      try {
        if (!tempFiles.length) {
          return res.status(400).json({ error: 'กรุณาเลือกไฟล์อย่างน้อย 1 ไฟล์' });
        }
        const rootKey = String(req.body?.root || 'source');
        const subPath = String(req.body?.path || '');
        const target = resolveSafeTarget(rootKey, subPath);

        if (!fs.existsSync(target.fullPath)) {
          fs.mkdirSync(target.fullPath, { recursive: true });
        }

        const uploaded = [];
        for (const f of tempFiles) {
          const originalUtf8 = Buffer.from(f.originalname, 'latin1').toString('utf8');
          const ext = path.extname(originalUtf8);
          const rawBase = path.basename(originalUtf8, ext).replace(/[<>:"/\\|?*\0]/g, '_').trim() || 'document';
          const cleanBase = rawBase.slice(0, 140);

          let finalName = `${cleanBase}${ext}`;
          let destPath = path.join(target.fullPath, finalName);
          let seq = 2;
          while (fs.existsSync(destPath)) {
            finalName = `${cleanBase}-${seq}${ext}`;
            destPath = path.join(target.fullPath, finalName);
            seq += 1;
          }

          fs.copyFileSync(f.path, destPath);
          const relPath = `${target.relPath}/${finalName}`;
          uploaded.push({ name: finalName, relPath, size: f.size });
        }

        logActivity(
          req.user,
          'UPLOAD',
          'contracts',
          null,
          `อัปโหลดไฟล์เข้าโฟลเดอร์ ${target.relPath} จำนวน ${uploaded.length} ไฟล์`,
          req
        );
        res.status(201).json({ ok: true, uploaded });
      } catch (err) {
        res.status(err.status || 500).json({ error: err.message });
      } finally {
        for (const f of tempFiles) {
          try {
            if (f.path && fs.existsSync(f.path)) fs.unlinkSync(f.path);
          } catch {}
        }
      }
    }
  );

  app.delete('/api/contracts/storage/item', authenticate, requirePermission('can_delete'), (req, res) => {
    try {
      const rootKey = String(req.body?.root || req.query?.root || 'source');
      const subPath = String(req.body?.path || req.query?.path || '');
      if (!subPath.trim()) {
        return res.status(400).json({ error: 'ไม่อนุญาตให้ลบโฟลเดอร์หลัก' });
      }

      const target = resolveSafeTarget(rootKey, subPath);
      if (!fs.existsSync(target.fullPath)) {
        return res.status(404).json({ error: 'ไม่พบไฟล์หรือโฟลเดอร์ที่ระบุ' });
      }

      const st = fs.statSync(target.fullPath);
      if (st.isDirectory()) {
        const inside = fs.readdirSync(target.fullPath).filter((n) => !n.startsWith('.'));
        if (inside.length > 0) {
          return res.status(409).json({
            error: `โฟลเดอร์ "${path.basename(target.fullPath)}" ยังมีไฟล์อยู่ ${inside.length} รายการ กรุณาลบหรือย้ายไฟล์ออกก่อน`
          });
        }
        fs.rmdirSync(target.fullPath);
        logActivity(req.user, 'DELETE', 'contracts', null, `ลบโฟลเดอร์ว่าง: ${target.relPath}`, req);
        return res.json({ ok: true });
      }

      const linkedMap = findLinkedContractsSet();
      const linkedDesc = linkedMap.get(target.relPath.toLowerCase());
      if (linkedDesc) {
        return res.status(409).json({
          error: `ไม่สามารถลบไฟล์นี้ได้ เนื่องจากกำลังผูกอยู่กับ${linkedDesc} (กรุณาลบผ่านหน้าทะเบียนสัญญา)`
        });
      }

      fs.unlinkSync(target.fullPath);
      logActivity(req.user, 'DELETE', 'contracts', null, `ลบไฟล์จากโฟลเดอร์: ${target.relPath}`, req);
      res.json({ ok: true });
    } catch (err) {
      res.status(err.status || 500).json({ error: err.message });
    }
  });
}

module.exports = {
  registerStorageRoutes
};
