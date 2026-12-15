const fs = require('fs');
const path = require('path');
const { PDFParse } = require('pdf-parse');
const { db, getSetting, setSetting, logActivity } = require('./db');
const { SECTION_DOC_TYPES } = require('./contractScanner');
const { resolvePermissions } = require('./permissions');

const ROOT_DIR = path.join(__dirname, '..');
const DEFAULT_AI_URL = 'http://100.125.54.90:11434';

function getAiConfig() {
  return {
    ai_enabled: getSetting('ai_enabled', '1') === '1',
    ai_base_url: (getSetting('ai_base_url', DEFAULT_AI_URL) || DEFAULT_AI_URL).replace(/\/+$/, ''),
    ai_text_model: getSetting('ai_text_model', 'gemma3:latest') || 'gemma3:latest',
    ai_fast_model: getSetting('ai_fast_model', '') || getSetting('ai_text_model', 'gemma3:latest') || 'gemma3:latest',
    ai_vision_model: getSetting('ai_vision_model', 'gemma3:latest') || 'gemma3:latest',
    ai_embed_model: getSetting('ai_embed_model', 'bge-m3') || 'bge-m3',
    ai_whisper_url: (getSetting('ai_whisper_url', '') || '').trim(),
    ai_searxng_url: (getSetting('ai_searxng_url', 'http://100.125.54.90:8888') || '').trim().replace(/\/+$/, '')
  };
}

function saveAiConfig(body = {}) {
  if (body.ai_enabled !== undefined) setSetting('ai_enabled', body.ai_enabled ? '1' : '0');
  if (body.ai_base_url !== undefined) {
    setSetting('ai_base_url', String(body.ai_base_url || DEFAULT_AI_URL).trim().replace(/\/+$/, ''));
  }
  if (body.ai_text_model !== undefined) setSetting('ai_text_model', String(body.ai_text_model || 'gemma3:latest').trim());
  if (body.ai_fast_model !== undefined) setSetting('ai_fast_model', String(body.ai_fast_model || '').trim());
  if (body.ai_vision_model !== undefined) setSetting('ai_vision_model', String(body.ai_vision_model || 'gemma3:latest').trim());
  if (body.ai_embed_model !== undefined) setSetting('ai_embed_model', String(body.ai_embed_model || 'bge-m3').trim());
  if (body.ai_whisper_url !== undefined) setSetting('ai_whisper_url', String(body.ai_whisper_url || '').trim().replace(/\/+$/, ''));
  if (body.ai_searxng_url !== undefined) setSetting('ai_searxng_url', String(body.ai_searxng_url || '').trim().replace(/\/+$/, ''));
  return getAiConfig();
}

async function listOllamaModels(baseUrlOverride) {
  const cfg = getAiConfig();
  const baseUrl = (baseUrlOverride || cfg.ai_base_url).replace(/\/+$/, '');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 4000);
  try {
    const res = await fetch(`${baseUrl}/api/tags`, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`Ollama HTTP ${res.status}`);
    const data = await res.json();
    const models = (data.models || []).map((m) => ({
      name: m.name,
      size: m.size,
      parameter_size: m.details?.parameter_size || '',
      families: m.details?.families || []
    }));
    return { online: true, baseUrl, models };
  } catch (err) {
    return { online: false, baseUrl, models: [], error: err.message };
  } finally {
    clearTimeout(timer);
  }
}

const pullState = {
  running: false,
  model: '',
  status: '',
  error: '',
  finishedAt: null
};

function startPullModel(modelName, user = null) {
  const name = String(modelName || '').trim();
  if (!name) throw new Error('กรุณาระบุชื่อโมเดล เช่น qwen2.5vl:7b หรือ gemma3:12b');
  if (pullState.running) {
    return { started: false, message: `กำลังดาวน์โหลดโมเดล ${pullState.model} อยู่แล้ว`, state: { ...pullState } };
  }
  const cfg = getAiConfig();
  pullState.running = true;
  pullState.model = name;
  pullState.status = 'กำลังเริ่มดาวน์โหลดบน MSI DGX...';
  pullState.error = '';
  pullState.finishedAt = null;

  (async () => {
    try {
      const res = await fetch(`${cfg.ai_base_url}/api/pull`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, stream: false })
      });
      if (!res.ok) {
        const txt = await res.text();
        throw new Error(`HTTP ${res.status}: ${txt.slice(0, 200)}`);
      }
      pullState.status = `ติดตั้งโมเดล ${name} สำเร็จ`;
      logActivity(user, 'AI_PULL', 'system', null, `ดาวน์โหลดโมเดล ${name} บน MSI DGX (${cfg.ai_base_url})`);
    } catch (err) {
      pullState.error = err.message;
      pullState.status = `เกิดข้อผิดพลาด: ${err.message}`;
    } finally {
      pullState.running = false;
      pullState.finishedAt = new Date().toISOString();
    }
  })();

  return { started: true, state: { ...pullState } };
}

function getPullStatus() {
  return { ...pullState };
}

async function chatWithOllama({ model, system = '', prompt, images = [], formatJson = false, temperature = null, timeoutMs = 90000 }) {
  const cfg = getAiConfig();
  if (!cfg.ai_enabled) throw new Error('ยังไม่ได้เปิดใช้งาน Local AI (MSI DGX) ในหน้าตั้งค่า');

  const messages = [];
  if (system) messages.push({ role: 'system', content: system });
  const userMsg = { role: 'user', content: prompt };
  if (images && images.length > 0) userMsg.images = images;
  messages.push(userMsg);

  const resolvedTemp = temperature !== null && temperature !== undefined ? Number(temperature) : formatJson ? 0.05 : 0.2;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${cfg.ai_base_url}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: ctrl.signal,
      body: JSON.stringify({
        model: model || cfg.ai_text_model,
        messages,
        stream: false,
        keep_alive: '60m',
        ...(formatJson ? { format: 'json' } : {}),
        options: { temperature: resolvedTemp }
      })
    });
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`MSI DGX Ollama HTTP ${res.status}: ${txt.slice(0, 200)}`);
    }
    const data = await res.json();
    return data?.message?.content || '';
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Analyze contract PDF pages using MSI DGX Vision LLM to classify the 7 document sections
 * and extract contract value, dates, and guarantee metadata.
 */
async function analyzeContractPdfWithAi(contractId, options = {}) {
  const cfg = getAiConfig();
  if (!cfg.ai_enabled) throw new Error('กรุณาเปิดใช้งาน Local AI (MSI DGX) ในหน้าตั้งค่าก่อน');

  const contract = db.prepare(`SELECT * FROM contracts WHERE id = ?`).get(contractId);
  if (!contract) throw new Error('ไม่พบข้อมูลสัญญา');
  if (!contract.file_path) throw new Error('สัญญานี้ยังไม่มีไฟล์ PDF แนบ');

  const fullPath = path.resolve(ROOT_DIR, contract.file_path);
  if (!fs.existsSync(fullPath)) throw new Error('ไม่พบไฟล์ PDF ในระบบ');

  const buf = fs.readFileSync(fullPath);
  const parser = new PDFParse({ data: buf });
  const info = await parser.getInfo();
  const totalPages = info?.total || 0;
  const maxPages = Number(options.maxPages) > 0 ? Math.min(totalPages, Number(options.maxPages)) : Math.min(totalPages, 40);

  const systemPrompt = [
    'คุณคือผู้เชี่ยวชาญวิเคราะห์เอกสารสัญญาราชการและโรงพยาบาลของไทย',
    'จงดูภาพหน้าเอกสาร PDF นี้แล้วตอบเป็น JSON เท่านั้น ตามโครงสร้าง:',
    `{"doc_type": "<เลือก 1 ค่าจาก: ${SECTION_DOC_TYPES.join(' | ')}>", "contract_value": 0, "sign_date": "YYYY-MM-DD", "delivery_date": "YYYY-MM-DD", "guarantee_type": "", "guarantee_amount": 0, "guarantee_book_no": "", "guarantee_no": "", "guarantee_bank": ""}`,
    'หมายเหตุ: ปี พ.ศ. ให้แปลงเป็น ค.ศ. (ลบ 543) เช่น 2568 -> 2025, ถ้าไม่พบข้อมูลช่องไหนให้ใส่ 0 หรือ ""'
  ].join('\n');

  const pageResults = [];
  const mergedExtracted = {
    contract_value: 0,
    sign_date: '',
    delivery_date: '',
    guarantee_type: '',
    guarantee_amount: 0,
    guarantee_book_no: '',
    guarantee_no: '',
    guarantee_bank: ''
  };

  try {
    for (let p = 1; p <= maxPages; p++) {
      const shot = await parser.getScreenshot({ partial: [p], scale: 1.6 });
      const pngBuf = shot?.pages?.[0]?.data;
      if (!pngBuf) continue;

      const b64 = Buffer.from(pngBuf).toString('base64');
      let parsed = null;
      try {
        const raw = await chatWithOllama({
          model: cfg.ai_vision_model,
          system: systemPrompt,
          prompt: `วิเคราะห์เอกสารหน้าที่ ${p} จากทั้งหมด ${totalPages} หน้า`,
          images: [b64],
          formatJson: true,
          timeoutMs: 60000
        });
        parsed = JSON.parse(raw);
      } catch {
        parsed = null;
      }

      const docType = SECTION_DOC_TYPES.includes(parsed?.doc_type) ? parsed.doc_type : null;
      pageResults.push({ page: p, doc_type: docType });

      if (parsed) {
        if (!mergedExtracted.contract_value && Number(parsed.contract_value) > 0) {
          mergedExtracted.contract_value = Number(parsed.contract_value);
        }
        if (!mergedExtracted.sign_date && /^\d{4}-\d{2}-\d{2}$/.test(String(parsed.sign_date || ''))) {
          mergedExtracted.sign_date = parsed.sign_date;
        }
        if (!mergedExtracted.delivery_date && /^\d{4}-\d{2}-\d{2}$/.test(String(parsed.delivery_date || ''))) {
          mergedExtracted.delivery_date = parsed.delivery_date;
        }
        if (!mergedExtracted.guarantee_type && parsed.guarantee_type) {
          mergedExtracted.guarantee_type = parsed.guarantee_type;
        }
        if (!mergedExtracted.guarantee_amount && Number(parsed.guarantee_amount) > 0) {
          mergedExtracted.guarantee_amount = Number(parsed.guarantee_amount);
        }
        if (!mergedExtracted.guarantee_book_no && parsed.guarantee_book_no) {
          mergedExtracted.guarantee_book_no = String(parsed.guarantee_book_no).trim();
        }
        if (!mergedExtracted.guarantee_no && parsed.guarantee_no) {
          mergedExtracted.guarantee_no = String(parsed.guarantee_no).trim();
        }
        if (!mergedExtracted.guarantee_bank && parsed.guarantee_bank) {
          mergedExtracted.guarantee_bank = String(parsed.guarantee_bank).trim();
        }
      }
    }
  } finally {
    await parser.destroy();
  }

  // Group consecutive pages into sections
  const sections = [];
  let active = null;
  for (const pr of pageResults) {
    const type = pr.doc_type || (active ? active.doc_type : 'สัญญา');
    if (active && active.doc_type === type) {
      active.end_page = pr.page;
    } else {
      if (active) sections.push(active);
      active = { doc_type: type, start_page: pr.page, end_page: pr.page, confidence: 95 };
    }
  }
  if (active) sections.push(active);

  const nextVal = Number(contract.contract_value) > 0 ? contract.contract_value : mergedExtracted.contract_value;
  const nextSign = contract.sign_date || mergedExtracted.sign_date;
  const nextDeliv = contract.delivery_date || mergedExtracted.delivery_date;
  const nextGuarType =
    contract.guarantee_type && contract.guarantee_type !== 'ไม่มี'
      ? contract.guarantee_type
      : (mergedExtracted.guarantee_type || 'ไม่มี');
  const nextGuarAmt = Number(contract.guarantee_amount) > 0 ? contract.guarantee_amount : mergedExtracted.guarantee_amount;
  const nextGuarBookNo = contract.guarantee_book_no || mergedExtracted.guarantee_book_no;
  const nextGuarNo = contract.guarantee_no || mergedExtracted.guarantee_no;
  const nextGuarBank = contract.guarantee_bank || mergedExtracted.guarantee_bank;

  db.prepare(
    `UPDATE contracts
     SET page_count = ?, doc_sections_json = ?, ocr_status = 'ai_scanned',
         contract_value = ?, sign_date = ?, delivery_date = ?,
         guarantee_type = ?, guarantee_amount = ?, guarantee_book_no = ?, guarantee_no = ?, guarantee_bank = ?,
         needs_review = 1, updated_at = datetime('now', 'localtime')
     WHERE id = ?`
  ).run(
    totalPages,
    JSON.stringify(sections),
    nextVal,
    nextSign,
    nextDeliv,
    nextGuarType,
    nextGuarAmt,
    nextGuarBookNo,
    nextGuarNo,
    nextGuarBank,
    contractId
  );

  return {
    contract_id: contractId,
    total_pages: totalPages,
    scanned_pages: maxPages,
    model: cfg.ai_vision_model,
    sections,
    extracted: mergedExtracted
  };
}

async function draftOfficialLetterWithAi({ subject = '', recipient = '', category = '', contractId = null, incomingId = null, notes = '' } = {}) {
  const cfg = getAiConfig();
  let contextLines = [];
  if (contractId) {
    const c = db.prepare(`SELECT * FROM contracts WHERE id = ?`).get(parseInt(contractId, 10));
    if (c) {
      contextLines.push(
        `อ้างอิงสัญญาเลขที่: ${c.contract_no} (${c.contract_type}) หน่วยงาน: ${c.agency} มูลค่า: ${c.contract_value} บาท วันลงนาม: ${c.sign_date} หลักประกัน: ${c.guarantee_type} ${c.guarantee_amount} บาท ${c.guarantee_book_no ? `เล่มที่ ${c.guarantee_book_no} ` : ''}เลขที่: ${c.guarantee_no}`
      );
    }
  }
  if (incomingId) {
    const inc = db.prepare(`SELECT * FROM incoming_documents WHERE id = ?`).get(parseInt(incomingId, 10));
    if (inc) {
      contextLines.push(`ตอบกลับหนังสือรับเลขที่: ${inc.sender_doc_no || inc.doc_number} เรื่อง: ${inc.subject} จาก: ${inc.sender_org}`);
    }
  }

  const orgName = getSetting('company_name', 'ห้างหุ้นส่วนจำกัด แปซิฟิก พลัส ไอที');
  const system = `คุณคือเจ้าหน้าที่งานสารบรรณมืออาชีพของ "${orgName}" จงร่างเฉพาะส่วน "เนื้อความ" ของหนังสือราชการภาษาไทยที่เป็นทางการ กระชับ สุภาพ ถูกต้องตามระเบียบงานสารบรรณ (ไม่ต้องใส่หัวจดหมาย เรื่อง เรียน และคำลงท้ายชื่อ)`;
  const prompt = [
    `ประเภทเอกสาร: ${category || 'หนังสือทั่วไป'}`,
    `เรื่อง: ${subject || '-'}`,
    `เรียน: ${recipient || '-'}`,
    contextLines.length ? `ข้อมูลประกอบ:\n${contextLines.join('\n')}` : '',
    notes ? `คำสั่ง/รายละเอียดเพิ่มเติม: ${notes}` : '',
    'กรุณาร่างเนื้อความหนังสือเป็นภาษาไทย (แบ่งย่อหน้าชัดเจน):'
  ]
    .filter(Boolean)
    .join('\n');

  const draft = await chatWithOllama({ model: cfg.ai_text_model, system, prompt, timeoutMs: 60000 });
  return { draft: draft.trim(), model: cfg.ai_text_model };
}

async function summarizeDocForApprovalWithAi(outgoingDocId) {
  const cfg = getAiConfig();
  const doc = db.prepare(`SELECT * FROM outgoing_documents WHERE id = ?`).get(parseInt(outgoingDocId, 10));
  if (!doc) throw new Error('ไม่พบเอกสารออก');

  let contractInfo = '';
  if (doc.reference_contract_id) {
    const c = db.prepare(`SELECT * FROM contracts WHERE id = ?`).get(doc.reference_contract_id);
    if (c) {
      const refTag = c.ref_no ? `[${c.ref_no}] ` : '';
      contractInfo = `อ้างอิงสัญญา ${refTag}${c.contract_no} (${c.agency}) มูลค่า ${c.contract_value} บาท ส่งมอบ ${c.delivery_date || '-'} หมดประกัน ${c.warranty_end_date || '-'} ค้ำประกัน ${c.guarantee_type} ${c.guarantee_amount} บาท`;
    }
  }

  const system = 'คุณคือผู้ช่วยผู้บริหาร จงสรุปสาระสำคัญของหนังสือออกฉบับนี้เป็นภาษาไทยสั้นๆ 3-5 ข้อ (Bullet points) พร้อมระบุจุดที่ควรตรวจสอบก่อนลงนามอนุมัติ';
  const prompt = [
    `เลขที่: ${doc.doc_number}`,
    `หมวด: ${doc.category}`,
    `เรื่อง: ${doc.subject}`,
    `เรียน: ${doc.recipient}`,
    contractInfo ? `ข้อมูลสัญญา: ${contractInfo}` : '',
    `เนื้อหา:\n${doc.body_content || '(ไม่มีเนื้อหาข้อความ)'}`
  ]
    .filter(Boolean)
    .join('\n');

  const summary = await chatWithOllama({ model: cfg.ai_text_model, system, prompt, timeoutMs: 60000 });
  return { summary: summary.trim(), model: cfg.ai_text_model };
}

const THAI_SEARCH_STOPWORDS = new Set([
  'ช่วย', 'ดู', 'หา', 'ค้นหา', 'แสดง', 'เปิด', 'หน่อย', 'ครับ', 'ค่ะ', 'ได้ไหม', 'ไหม', 'มี',
  'ของ', 'ที่', 'ใน', 'ระบบ', 'ทั้งหมด', 'สรุป', 'ข้อมูล', 'สัญญา', 'เรื่อง', 'เกี่ยวกับ',
  'รายละเอียด', 'ขอ', 'ให้หน่อย', 'เป็น', 'อะไร', 'บ้าง', 'เท่าไร', 'กี่', 'ฉบับ', 'หน้า',
  'คู่ค้า', 'ลูกค้า', 'หน่วยงาน', 'หน่อยครับ', 'ด้วย', 'เช็ก', 'ตรวจสอบ', 'และ', 'หรือ', 'กับ'
]);

/**
 * Extract meaningful search keywords from natural Thai/English queries.
 */
function extractSearchKeywords(text) {
  const raw = String(text || '').trim();
  if (!raw) return [];

  const found = [];
  const addToken = (tok) => {
    const t = String(tok || '').trim();
    if (t.length >= 2 && !THAI_SEARCH_STOPWORDS.has(t) && !found.includes(t)) {
      found.push(t);
    }
  };

  // Explicit control codes & numeric contract identifiers
  const codeMatches = raw.match(/PPIT-[A-Z]{2}-?\d+|CT-?\d+|\d{2,}\.\d+(?:\.\d+)?|\d{4,}/gi) || [];
  for (const m of codeMatches) addToken(m);

  // Strip punctuation other than Thai, ASCII alphanumeric, dot, hyphen
  const cleaned = raw.replace(/[^\u0E00-\u0E7Fa-zA-Z0-9.\-]/g, ' ');
  for (const part of cleaned.split(/\s+/)) {
    const trimmed = part.replace(/^[.\-]+|[.\-]+$/g, '');
    if (!trimmed || THAI_SEARCH_STOPWORDS.has(trimmed)) continue;
    addToken(trimmed);
    // Split common Thai org prefixes like รพ.อุดรธานี -> อุดรธานี
    const strippedPrefix = trimmed.replace(/^(รพ\.|โรงพยาบาล|สพป\.|สพม\.|อบจ\.|อบต\.|ทม\.|ทต\.|บจก\.|หจก\.)/, '');
    if (strippedPrefix && strippedPrefix !== trimmed) {
      addToken(strippedPrefix);
    }
  }

  return found.slice(0, 5);
}

function hasUserPermission(user, permKey) {
  if (!user || user.role === 'admin') return true;
  if (!permKey) return true;
  const perms = user.permissions || resolvePermissions(user.role, user.permissions_json);
  return Boolean(perms[permKey]);
}

/**
 * Detect explicit Thai voice/navigation commands to return a UI action alongside the AI reply.
 * Respects RBAC permissions when user is provided.
 */
function detectVoiceAction(text, user = null) {
  const t = String(text || '').trim();
  if (!t) return null;

  const isNavVerb = /(เปิด|ไป|ดู|แสดง|เข้า|ค้นหา|หา)/.test(t);
  if (!isNavVerb) return null;

  let action = null;
  let requiredPerm = null;

  if (/อนุมัติ/.test(t)) {
    action = { type: 'navigate', page: 'approvals', label: 'หน้าอนุมัติออนไลน์' };
    requiredPerm = 'page_approvals';
  } else if (/รายงาน/.test(t)) {
    action = { type: 'navigate', page: 'reports', label: 'หน้ารายงาน' };
    requiredPerm = 'page_reports';
  } else if (/หนังสือรับ/.test(t)) {
    action = { type: 'navigate', page: 'incoming', label: 'ทะเบียนหนังสือรับ' };
    requiredPerm = 'page_incoming';
  } else if (/หนังสือออก|เอกสารออก/.test(t)) {
    action = { type: 'navigate', page: 'outgoing', label: 'ทะเบียนเอกสารออก' };
    requiredPerm = 'page_outgoing';
  } else if (/(คู่ค้า|ลูกค้า|พาร์ทเนอร์|partner)/i.test(t)) {
    action = { type: 'navigate', page: 'partners', label: 'คู่ค้า & ลูกค้า' };
    requiredPerm = 'page_partners';
  } else if (/แจ้งเตือน|กำหนดการ/.test(t)) {
    action = { type: 'navigate', page: 'alerts', label: 'ศูนย์แจ้งเตือน' };
    requiredPerm = 'page_alerts';
  } else if (/พนักงาน|ลายเซ็น/.test(t)) {
    action = { type: 'navigate', page: 'employees', label: 'ทะเบียนพนักงาน & ลายเซ็น' };
    requiredPerm = 'page_employees';
  } else if (/ตั้งค่า|ผู้ใช้งาน/.test(t)) {
    action = { type: 'navigate', page: 'settings', label: 'ผู้ใช้งาน & ตั้งค่า' };
    requiredPerm = null;
  } else if (/หน้าแรก|ภาพรวม|แดชบอร์ด|dashboard/i.test(t)) {
    action = { type: 'navigate', page: 'dashboard', label: 'ภาพรวมระบบ' };
    requiredPerm = 'page_dashboard';
  } else if (/สัญญา/.test(t)) {
    action = { type: 'navigate', page: 'contracts', label: 'ทะเบียนสัญญา' };
    requiredPerm = 'page_contracts';
  }

  if (!action) return null;
  if (requiredPerm && !hasUserPermission(user, requiredPerm)) return null;
  return action;
}

function redactMoneyInText(text) {
  return String(text || '')
    .replace(/มูลค่า:\s*[\d,.]+\s*บาท/g, 'มูลค่า: [จำกัดสิทธิ์]')
    .replace(/หลักประกัน:\s*[^\s|]+\s*[\d,.]+\s*บาท/g, 'หลักประกัน: [จำกัดสิทธิ์]')
    .replace(/\b\d[\d,]*(?:\.\d+)?\s*บาท/g, '[จำกัดสิทธิ์]');
}

function cleanDateLabel(val) {
  return val && val !== '0000-00-00' ? val : '-';
}

/**
 * Build RBAC-filtered grounding context from SQLite + optional RAG search.
 */
async function buildAiContext({ message = '', user = null } = {}) {
  const cfg = getAiConfig();
  const userMsg = String(message || '').trim();

  const isAdmin = !user || user.role === 'admin';
  const perms = user ? user.permissions || resolvePermissions(user.role, user.permissions_json) : null;
  const canViewValues = isAdmin || Boolean(perms?.view_contract_values);
  const canSeeContracts = isAdmin || Boolean(perms?.page_contracts);
  const canSeePartners = isAdmin || Boolean(perms?.page_partners);
  const canSeeApprovals = isAdmin || Boolean(perms?.page_approvals || perms?.can_approve);
  const canSeeOutgoing = isAdmin || Boolean(perms?.page_outgoing);
  const canSeeIncoming = isAdmin || Boolean(perms?.page_incoming);

  const today = new Date().toISOString().slice(0, 10);
  const orgName = getSetting('company_name', 'ห้างหุ้นส่วนจำกัด แปซิฟิก พลัส ไอที');
  const lines = [`วันที่ปัจจุบัน: ${today} | องค์กร: ${orgName}`];

  const tokens = extractSearchKeywords(userMsg);

  if (canSeeContracts) {
    const totalContracts = db.prepare(`SELECT COUNT(*) AS c, COALESCE(SUM(contract_value),0) AS v FROM contracts`).get();
    lines.push(
      canViewValues
        ? `สถิติรวม: สัญญาทั้งหมด ${totalContracts.c} ฉบับ (มูลค่ารวม ${Number(totalContracts.v).toLocaleString()} บาท)`
        : `สถิติรวม: สัญญาทั้งหมด ${totalContracts.c} ฉบับ (บัญชีนี้ถูกจำกัดสิทธิ์การดูมูลค่าสัญญา)`
    );

    const dueDeliveries = db
      .prepare(
        `SELECT ref_no, contract_no, agency, delivery_date, contract_value
         FROM contracts
         WHERE status NOT IN ('เสร็จสิ้น','ยกเลิก')
           AND delivery_date != '' AND delivery_date != '0000-00-00'
           AND actual_delivery_date = ''
         ORDER BY delivery_date ASC LIMIT 8`
      )
      .all();
    lines.push(
      dueDeliveries.length
        ? `สัญญาที่รอส่งมอบ (${dueDeliveries.length}): ` +
          dueDeliveries
            .map((d) => `${d.ref_no ? `[${d.ref_no}] ` : ''}${d.contract_no} (${d.agency}, ส่งมอบ ${d.delivery_date})`)
            .join('; ')
        : 'สัญญาที่รอส่งมอบ: ไม่มี'
    );

    const dueGuarantees = db
      .prepare(
        `SELECT ref_no, contract_no, agency, guarantee_type, guarantee_amount, warranty_end_date
         FROM contracts
         WHERE guarantee_status = 'วางค้ำอยู่'
         ORDER BY warranty_end_date ASC LIMIT 8`
      )
      .all();
    lines.push(
      dueGuarantees.length
        ? `หลักประกันที่วางค้ำอยู่ (${dueGuarantees.length}): ` +
          dueGuarantees
            .map((g) => {
              const refTag = g.ref_no ? `[${g.ref_no}] ` : '';
              const amtTag = canViewValues ? `${g.guarantee_type} ${g.guarantee_amount} บ.` : `${g.guarantee_type} [จำกัดสิทธิ์]`;
              return `${refTag}${g.contract_no} (${g.agency}, ${amtTag}, หมดประกัน ${cleanDateLabel(g.warranty_end_date)})`;
            })
            .join('; ')
        : 'หลักประกันที่วางค้ำอยู่: ไม่มี'
    );

    if (tokens.length > 0) {
      const contractConds = [];
      const contractParams = [];
      for (const tok of tokens) {
        const like = `%${tok}%`;
        contractConds.push(
          `(ref_no LIKE ? OR contract_no LIKE ? OR agency LIKE ? OR contract_type LIKE ? OR title LIKE ? OR notes LIKE ? OR doc_sections_json LIKE ?)`
        );
        contractParams.push(like, like, like, like, like, like, like);
      }
      const matchedContracts = db
        .prepare(
          `SELECT ref_no, contract_no, contract_type, agency, contract_value, sign_date, delivery_date, warranty_end_date, guarantee_type, guarantee_amount, guarantee_status, status, completeness_status
           FROM contracts
           WHERE ${contractConds.join(' OR ')}
           ORDER BY id DESC LIMIT 8`
        )
        .all(...contractParams);

      if (matchedContracts.length) {
        lines.push(
          `สัญญาที่ค้นพบเพิ่มเติม:\n` +
            matchedContracts
              .map((c) => {
                const refTag = c.ref_no ? `[${c.ref_no}] ` : '';
                const valText = canViewValues ? `มูลค่า ${c.contract_value}` : 'มูลค่า [จำกัดสิทธิ์]';
                const gText = canViewValues
                  ? `ค้ำ ${c.guarantee_type} ${c.guarantee_amount} (${c.guarantee_status})`
                  : `ค้ำ ${c.guarantee_type} (${c.guarantee_status})`;
                return `- ${refTag}${c.contract_no} | ${c.agency} | ${c.contract_type} | ${valText} | ส่งมอบ ${cleanDateLabel(c.delivery_date)} | ประกัน ${cleanDateLabel(c.warranty_end_date)} | ${gText} | ${c.completeness_status || '-'}`;
              })
              .join('\n')
        );
      }

      const attConds = [];
      const attParams = [];
      for (const tok of tokens) {
        const like = `%${tok}%`;
        attConds.push(`(a.doc_type LIKE ? OR a.file_name LIKE ? OR a.notes LIKE ? OR c.ref_no LIKE ? OR c.contract_no LIKE ?)`);
        attParams.push(like, like, like, like, like);
      }
      const matchedAttachments = db
        .prepare(
          `SELECT a.doc_type, a.file_name, c.ref_no, c.contract_no, c.agency
           FROM contract_attachments a
           JOIN contracts c ON a.contract_id = c.id
           WHERE ${attConds.join(' OR ')}
           ORDER BY a.id DESC LIMIT 6`
        )
        .all(...attParams);
      if (matchedAttachments.length) {
        lines.push(
          `ไฟล์แนบในสัญญาที่ค้นพบ:\n` +
            matchedAttachments
              .map((a) => `- [${a.doc_type}] ${a.file_name} (สัญญา ${a.ref_no ? `[${a.ref_no}] ` : ''}${a.contract_no} - ${a.agency})`)
              .join('\n')
        );
      }
    }

    // Semantic RAG Search via Embedding Model (e.g. bge-m3) if indexed
    try {
      const ragMatches = await searchContractsSemantic(userMsg, 5);
      if (ragMatches.length) {
        lines.push(
          `ผลค้นหาเชิงความหมาย (RAG ${cfg.ai_embed_model}):\n` +
            ragMatches
              .map((r) => `- [ความตรง ${Math.round(r.score * 100)}%] ${canViewValues ? r.chunk_text : redactMoneyInText(r.chunk_text)}`)
              .join('\n')
        );
      }
    } catch {
      /* ignore RAG failure when offline */
    }
  }

  if (canSeePartners) {
    const totalPartners = db.prepare(`SELECT COUNT(*) AS c FROM partners`).get().c;
    lines.push(`ฐานข้อมูลคู่ค้า/ลูกค้า: ทั้งหมด ${totalPartners} หน่วยงาน`);

    let matchedPartners = [];
    if (tokens.length > 0) {
      const pConds = [];
      const pParams = [];
      for (const tok of tokens) {
        const like = `%${tok}%`;
        pConds.push(
          `(partner_code LIKE ? OR name LIKE ? OR short_name LIKE ? OR tax_id LIKE ? OR contact_name LIKE ? OR contact_phone LIKE ? OR phone LIKE ? OR province LIKE ? OR org_type LIKE ?)`
        );
        pParams.push(like, like, like, like, like, like, like, like, like);
      }
      matchedPartners = db
        .prepare(
          `SELECT partner_code, sector, org_type, name, tax_id, phone, contact_name, contact_phone, province
           FROM partners
           WHERE ${pConds.join(' OR ')}
           ORDER BY id DESC LIMIT 6`
        )
        .all(...pParams);
    } else if (/(คู่ค้า|ลูกค้า|หน่วยงาน|เบอร์โทร|ติดต่อ|ผู้ติดต่อ|เลขผู้เสียภาษี|partner)/i.test(userMsg)) {
      matchedPartners = db
        .prepare(
          `SELECT partner_code, sector, org_type, name, tax_id, phone, contact_name, contact_phone, province
           FROM partners
           ORDER BY id DESC LIMIT 8`
        )
        .all();
    }

    if (matchedPartners.length) {
      lines.push(
        `ข้อมูลคู่ค้า / หน่วยงานที่พบ:\n` +
          matchedPartners
            .map(
              (p) =>
                `- [${p.partner_code}] ${p.name} (${p.sector === 'government' ? 'ภาครัฐ' : 'เอกชน'}) | เลขผู้เสียภาษี: ${p.tax_id || '-'} | โทร: ${p.phone || '-'} | ผู้ติดต่อ: ${p.contact_name || '-'} ${p.contact_phone || ''} | จ.${p.province || '-'}`
            )
            .join('\n')
      );
    }
  }

  if (canSeeApprovals || canSeeOutgoing) {
    const pendingApprovals = db
      .prepare(
        `SELECT doc_number, subject, recipient, approval_status
         FROM outgoing_documents
         WHERE COALESCE(voided_at,'') = '' AND approval_status IN ('รออนุมัติ','ส่งกลับแก้ไข')
         ORDER BY id DESC LIMIT 6`
      )
      .all();
    lines.push(
      pendingApprovals.length
        ? `หนังสือออกรออนุมัติ (${pendingApprovals.length}): ` +
          pendingApprovals.map((o) => `${o.doc_number} เรื่อง ${o.subject} (${o.approval_status})`).join('; ')
        : 'หนังสือออกรออนุมัติ: ไม่มี'
    );
  }

  if (canSeeIncoming) {
    const pendingIncoming = db
      .prepare(
        `SELECT doc_number, sender_doc_no, subject, sender_org, received_date
         FROM incoming_documents
         WHERE status = 'รอตอบกลับ'
         ORDER BY id DESC LIMIT 6`
      )
      .all();
    lines.push(
      pendingIncoming.length
        ? `หนังสือรับรอตอบกลับ (${pendingIncoming.length}): ` +
          pendingIncoming.map((i) => `${i.doc_number} จาก ${i.sender_org} เรื่อง ${i.subject}`).join('; ')
        : 'หนังสือรับรอตอบกลับ: ไม่มี'
    );
  }

  // PPIT Sale multi-branch, rental schedules & pre-close audit context (RBAC-filtered)
  if (hasUserPermission(user, 'page_sale')) {
    try {
      const branches = db.prepare(`SELECT code, name FROM branches WHERE is_active = 1 ORDER BY is_headquarters DESC, code ASC`).all();
      if (branches.length > 0) {
        lines.push(`สาขาที่เปิดใช้งาน (${branches.length}): ${branches.map((b) => `${b.code} ${b.name}`).join(', ')}`);
      }
      const lowWh = db
        .prepare(
          `SELECT w.name AS warehouse_name, p.product_code, p.name AS product_name, COALESCE(ws.qty_on_hand, 0) AS qty
           FROM warehouse_stocks ws
           JOIN warehouses w ON ws.warehouse_id = w.id
           JOIN products p ON ws.product_id = p.id
           WHERE p.is_active = 1 AND p.track_stock = 1 AND COALESCE(ws.qty_on_hand, 0) <= COALESCE(p.reorder_point, 0)
           ORDER BY ws.qty_on_hand ASC LIMIT 8`
        )
        .all();
      if (lowWh.length > 0) {
        lines.push(`สต็อกใกล้หมดรายคลัง (${lowWh.length}): ${lowWh.map((x) => `${x.warehouse_name}: ${x.product_name} (เหลือ ${x.qty})`).join('; ')}`);
      }
      const dueSchedules = db
        .prepare(
          `SELECT sd.doc_number, sd.customer_name, sc.seq_no, sc.title, sc.due_date, sc.amount
           FROM sale_document_schedules sc
           JOIN sale_documents sd ON sc.doc_id = sd.id
           WHERE sc.status = 'pending' AND sd.status != 'ยกเลิก'
           ORDER BY sc.due_date ASC LIMIT 6`
        )
        .all();
      if (dueSchedules.length > 0) {
        lines.push(
          `งวดเช่า/งวดงานรอวางบิล (${dueSchedules.length}): ` +
            dueSchedules
              .map((s) => `${s.doc_number} งวด ${s.seq_no} (${s.due_date || '-'}) ${s.customer_name}${canViewValues ? ` ฿${s.amount}` : ''}`)
              .join('; ')
        );
      }
    } catch {
      // Ignore if sale tables are unavailable in isolated context
    }
  }

  if (hasUserPermission(user, 'page_accounting')) {
    try {
      const badTaxBills = db
        .prepare(
          `SELECT COUNT(*) AS cnt FROM purchase_documents
           WHERE status != 'ยกเลิก' AND vat_amount > 0 AND length(replace(coalesce(vendor_tax_id,''), '-', '')) != 13`
        )
        .get()?.cnt || 0;
      if (badTaxBills > 0) {
        lines.push(`แจ้งเตือนบัญชีก่อนปิดงวด: พบบิลซื้อมี VAT แต่เลขผู้เสียภาษีไม่ครบ 13 หลักจำนวน ${badTaxBills} ใบ`);
      }
    } catch {
      // Ignore
    }
  }

  return {
    contextBlock: lines.filter(Boolean).join('\n'),
    canViewValues,
    tokens
  };
}

/**
 * Data-aware AI Assistant Chatbot powered by MSI DGX.
 * Injects live summary + matching contracts/partners/documents from SQLite as RBAC-filtered grounding context.
 */
async function chatAssistantWithAi({ message = '', history = [], user = null } = {}) {
  const cfg = getAiConfig();
  const userMsg = String(message || '').trim();
  if (!userMsg) throw new Error('กรุณาพิมพ์ข้อความที่ต้องการสอบถาม');

  const action = detectVoiceAction(userMsg, user);
  const { contextBlock, canViewValues } = await buildAiContext({ message: userMsg, user });
  const orgName = getSetting('company_name', 'ห้างหุ้นส่วนจำกัด แปซิฟิก พลัส ไอที');

  const systemLines = [
    `คุณคือ "ผู้ช่วย AI ประจำระบบ PPIT Doc" ของ ${orgName} ทำงานบน MSI DGX`,
    'ตอบคำถามเป็นภาษาไทยที่สุภาพ กระชับ ชัดเจน โดยอ้างอิงข้อมูลจริงจากฐานข้อมูลด้านล่างนี้เท่านั้น (ห้ามแต่งเลขที่สัญญาหรือยอดเงินขึ้นมาเอง ถ้าไม่มีข้อมูลให้แจ้งตรงๆ)'
  ];
  if (!canViewValues) {
    systemLines.push(
      'หมายเหตุสิทธิ์ผู้ใช้: บัญชีนี้ถูกจำกัดไม่ให้ดูมูลค่าสัญญาหรือยอดเงิน ห้ามเปิดเผยราคา/มูลค่า/วงเงินหลักประกันใดๆ และให้แจ้งผู้ใช้ว่าไม่มีสิทธิ์ดูข้อมูลมูลค่า'
    );
  }
  systemLines.push('', '=== ข้อมูลปัจจุบันในระบบ ===', contextBlock);
  const system = systemLines.join('\n');

  const msgs = [{ role: 'system', content: system }];
  const safeHistory = Array.isArray(history) ? history.slice(-6) : [];
  for (const h of safeHistory) {
    if (h && (h.role === 'user' || h.role === 'assistant') && h.content) {
      msgs.push({ role: h.role, content: String(h.content).slice(0, 1500) });
    }
  }
  msgs.push({ role: 'user', content: userMsg });

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 60000);
  try {
    const res = await fetch(`${cfg.ai_base_url}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: ctrl.signal,
      body: JSON.stringify({
        model: cfg.ai_fast_model || cfg.ai_text_model,
        messages: msgs,
        stream: false,
        keep_alive: '60m',
        options: { temperature: 0.3 }
      })
    });
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`MSI DGX Ollama HTTP ${res.status}: ${txt.slice(0, 200)}`);
    }
    const data = await res.json();
    return { reply: (data?.message?.content || '').trim(), model: cfg.ai_text_model, action };
  } finally {
    clearTimeout(timer);
  }
}

const batchAiState = {
  running: false,
  total: 0,
  completed: 0,
  currentContractNo: '',
  model: '',
  errors: [],
  startedAt: null,
  finishedAt: null
};

async function startBatchAiScan(user = null, options = {}) {
  const cfg = getAiConfig();
  if (!cfg.ai_enabled) throw new Error('กรุณาเปิดใช้งาน Local AI (MSI DGX) ในหน้าตั้งค่าก่อน');
  if (batchAiState.running) {
    return { started: false, message: 'กำลังสแกนด้วย AI Vision อยู่ในขณะนี้', status: { ...batchAiState } };
  }

  const probe = await listOllamaModels(cfg.ai_base_url);
  if (!probe.online) {
    throw new Error(`ไม่สามารถเชื่อมต่อ MSI DGX (${cfg.ai_base_url}): ${probe.error}`);
  }

  const onlyPending = options.onlyPending !== false;
  const sql = onlyPending
    ? `SELECT id, contract_no FROM contracts WHERE file_path != '' AND COALESCE(ocr_status,'') NOT IN ('ai_scanned', 'verified') ORDER BY id ASC`
    : `SELECT id, contract_no FROM contracts WHERE file_path != '' ORDER BY id ASC`;
  const targets = db.prepare(sql).all();

  if (targets.length === 0) {
    return { started: false, message: 'ไม่มีสัญญาที่รอสแกนด้วย AI', status: { ...batchAiState } };
  }

  batchAiState.running = true;
  batchAiState.total = targets.length;
  batchAiState.completed = 0;
  batchAiState.currentContractNo = '';
  batchAiState.model = cfg.ai_vision_model;
  batchAiState.errors = [];
  batchAiState.startedAt = new Date().toISOString();
  batchAiState.finishedAt = null;

  (async () => {
    try {
      for (const t of targets) {
        batchAiState.currentContractNo = t.contract_no;
        try {
          await analyzeContractPdfWithAi(t.id, { maxPages: options.maxPages || 40 });
        } catch (err) {
          batchAiState.errors.push({ id: t.id, contract_no: t.contract_no, error: err.message });
        }
        batchAiState.completed++;
      }
      logActivity(
        user,
        'AI_BATCH',
        'contracts',
        null,
        `สแกนด้วย AI Vision (${cfg.ai_vision_model}) สำเร็จ ${batchAiState.completed}/${batchAiState.total} ฉบับ (ผิดพลาด ${batchAiState.errors.length})`
      );
    } finally {
      batchAiState.running = false;
      batchAiState.currentContractNo = '';
      batchAiState.finishedAt = new Date().toISOString();
    }
  })();

  return { started: true, total: targets.length, model: cfg.ai_vision_model, status: { ...batchAiState } };
}

function getBatchAiScanStatus() {
  return { ...batchAiState };
}

// =========================
// EMBEDDINGS (RAG) & WHISPER STT
// =========================
async function embedTextWithOllama(text, modelOverride) {
  const cfg = getAiConfig();
  const model = modelOverride || cfg.ai_embed_model;
  if (!model) throw new Error('ยังไม่ได้ตั้งค่าโมเดล Embedding');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 30000);
  try {
    const res = await fetch(`${cfg.ai_base_url}/api/embed`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: ctrl.signal,
      body: JSON.stringify({ model, input: String(text || '').slice(0, 4000), keep_alive: '60m' })
    });
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`Ollama Embed HTTP ${res.status}: ${txt.slice(0, 180)}`);
    }
    const data = await res.json();
    const vec = data?.embeddings?.[0] || data?.embedding || null;
    if (!Array.isArray(vec) || vec.length === 0) throw new Error('ไม่ได้รับ Vector จาก Ollama');
    return vec;
  } finally {
    clearTimeout(timer);
  }
}

function cosineSimilarity(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  return denom > 0 ? dot / denom : 0;
}

const reindexState = {
  running: false,
  total: 0,
  completed: 0,
  model: '',
  error: '',
  finishedAt: null
};

function buildContractEmbeddingChunk(c) {
  const atts = db
    .prepare(`SELECT doc_type, file_name FROM contract_attachments WHERE contract_id = ?`)
    .all(c.id)
    .map((a) => `${a.doc_type}: ${a.file_name}`)
    .join(', ');
  return [
    `รหัสคุม ${c.ref_no || '-'} | สัญญาเลขที่ ${c.contract_no}`,
    `ประเภท: ${c.contract_type} | หน่วยงาน: ${c.agency}`,
    `มูลค่า: ${c.contract_value || 0} บาท | วันลงนาม: ${cleanDateLabel(c.sign_date)} | กำหนดส่งมอบ: ${cleanDateLabel(c.delivery_date)} | หมดประกัน: ${cleanDateLabel(c.warranty_end_date)}`,
    `หลักประกัน: ${c.guarantee_type || 'ไม่มี'} ${c.guarantee_amount || 0} บาท (${c.guarantee_status || '-'}) ${c.guarantee_book_no ? `เล่มที่ ${c.guarantee_book_no} ` : ''}เลขที่ ${c.guarantee_no || '-'} ${c.guarantee_bank || ''}`,
    `สถานะ: ${c.status} | ความครบถ้วน: ${c.completeness_status || '-'}`,
    atts ? `เอกสารแนบ: ${atts}` : '',
    c.ocr_text ? `เนื้อหาสแกน: ${String(c.ocr_text).slice(0, 1200)}` : '',
    c.notes ? `หมายเหตุ: ${c.notes}` : ''
  ]
    .filter(Boolean)
    .join(' | ');
}

async function indexSingleContractEmbedding(contractId) {
  if (process.env.PPIT_TEST_ISOLATED === '1') return { skipped: true };
  const cfg = getAiConfig();
  if (!cfg.ai_enabled) return { skipped: true };
  const id = parseInt(contractId, 10);
  if (!id) return { skipped: true };

  try {
    const c = db.prepare(`SELECT * FROM contracts WHERE id = ?`).get(id);
    if (!c) {
      db.prepare(`DELETE FROM contract_embeddings WHERE contract_id = ?`).run(id);
      return { deleted: true };
    }
    const chunk = buildContractEmbeddingChunk(c);
    const vec = await embedTextWithOllama(chunk, cfg.ai_embed_model);
    db.prepare(`DELETE FROM contract_embeddings WHERE contract_id = ?`).run(id);
    db.prepare(
      `INSERT INTO contract_embeddings (contract_id, source_type, chunk_text, embedding_json, model)
       VALUES (?, 'metadata', ?, ?, ?)`
    ).run(id, chunk, JSON.stringify(vec), cfg.ai_embed_model);
    return { ok: true, contract_id: id };
  } catch (err) {
    console.warn('[AI RAG] single reindex skipped:', err.message);
    return { error: err.message };
  }
}

function startReindexEmbeddings(user = null) {
  const cfg = getAiConfig();
  if (!cfg.ai_enabled) throw new Error('กรุณาเปิดใช้งาน Local AI (MSI DGX) ก่อน');
  if (reindexState.running) {
    return { started: false, message: 'กำลังสร้างดัชนี RAG อยู่', status: getReindexStatus() };
  }

  const contracts = db.prepare(`SELECT * FROM contracts ORDER BY id ASC`).all();
  reindexState.running = true;
  reindexState.total = contracts.length;
  reindexState.completed = 0;
  reindexState.model = cfg.ai_embed_model;
  reindexState.error = '';
  reindexState.finishedAt = null;

  (async () => {
    try {
      db.prepare(`DELETE FROM contract_embeddings`).run();
      const insertStmt = db.prepare(
        `INSERT INTO contract_embeddings (contract_id, source_type, chunk_text, embedding_json, model)
         VALUES (?, 'metadata', ?, ?, ?)`
      );
      for (const c of contracts) {
        const chunk = buildContractEmbeddingChunk(c);
        const vec = await embedTextWithOllama(chunk, cfg.ai_embed_model);
        insertStmt.run(c.id, chunk, JSON.stringify(vec), cfg.ai_embed_model);
        reindexState.completed++;
      }
      logActivity(
        user,
        'AI_REINDEX',
        'contracts',
        null,
        `สร้างดัชนีค้นหา RAG (${cfg.ai_embed_model}) สำเร็จ ${reindexState.completed}/${reindexState.total} สัญญา`
      );
    } catch (err) {
      reindexState.error = err.message;
    } finally {
      reindexState.running = false;
      reindexState.finishedAt = new Date().toISOString();
    }
  })();

  return { started: true, total: contracts.length, model: cfg.ai_embed_model, status: getReindexStatus() };
}

function getReindexStatus() {
  const indexedCount = db.prepare(`SELECT COUNT(*) AS c FROM contract_embeddings`).get().c;
  return { ...reindexState, indexedCount };
}

async function searchContractsSemantic(query, topK = 5) {
  if (process.env.PPIT_TEST_ISOLATED === '1') return [];
  const rows = db.prepare(`SELECT contract_id, chunk_text, embedding_json FROM contract_embeddings`).all();
  if (rows.length === 0) return [];
  const qVec = await embedTextWithOllama(query);
  const scored = rows.map((r) => {
    let vec = [];
    try { vec = JSON.parse(r.embedding_json); } catch {}
    return { contract_id: r.contract_id, chunk_text: r.chunk_text, score: cosineSimilarity(qVec, vec) };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored.filter((s) => s.score > 0.25).slice(0, topK);
}

async function transcribeAudioWithWhisper(buffer, filename = 'voice.webm') {
  const cfg = getAiConfig();
  if (!cfg.ai_whisper_url) {
    throw new Error('ยังไม่ได้ตั้งค่า Whisper STT URL ในหน้าตั้งค่า');
  }
  const fd = new FormData();
  fd.append('file', new Blob([buffer]), filename);
  fd.append('language', 'th');
  const res = await fetch(cfg.ai_whisper_url, { method: 'POST', body: fd });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Whisper HTTP ${res.status}: ${txt.slice(0, 180)}`);
  }
  const data = await res.json();
  return { text: (data?.text || '').trim() };
}

async function extractPurchaseBillWithAi(filePath, originalName = '') {
  const cfg = getAiConfig();
  if (!cfg.ai_enabled) {
    throw new Error('ยังไม่ได้เปิดใช้งาน Local AI (MSI DGX)');
  }
  let coaHint = '';
  try {
    const coaRows = db
      .prepare(
        `SELECT code, name FROM chart_of_accounts
         WHERE is_active = 1 AND is_control = 0 AND account_type IN ('expense', 'asset')
         ORDER BY code ASC LIMIT 60`
      )
      .all();
    if (coaRows.length > 0) {
      coaHint = `\nรหัสบัญชีที่มีในระบบ (เลือก suggested_account_code ให้ตรงที่สุด): ${coaRows.map((c) => `${c.code}:${c.name}`).join(', ')}`;
    }
  } catch {}

  const ext = path.extname(originalName || filePath).toLowerCase();
  const promptText = `อ่านใบกำกับภาษี / ใบเสร็จรับเงิน / ใบวางบิลของซัพพลายเออร์นี้ แล้วสรุปเป็น JSON เท่านั้น:
{
  "vendor_name": "ชื่อผู้ขาย/บริษัท",
  "vendor_tax_id": "เลขประจำตัวผู้เสียภาษี 13 หลัก (ตัวเลขล้วน)",
  "tax_invoice_no": "เลขที่ใบกำกับภาษี/ใบเสร็จ",
  "doc_date": "วันที่เอกสาร รูปแบบ YYYY-MM-DD (ค.ศ.)",
  "subtotal": 0,
  "vat_amount": 0,
  "grand_total": 0,
  "subject": "สรุปหมวดหมู่/รายละเอียดบิลสั้นๆ",
  "suggested_account_code": "รหัสบัญชี 5 หลักที่เหมาะสม",
  "suggested_account_name": "ชื่อบัญชี",
  "suggested_wht_rate": 0,
  "items": [
    { "item_name": "ชื่อสินค้า/บริการ", "qty": 1, "unit": "หน่วย", "unit_price": 0 }
  ]
}
หมายเหตุ: ถ้าวันที่ในเอกสารเป็น พ.ศ. ให้ลบ 543 เพื่อแปลงเป็น ค.ศ. YYYY-MM-DD; อัตราหัก ณ ที่จ่ายไทย (suggested_wht_rate): ค่าขนส่ง=1, ค่าโฆษณา=2, ค่าบริการ/จ้างทำของ/ซ่อม=3, ค่าเช่า=5, ซื้อสินค้าทั่วไป=0${coaHint}`;

  let rawResponse = '';
  if (ext === '.pdf') {
    const buf = fs.readFileSync(filePath);
    const parser = new PDFParse({ data: buf });
    const parsed = await parser.getText();
    const text = String(parsed?.text || '').slice(0, 9000);
    if (!text.trim()) {
      throw new Error('ไม่พบข้อความในไฟล์ PDF กรุณากรอกข้อมูลหรืออัปโหลดเป็นรูปภาพ PNG/JPG');
    }
    rawResponse = await chatWithOllama({
      model: cfg.ai_text_model,
      system: 'คุณคือผู้ช่วยฝ่ายบัญชีไทยที่แม่นยำ ตอบเป็น JSON เท่านั้น',
      prompt: `${promptText}\n\nข้อความจากเอกสาร (${originalName}):\n${text}`,
      formatJson: true,
      temperature: 0.05,
      timeoutMs: 90000
    });
  } else {
    const b64 = fs.readFileSync(filePath).toString('base64');
    rawResponse = await chatWithOllama({
      model: cfg.ai_vision_model,
      system: 'คุณคือผู้ช่วยฝ่ายบัญชีไทยที่แม่นยำ ตอบเป็น JSON เท่านั้น',
      prompt: promptText,
      images: [b64],
      formatJson: true,
      temperature: 0.05,
      timeoutMs: 90000
    });
  }

  let parsed = {};
  try {
    parsed = JSON.parse(rawResponse);
  } catch {
    const m = String(rawResponse || '').match(/\{[\s\S]*\}/);
    if (m) {
      try {
        parsed = JSON.parse(m[0]);
      } catch {}
    }
  }
  const cleanTaxId = String(parsed.vendor_tax_id || '').replace(/\D/g, '').slice(0, 13);
  return {
    vendor_name: String(parsed.vendor_name || '').trim(),
    vendor_tax_id: cleanTaxId,
    tax_invoice_no: String(parsed.tax_invoice_no || '').trim(),
    doc_date: String(parsed.doc_date || '').trim(),
    subtotal: Number(parsed.subtotal) || 0,
    vat_amount: Number(parsed.vat_amount) || 0,
    grand_total: Number(parsed.grand_total) || 0,
    subject: String(parsed.subject || '').trim(),
    suggested_account_code: String(parsed.suggested_account_code || '').trim(),
    suggested_account_name: String(parsed.suggested_account_name || '').trim(),
    suggested_wht_rate: [0, 1, 2, 3, 5].includes(Number(parsed.suggested_wht_rate)) ? Number(parsed.suggested_wht_rate) : 0,
    items: Array.isArray(parsed.items) ? parsed.items : []
  };
}

async function draftQuotationItemsWithAi(rawText = '') {
  const cfg = getAiConfig();
  if (!cfg.ai_enabled) throw new Error('ยังไม่ได้เปิดใช้งาน Local AI (MSI DGX)');
  const text = String(rawText || '').trim();
  if (!text) throw new Error('กรุณาระบุข้อความความต้องการลูกค้าหรือ TOR ที่ต้องการให้ AI ร่างรายการ');

  let catalog = [];
  try {
    catalog = db
      .prepare(`SELECT id, product_code, sku, name, unit, sale_price FROM products WHERE is_active = 1 ORDER BY id ASC LIMIT 80`)
      .all();
  } catch {}

  const prompt = `แปลงข้อความความต้องการลูกค้า/TOR ต่อไปนี้เป็นร่างรายการใบเสนอราคา (JSON เท่านั้น):
{
  "subject": "ชื่อเรื่องใบเสนอราคาสั้นๆ",
  "billing_mode": "standard | rental_equipment | rental_software | milestone",
  "contract_months": 1,
  "items": [
    {
      "product_id": null,
      "item_name": "ชื่อสินค้า/บริการ",
      "description": "สเปก/รายละเอียดเพิ่มเติม",
      "qty": 1,
      "unit": "หน่วย",
      "unit_price": 0,
      "charge_type": "one_time | recurring"
    }
  ]
}
คลังสินค้าที่มีในระบบ (ถ้าตรงให้ใส่ product_id และ unit_price จากคลัง ถ้าไม่ตรงให้ product_id เป็น null):
${catalog.map((p) => `${p.id}:${p.product_code || p.sku}:${p.name}(${p.unit},${p.sale_price})`).join(', ')}

ข้อความลูกค้า/TOR:
${text.slice(0, 6000)}`;

  const raw = await chatWithOllama({
    model: cfg.ai_text_model,
    system: 'คุณคือผู้ช่วยฝ่ายขาย B2B/ภาครัฐ ตอบเป็น JSON ที่ถูกต้องเท่านั้น ห้ามมโนรหัสสินค้า',
    prompt,
    formatJson: true,
    temperature: 0.05,
    timeoutMs: 90000
  });
  let parsed = {};
  try {
    parsed = JSON.parse(raw);
  } catch {
    const m = String(raw || '').match(/\{[\s\S]*\}/);
    if (m) {
      try {
        parsed = JSON.parse(m[0]);
      } catch {}
    }
  }
  const mode = ['standard', 'rental_equipment', 'rental_software', 'milestone'].includes(parsed.billing_mode)
    ? parsed.billing_mode
    : 'standard';
  return {
    subject: String(parsed.subject || '').trim(),
    billing_mode: mode,
    contract_months: Math.max(1, parseInt(parsed.contract_months, 10) || 1),
    items: (Array.isArray(parsed.items) ? parsed.items : []).map((it) => ({
      product_id: it.product_id ? parseInt(it.product_id, 10) || null : null,
      item_name: String(it.item_name || '').trim(),
      description: String(it.description || '').trim(),
      qty: Math.max(1, Number(it.qty) || 1),
      unit: String(it.unit || 'หน่วย').trim(),
      unit_price: Math.max(0, Number(it.unit_price) || 0),
      charge_type: it.charge_type === 'recurring' ? 'recurring' : 'one_time'
    })).filter((it) => it.item_name)
  };
}

module.exports = {
  getAiConfig,
  saveAiConfig,
  listOllamaModels,
  startPullModel,
  getPullStatus,
  chatWithOllama,
  analyzeContractPdfWithAi,
  startBatchAiScan,
  getBatchAiScanStatus,
  embedTextWithOllama,
  startReindexEmbeddings,
  indexSingleContractEmbedding,
  getReindexStatus,
  searchContractsSemantic,
  transcribeAudioWithWhisper,
  extractPurchaseBillWithAi,
  draftQuotationItemsWithAi,
  draftOfficialLetterWithAi,
  summarizeDocForApprovalWithAi,
  extractSearchKeywords,
  detectVoiceAction,
  buildAiContext,
  chatAssistantWithAi
};
