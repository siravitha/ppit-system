const fs = require('fs');
const path = require('path');
const multer = require('multer');
const { db, logActivity, getSetting, setSetting } = require('../db');
const { authenticate, requirePermission } = require('../auth');
const { computeFileSha256, extractContractFieldsFromPdf } = require('../pdfExtractor');
const { rescanSourceFolder } = require('../importContracts');
const { evaluateContractChecklist } = require('../checklist');
const aiClient = require('../aiClient');
const { reviewContractWithAi } = require('../../ppit-doc/server/contractAiReview');
const {
  scanContractOcr,
  splitContractPdfSections,
  startBatchOcr,
  getBatchOcrStatus
} = require('../contractScanner');

const ROOT_DIR = path.join(__dirname, '..', '..');

function registerScannerAndAiRoutes(app, { adminOnly }) {
  app.post('/api/contracts/:id/ai-review', authenticate, requirePermission('page_contracts'), async (req, res) => {
    try {
      const result = await reviewContractWithAi(req.params.id);
      logActivity(
        req.user,
        'AI_REVIEW',
        'contracts',
        result.contract_id,
        'ตรวจทานข้อมูลทะเบียนสัญญาด้วย Local AI',
        req
      );
      res.json({ ok: true, ...result });
    } catch (err) {
      const status = Number.isInteger(err.statusCode) ? err.statusCode : 502;
      res.status(status).json({ error: err.message || 'ไม่สามารถตรวจทานข้อมูลสัญญาด้วย Local AI ได้' });
    }
  });

  // =========================
  // PDF AUTO-EXTRACT, OCR & SPLIT-SECTIONS
  // =========================
  app.post('/api/contracts/auto-extract-all', authenticate, async (req, res) => {
    try {
      const rows = db.prepare(`SELECT * FROM contracts WHERE file_path != ''`).all();
      let extractedCount = 0;
      let flaggedCount = 0;

      for (const c of rows) {
        const fullPath = path.resolve(ROOT_DIR, c.file_path);
        if (!fs.existsSync(fullPath)) continue;

        const hash = c.file_hash || computeFileSha256(fullPath);
        const extracted = await extractContractFieldsFromPdf(fullPath);

        const nextVal = Number(c.contract_value) > 0 ? c.contract_value : (extracted.contract_value || 0);
        const nextSign = c.sign_date || extracted.sign_date || '';
        const nextDeliv = c.delivery_date || extracted.delivery_date || '';
        const nextGuarAmt = Number(c.guarantee_amount) > 0 ? c.guarantee_amount : (extracted.guarantee_amount || 0);
        const needsReview = !nextVal || !nextSign || !c.warranty_end_date ? 1 : 0;

        if (extracted.contract_value || extracted.sign_date || extracted.delivery_date || extracted.guarantee_amount) {
          extractedCount++;
        }
        if (needsReview) flaggedCount++;

        db.prepare(
          `UPDATE contracts
           SET file_hash = ?, contract_value = ?, sign_date = ?, delivery_date = ?,
               guarantee_amount = ?, needs_review = ?
           WHERE id = ?`
        ).run(hash, nextVal, nextSign, nextDeliv, nextGuarAmt, needsReview, c.id);
      }

      logActivity(
        req.user,
        'IMPORT',
        'contracts',
        null,
        `สกัดข้อมูลอัตโนมัติจาก PDF (${extractedCount} ฉบับ, รอตรวจสอบ ${flaggedCount} ฉบับ)`,
        req
      );
      res.json({ ok: true, total: rows.length, extractedCount, flaggedCount });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/contracts/rescan-folder', authenticate, async (req, res) => {
    try {
      const result = await rescanSourceFolder(req.user);
      res.json({ ok: true, ...result });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/contracts/scan-all-ocr', authenticate, async (req, res) => {
    try {
      const result = await startBatchOcr(req.user, req.body || {});
      res.json({ ok: true, ...result });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get('/api/contracts/scan-all-status', authenticate, (req, res) => {
    res.json({ ok: true, ...getBatchOcrStatus() });
  });

  app.post('/api/contracts/:id/scan-ocr', authenticate, async (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      const result = await scanContractOcr(id, req.body || {});
      const updated = db.prepare(`SELECT * FROM contracts WHERE id = ?`).get(id);
      logActivity(req.user, 'OCR_SCAN', 'contracts', id, `สแกน OCR แยกหมวดเอกสารสัญญา ${updated?.contract_no || id} (${result.sections.length} หมวด)`, req);
      res.json({ ok: true, ...result, contract: updated });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.post('/api/contracts/:id/split-sections', authenticate, async (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      const result = await splitContractPdfSections(id, req.body?.sections, req.user);
      const updated = db.prepare(`SELECT * FROM contracts WHERE id = ?`).get(id);
      const attachments = db
        .prepare(`SELECT * FROM contract_attachments WHERE contract_id = ? ORDER BY id DESC`)
        .all(id);
      res.json({ ok: true, ...result, contract: updated, attachments });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // =========================
  // CONTRACT CHECKLIST & SCANNER INBOX
  // =========================
  const SCAN_INBOX_DEFAULT = path.join(ROOT_DIR, 'uploads', 'scan_inbox');
  if (!fs.existsSync(SCAN_INBOX_DEFAULT)) fs.mkdirSync(SCAN_INBOX_DEFAULT, { recursive: true });

  const uploadChecklistMulter = multer({
    storage: multer.diskStorage({
      destination: (req, file, cb) => {
        const dir = path.join(ROOT_DIR, 'uploads', 'contracts');
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        cb(null, dir);
      },
      filename: (req, file, cb) => {
        const originalUtf8 = Buffer.from(file.originalname, 'latin1').toString('utf8');
        const ext = path.extname(originalUtf8) || '.pdf';
        const base = path.basename(originalUtf8, ext).replace(/[<>:"/\\|?*]/g, '_').slice(0, 60);
        cb(null, `chk_${Date.now()}_${base}${ext}`);
      }
    }),
    limits: { fileSize: 50 * 1024 * 1024 }
  });

  function resolveScanInboxDir() {
    const custom = (getSetting('scan_inbox_dir') || '').trim();
    if (custom && fs.existsSync(custom)) return custom;
    const winScans = 'C:\\Scans';
    if (fs.existsSync(winScans)) return winScans;
    return SCAN_INBOX_DEFAULT;
  }

  app.get('/api/contracts/scan-inbox', authenticate, (req, res) => {
    try {
      const dir = resolveScanInboxDir();
      const entries = fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }) : [];
      const files = entries
        .filter((e) => e.isFile() && /\.(pdf|png|jpe?g)$/i.test(e.name))
        .map((e) => {
          const full = path.join(dir, e.name);
          const stat = fs.statSync(full);
          return {
            name: e.name,
            size: stat.size,
            mtime: stat.mtime.toISOString()
          };
        })
        .sort((a, b) => (a.mtime < b.mtime ? 1 : -1))
        .slice(0, 30);
      res.json({ ok: true, dir, files });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/contracts/scan-inbox/dir', authenticate, (req, res) => {
    const dir = String(req.body?.dir || '').trim();
    if (dir && !fs.existsSync(dir)) {
      return res.status(400).json({ error: `ไม่พบโฟลเดอร์: ${dir}` });
    }
    setSetting('scan_inbox_dir', dir);
    res.json({ ok: true, dir: resolveScanInboxDir() });
  });

  app.put('/api/contracts/:id/checklist', authenticate, (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      const contract = db.prepare(`SELECT * FROM contracts WHERE id = ?`).get(id);
      if (!contract) return res.status(404).json({ error: 'ไม่พบสัญญา' });

      const checklistObj = req.body?.checklist || {};
      const attachments = db.prepare(`SELECT * FROM contract_attachments WHERE contract_id = ?`).all(id);
      const evaluated = evaluateContractChecklist(contract, attachments, checklistObj);

      const jsonStr = JSON.stringify({
        items: evaluated.items,
        customItems: evaluated.customItems
      });

      db.prepare(
        `UPDATE contracts
         SET checklist_json = ?, completeness_status = ?, updated_at = datetime('now', 'localtime')
         WHERE id = ?`
      ).run(jsonStr, evaluated.completeness_status, id);

      const updated = db.prepare(`SELECT * FROM contracts WHERE id = ?`).get(id);
      res.json({ ok: true, contract: updated, evaluation: evaluated });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.post('/api/contracts/:id/checklist-upload', authenticate, uploadChecklistMulter.single('file'), (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      const contract = db.prepare(`SELECT * FROM contracts WHERE id = ?`).get(id);
      if (!contract) return res.status(404).json({ error: 'ไม่พบสัญญา' });

      const docType = String(req.body?.doc_type || 'อื่นๆ').trim();
      const inboxFile = String(req.body?.inbox_file || '').trim();
      let relPath = '';
      let originalName = '';

      if (req.file) {
        relPath = `uploads/contracts/${req.file.filename}`;
        originalName = Buffer.from(req.file.originalname, 'latin1').toString('utf8');
      } else if (inboxFile) {
        const dir = resolveScanInboxDir();
        const srcFull = path.resolve(dir, path.basename(inboxFile));
        if (!fs.existsSync(srcFull)) {
          return res.status(404).json({ error: `ไม่พบไฟล์ ${inboxFile} ในโฟลเดอร์สแกน` });
        }
        const destDir = path.join(ROOT_DIR, 'uploads', 'contracts');
        if (!fs.existsSync(destDir)) fs.mkdirSync(destDir, { recursive: true });
        const safeName = path.basename(inboxFile).replace(/[<>:"/\\|?*]/g, '_');
        const destName = `scan_${Date.now()}_${safeName}`;
        fs.copyFileSync(srcFull, path.join(destDir, destName));
        relPath = `uploads/contracts/${destName}`;
        originalName = path.basename(inboxFile);
      } else {
        return res.status(400).json({ error: 'กรุณาเลือกไฟล์หรือดึงจากโฟลเดอร์สแกน' });
      }

      db.prepare(
        `INSERT INTO contract_attachments (contract_id, doc_type, file_path, file_name, notes, uploaded_by)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(id, docType, relPath, originalName, `[เช็คลิสต์] ${docType}`, req.user?.id || null);

      const attachments = db.prepare(`SELECT * FROM contract_attachments WHERE contract_id = ? ORDER BY id DESC`).all(id);
      const evaluated = evaluateContractChecklist(contract, attachments);
      db.prepare(
        `UPDATE contracts
         SET checklist_json = ?, completeness_status = ?, updated_at = datetime('now', 'localtime')
         WHERE id = ?`
      ).run(JSON.stringify({ items: evaluated.items, customItems: evaluated.customItems }), evaluated.completeness_status, id);

      const updated = db.prepare(`SELECT * FROM contracts WHERE id = ?`).get(id);
      logActivity(req.user, 'UPLOAD', 'contract_attachments', id, `แนบเอกสารเช็คลิสต์ [${docType}] สัญญา ${contract.contract_no}`, req);
      res.json({ ok: true, contract: updated, attachments, evaluation: evaluated });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // =========================
  // LOCAL AI (MSI DGX / OLLAMA)
  // =========================
  app.get('/api/admin/ai-settings', ...adminOnly, async (req, res) => {
    const cfg = aiClient.getAiConfig();
    const probe =
      cfg.ai_provider === 'gemini'
        ? await aiClient.listGeminiModels(cfg.ai_gemini_base_url, cfg.ai_gemini_api_key)
        : await aiClient.listOllamaModels(cfg.ai_base_url);
    res.json({
      ok: true,
      ...aiClient.getPublicAiConfig(cfg),
      ...probe,
      pullStatus: aiClient.getPullStatus(),
      reindexStatus: aiClient.getReindexStatus()
    });
  });

  app.put('/api/admin/ai-settings', ...adminOnly, (req, res) => {
    const cfg = aiClient.saveAiConfig(req.body || {});
    aiStatusCache = { at: 0, online: false };
    logActivity(req.user, 'UPDATE', 'settings', null, `อัปเดตการตั้งค่า AI (${cfg.ai_provider})`, req);
    res.json({ ok: true, ...aiClient.getPublicAiConfig(cfg) });
  });

  app.post('/api/admin/ai-test', ...adminOnly, async (req, res) => {
    const cfg = aiClient.getAiConfig();
    const provider = String(req.body?.ai_provider || cfg.ai_provider || 'ollama').toLowerCase();
    if (provider === 'gemini') {
      const probe = await aiClient.listGeminiModels(req.body?.ai_gemini_base_url, req.body?.ai_gemini_api_key);
      if (!probe.online) {
        return res.status(502).json({ error: `ไม่สามารถเชื่อมต่อ Gemini AI (${probe.baseUrl}): ${probe.error}` });
      }
      return res.json({ ok: true, ...probe });
    }
    const url = req.body?.ai_base_url || cfg.ai_base_url;
    const probe = await aiClient.listOllamaModels(url);
    if (!probe.online) {
      return res.status(502).json({ error: `ไม่สามารถเชื่อมต่อ MSI DGX (${probe.baseUrl}): ${probe.error}` });
    }
    res.json({ ok: true, ...probe });
  });

  app.post('/api/admin/ai-pull', ...adminOnly, (req, res) => {
    try {
      const result = aiClient.startPullModel(req.body?.model, req.user);
      res.json({ ok: true, ...result });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });


  app.get('/api/admin/ai-pull-status', ...adminOnly, (req, res) => {
    res.json({ ok: true, ...aiClient.getPullStatus() });
  });

  app.post('/api/contracts/:id/ai-scan', authenticate, async (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      const result = await aiClient.analyzeContractPdfWithAi(id, req.body || {});
      const updated = db.prepare(`SELECT * FROM contracts WHERE id = ?`).get(id);
      logActivity(req.user, 'AI_SCAN', 'contracts', id, `วิเคราะห์ PDF ด้วย AI (${result.model}) สัญญา ${updated?.contract_no || id}`, req);
      res.json({ ok: true, ...result, contract: updated });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.post('/api/contracts/ai-scan-all', authenticate, async (req, res) => {
    try {
      const result = await aiClient.startBatchAiScan(req.user, req.body || {});
      res.json({ ok: true, ...result });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });


  app.get('/api/contracts/ai-scan-all-status', authenticate, (req, res) => {
    res.json({ ok: true, ...aiClient.getBatchAiScanStatus() });
  });

  app.post('/api/contracts/auto-scan-all', authenticate, async (req, res) => {
    try {
      const cfg = aiClient.getAiConfig();
      if (cfg.ai_enabled) {
        try {
          const result = await aiClient.startBatchAiScan(req.user, { onlyPending: true, ...(req.body || {}) });
          return res.json({ ok: true, engine: 'ai', ...result });
        } catch (err) {
          const ocrRes = await startBatchOcr(req.user, { onlyUnscanned: true, ...(req.body || {}) });
          return res.json({ ok: true, engine: 'ocr', fallbackReason: err.message, ...ocrRes });
        }
      }
      const ocrRes = await startBatchOcr(req.user, { onlyUnscanned: true, ...(req.body || {}) });
      res.json({ ok: true, engine: 'ocr', ...ocrRes });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.post('/api/outgoing/ai-draft', authenticate, async (req, res) => {
    try {
      const result = await aiClient.draftOfficialLetterWithAi(req.body || {});
      res.json({ ok: true, ...result });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });


  app.post('/api/outgoing/:id/ai-summary', authenticate, async (req, res) => {
    try {
      const result = await aiClient.summarizeDocForApprovalWithAi(req.params.id);
      res.json({ ok: true, ...result });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });


  let aiStatusCache = { at: 0, online: false };

  app.get('/api/ai/status', authenticate, async (req, res) => {
    const cfg = aiClient.getAiConfig();
    const ws = String(req.query?.workspace || '').trim().toLowerCase();
    const mode = String(req.query?.mode || 'chat').trim().toLowerCase();
    const isSaleWs = ws === 'sale' || ws === 'central';
    const isVoice = mode === 'voice';
    const effectiveProvider =
      isSaleWs && (isVoice || cfg.ai_sale_chat_provider === 'ollama') ? 'ollama' : cfg.ai_provider;
    const totalContracts = db.prepare(`SELECT COUNT(*) AS c FROM contracts`).get().c;
    const indexedContracts = db.prepare(`SELECT COUNT(DISTINCT contract_id) AS c FROM contract_embeddings`).get().c;

    const saleChatModel =
      effectiveProvider === 'gemini'
        ? cfg.ai_gemini_model
        : cfg.ai_sale_chat_model || cfg.ai_fast_model || cfg.ai_text_model;
    const saleVoiceModel = cfg.ai_sale_voice_model || cfg.ai_sale_model || 'openthai/openthai2.0-qwen3.8-27b';
    const activeModel = isSaleWs
      ? isVoice
        ? saleVoiceModel
        : saleChatModel
      : effectiveProvider === 'gemini'
        ? cfg.ai_gemini_model
        : cfg.ai_fast_model || cfg.ai_text_model;

    if (process.env.PPIT_TEST_ISOLATED === '1' || !cfg.ai_enabled) {
      return res.json({
        ok: true,
        enabled: cfg.ai_enabled,
        provider: effectiveProvider,
        online: false,
        model: activeModel,
        saleChatModel,
        saleVoiceModel,
        embedModel: cfg.ai_embed_model,
        indexedContracts,
        totalContracts
      });
    }

    const now = Date.now();
    let online = aiStatusCache.online;
    if (isSaleWs || now - aiStatusCache.at > 30000) {
      const probe =
        effectiveProvider === 'gemini'
          ? await aiClient.listGeminiModels(cfg.ai_gemini_base_url, cfg.ai_gemini_api_key)
          : await aiClient.listOllamaModels(cfg.ai_base_url);
      online = Boolean(probe.online);
      if (!isSaleWs) aiStatusCache = { at: now, online };
    }

    res.json({
      ok: true,
      enabled: cfg.ai_enabled,
      provider: effectiveProvider,
      online,
      model: activeModel,
      saleChatModel,
      saleVoiceModel,
      embedModel: cfg.ai_embed_model,
      indexedContracts,
      totalContracts
    });
  });

  app.post('/api/ai/chat', authenticate, async (req, res) => {
    try {
      const result = await aiClient.chatAssistantWithAi({
        message: req.body?.message,
        history: req.body?.history,
        user: req.user,
        workspace: req.body?.workspace || 'doc',
        mode: req.body?.mode || 'chat'
      });
      res.json({ ok: true, ...result });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.post('/api/ai/tts', authenticate, async (req, res) => {
    try {
      const cleaned = String(req.body?.text || '')
        .replace(/฿\s*([\d,]+(?:\.\d+)?)/g, '$1 บาท ')
        .replace(/[*#`•_]/g, ' ')
        .replace(/\bQT\b/g, 'ใบเสนอราคา ')
        .replace(/\bSO\b/g, 'ใบสั่งขาย ')
        .replace(/\bIV\b/g, 'ใบแจ้งหนี้ ')
        .replace(/\bTX\b/g, 'ใบกำกับภาษี ')
        .replace(/\bRC\b/g, 'ใบเสร็จรับเงิน ')
        .replace(/\bCN\b/g, 'ใบลดหนี้ ')
        .replace(/\bPR\b/g, 'ใบขอซื้อ ')
        .replace(/\bPO\b/g, 'ใบสั่งซื้อ ')
        .replace(/\bWO\b/g, 'ใบสั่งจ้าง ')
        .replace(/\bEXP\b/g, 'ค่าใช้จ่าย ')
        .replace(/\bAR\b/g, 'ลูกหนี้ ')
        .replace(/\bAP\b/g, 'เจ้าหนี้ ')
        .replace(/\bBOQ\b/g, 'บีโอคิว ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 900);

      if (!cleaned) {
        return res.status(400).json({ error: 'ไม่มีข้อความสำหรับอ่านออกเสียง' });
      }

      const chunks = [];
      let rest = cleaned;
      while (rest.length > 0) {
        if (rest.length <= 180) {
          chunks.push(rest);
          break;
        }
        let splitAt = rest.lastIndexOf(' ', 180);
        if (splitAt < 80) splitAt = 180;
        chunks.push(rest.slice(0, splitAt).trim());
        rest = rest.slice(splitAt).trim();
      }

      const buffers = [];
      for (const chunk of chunks) {
        const ttsUrl = `https://translate.google.com/translate_tts?ie=UTF-8&tl=th&client=tw-ob&q=${encodeURIComponent(chunk)}`;
        const upstream = await fetch(ttsUrl, {
          headers: { 'User-Agent': 'Mozilla/5.0' },
          signal: AbortSignal.timeout(6000)
        });
        if (!upstream.ok) {
          throw new Error(`TTS HTTP ${upstream.status}`);
        }
        buffers.push(Buffer.from(await upstream.arrayBuffer()));
      }

      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Cache-Control', 'no-store');
      res.send(Buffer.concat(buffers));
    } catch (err) {
      res.status(502).json({ error: err?.message || 'ไม่สามารถสร้างเสียงพูดภาษาไทยได้' });
    }
  });


  app.post('/api/admin/ai-reindex', ...adminOnly, (req, res) => {
    try {
      const result = aiClient.startReindexEmbeddings(req.user);
      res.json({ ok: true, ...result });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });


  app.get('/api/admin/ai-reindex-status', ...adminOnly, (req, res) => {
    res.json({ ok: true, ...aiClient.getReindexStatus() });
  });

  const uploadAudio = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024 } });
  app.post('/api/ai/transcribe', authenticate, uploadAudio.single('file'), async (req, res) => {
    try {
      if (!req.file) return res.status(400).json({ error: 'ไม่พบไฟล์เสียง' });
      const result = await aiClient.transcribeAudioWithWhisper(req.file.buffer, req.file.originalname || 'voice.webm');
      res.json({ ok: true, ...result });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

}

module.exports = { registerScannerAndAiRoutes };
