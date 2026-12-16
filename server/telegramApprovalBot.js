const { db, getSetting, logActivity } = require('./db');

const approvalHandlers = {
  outgoing: null,
  sale: null,
  purchase: null
};

let pollerStarted = false;
let lastUpdateOffset = 0;

function registerApprovalHandlers(handlers = {}) {
  for (const kind of ['outgoing', 'sale', 'purchase']) {
    if (handlers[kind]) {
      approvalHandlers[kind] = handlers[kind];
    }
  }
}

function getTelegramConfig() {
  const channel = getSetting('notify_channel', 'telegram');
  const botToken = getSetting('telegram_bot_token', '').trim();
  const chatId = getSetting('telegram_chat_id', '').trim();
  const approvalEnabled = getSetting('telegram_approval_enabled', '1') !== '0';
  const approverIdsRaw = getSetting('telegram_approver_user_ids', '').trim();
  const approverUserIds = approverIdsRaw
    ? approverIdsRaw
        .split(/[,\s]+/)
        .map((s) => s.trim())
        .filter(Boolean)
    : [];
  return { channel, botToken, chatId, approvalEnabled, approverUserIds };
}

async function telegramApi(botToken, method, payload = {}) {
  const res = await fetch(`https://api.telegram.org/bot${encodeURIComponent(botToken)}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    throw new Error(data.description || `Telegram HTTP ${res.status}`);
  }
  return data.result;
}

function formatBaht(amount) {
  const num = Number(amount || 0);
  return `฿${num.toLocaleString('th-TH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function buildApprovalLink(kind, docId, baseUrl = '') {
  const publicBase = (getSetting('app_public_url', '') || baseUrl || 'https://183.89.207.216:3443').replace(/\/+$/, '');
  if (kind === 'outgoing') return `${publicBase}/?page=approvals&doc=${docId}`;
  if (kind === 'sale') return `${publicBase}/sale?page=approvals&sale_doc=${docId}`;
  return `${publicBase}/sale?page=approvals&purchase_doc=${docId}`;
}

function buildApprovalMessageText({ kind, doc, requester }) {
  const requesterName = requester?.full_name || requester?.username || '-';
  if (kind === 'outgoing') {
    return [
      `✍️ ขออนุมัติลงนามหนังสือส่งออก`,
      `เลขที่: ${doc.doc_number || '-'}`,
      `วันที่: ${doc.doc_date || '-'}`,
      `เรื่อง: ${doc.subject || '-'}`,
      `เรียน: ${doc.recipient || '-'}`,
      `ผู้ขออนุมัติ: ${requesterName}`
    ].join('\n');
  }
  if (kind === 'sale') {
    const amount = doc.net_receivable ?? doc.grand_total ?? 0;
    return [
      `💼 ขออนุมัติเอกสารขาย (${doc.doc_type || 'QT'})`,
      `เลขที่: ${doc.doc_number || '-'}`,
      `วันที่: ${doc.doc_date || '-'}`,
      `ลูกค้า: ${doc.customer_name || '-'}`,
      `เรื่อง: ${doc.subject || doc.reference_no || '-'}`,
      `ยอดสุทธิ: ${formatBaht(amount)}`,
      `ผู้ขออนุมัติ: ${requesterName}`
    ].join('\n');
  }
  const amount = doc.net_payable ?? doc.grand_total ?? 0;
  return [
    `🛒 ขออนุมัติเอกสารจัดซื้อ (${doc.doc_type || 'PO'})`,
    `เลขที่: ${doc.doc_number || '-'}`,
    `วันที่: ${doc.doc_date || '-'}`,
    `คู่ค้า/ผู้ขาย: ${doc.vendor_name || '-'}`,
    `เรื่อง: ${doc.subject || doc.reference_no || '-'}`,
    `ยอดสุทธิ: ${formatBaht(amount)}`,
    `ผู้ขออนุมัติ: ${requesterName}`
  ].join('\n');
}

function buildInlineKeyboard(kind, docId, link) {
  const rows = [
    [
      { text: '✅ อนุมัติ', callback_data: `tgapp:approve:${kind}:${docId}` },
      { text: '❌ ส่งกลับแก้ไข', callback_data: `tgapp:reject:${kind}:${docId}` }
    ]
  ];
  if (link && /^https?:\/\//i.test(link)) {
    rows.push([{ text: '🔗 เปิดดูในระบบ', url: link }]);
  }
  return { inline_keyboard: rows };
}

async function sendTelegramApprovalRequest({ kind = 'outgoing', doc, requester, baseUrl = '' } = {}) {
  if (!doc || !doc.id) return { sent: false, error: 'ไม่มีข้อมูลเอกสาร' };
  const { botToken, chatId, approvalEnabled } = getTelegramConfig();
  if (!botToken || !chatId) {
    return { sent: false, error: 'ยังไม่ได้ตั้งค่า Telegram Bot Token และ Chat ID' };
  }
  const link = buildApprovalLink(kind, doc.id, baseUrl);
  const text = `${buildApprovalMessageText({ kind, doc, requester })}\n\nเปิดอนุมัติผ่านเว็บ: ${link}`;
  const payload = {
    chat_id: chatId,
    text
  };
  if (approvalEnabled) {
    payload.reply_markup = buildInlineKeyboard(kind, doc.id, link);
  }
  await telegramApi(botToken, 'sendMessage', payload);
  return { sent: true, link };
}

function resolveTelegramApproverUser() {
  const preferred = db
    .prepare(
      `SELECT u.*
       FROM users u
       LEFT JOIN employees e ON e.user_id = u.id
       WHERE COALESCE(u.is_active, 1) = 1
         AND (u.role = 'admin' OR json_extract(COALESCE(u.permissions_json, '{}'), '$.can_approve') = 1)
       ORDER BY CASE WHEN u.role = 'admin' THEN 0 ELSE 1 END ASC,
                CASE WHEN COALESCE(e.is_approver, 0) = 1 THEN 0 ELSE 1 END ASC,
                u.id ASC
       LIMIT 1`
    )
    .get();
  if (preferred) {
    let permissions = {};
    try {
      permissions = JSON.parse(preferred.permissions_json || '{}');
    } catch (_) {
      permissions = {};
    }
    return { ...preferred, permissions };
  }
  return {
    id: null,
    username: 'telegram-approver',
    full_name: 'Telegram Approver',
    role: 'admin',
    permissions: { can_approve: true, can_write_sale: true, workspace_doc: true, workspace_sale: true }
  };
}

function formatTgUserLabel(tgUser) {
  if (!tgUser) return 'Telegram';
  const full = [tgUser.first_name, tgUser.last_name].filter(Boolean).join(' ').trim();
  if (full && tgUser.username) return `${full} (@${tgUser.username})`;
  return full || (tgUser.username ? `@${tgUser.username}` : `TG:${tgUser.id}`);
}

function formatNowThai() {
  return new Date().toLocaleString('th-TH', { timeZone: 'Asia/Bangkok', hour12: false });
}

async function handleCallbackQuery(botToken, cb) {
  const { chatId, approvalEnabled, approverUserIds } = getTelegramConfig();
  const data = String(cb.data || '');
  const match = data.match(/^tgapp:(approve|reject):(outgoing|sale|purchase):(\d+)$/);
  if (!match) return;

  const [, action, kind, idStr] = match;
  const docId = parseInt(idStr, 10);
  const msgChatId = String(cb.message?.chat?.id || '');
  const fromUserId = String(cb.from?.id || '');

  if (!approvalEnabled) {
    await telegramApi(botToken, 'answerCallbackQuery', {
      callback_query_id: cb.id,
      text: 'ระบบปิดการอนุมัติผ่าน Telegram ไว้ชั่วคราว',
      show_alert: true
    });
    return;
  }

  if (chatId && msgChatId !== chatId) {
    await telegramApi(botToken, 'answerCallbackQuery', {
      callback_query_id: cb.id,
      text: 'แชทนี้ไม่ได้รับอนุญาตให้กดอนุมัติ',
      show_alert: true
    });
    return;
  }

  if (approverUserIds.length > 0 && !approverUserIds.includes(fromUserId)) {
    await telegramApi(botToken, 'answerCallbackQuery', {
      callback_query_id: cb.id,
      text: `บัญชี Telegram ID ${fromUserId} ไม่มีสิทธิ์อนุมัติ`,
      show_alert: true
    });
    return;
  }

  const handler = approvalHandlers[kind];
  if (!handler || typeof handler[action] !== 'function') {
    await telegramApi(botToken, 'answerCallbackQuery', {
      callback_query_id: cb.id,
      text: 'ไม่พบตัวจัดการอนุมัติสำหรับเอกสารประเภทนี้',
      show_alert: true
    });
    return;
  }

  const actor = resolveTelegramApproverUser();
  const tgLabel = formatTgUserLabel(cb.from);
  try {
    const result = await handler[action]({ docId, actor, tgUser: cb.from, tgLabel });
    const statusLine =
      action === 'approve'
        ? `✅ อนุมัติแล้วโดย ${tgLabel} (${formatNowThai()})`
        : `❌ ส่งกลับแก้ไขโดย ${tgLabel} (${formatNowThai()})`;

    await telegramApi(botToken, 'answerCallbackQuery', {
      callback_query_id: cb.id,
      text: result?.toast || statusLine
    });

    if (cb.message?.message_id && cb.message?.text) {
      const link = buildApprovalLink(kind, docId);
      const replyMarkup =
        link && /^https?:\/\//i.test(link) ? { inline_keyboard: [[{ text: '🔗 เปิดดูในระบบ', url: link }]] } : { inline_keyboard: [] };
      await telegramApi(botToken, 'editMessageText', {
        chat_id: cb.message.chat.id,
        message_id: cb.message.message_id,
        text: `${cb.message.text}\n\n${statusLine}`,
        reply_markup: replyMarkup
      }).catch(() => {});
    }
  } catch (err) {
    await telegramApi(botToken, 'answerCallbackQuery', {
      callback_query_id: cb.id,
      text: String(err.message || 'ดำเนินการไม่สำเร็จ').slice(0, 190),
      show_alert: true
    }).catch(() => {});
  }
}

async function handlePendingCommand(botToken, message) {
  const { chatId } = getTelegramConfig();
  if (!chatId || String(message?.chat?.id || '') !== chatId) return;

  const outgoing = db
    .prepare(
      `SELECT id, doc_number, doc_date, subject, recipient
       FROM outgoing_documents
       WHERE COALESCE(voided_at, '') = '' AND approval_status = 'รออนุมัติ'
       ORDER BY id DESC LIMIT 5`
    )
    .all();
  const sales = db
    .prepare(
      `SELECT id, doc_type, doc_number, doc_date, customer_name, subject, net_receivable, grand_total
       FROM sale_documents
       WHERE status = 'รออนุมัติ' AND COALESCE(approved_at, '') = ''
       ORDER BY id DESC LIMIT 5`
    )
    .all();
  const purchases = db
    .prepare(
      `SELECT id, doc_type, doc_number, doc_date, vendor_name, subject, net_payable, grand_total
       FROM purchase_documents
       WHERE doc_type IN ('PR', 'PO', 'WO') AND status = 'รออนุมัติ' AND COALESCE(approved_at, '') = ''
       ORDER BY id DESC LIMIT 5`
    )
    .all();

  const total = outgoing.length + sales.length + purchases.length;
  if (total === 0) {
    await telegramApi(botToken, 'sendMessage', {
      chat_id: chatId,
      text: '✅ ขณะนี้ไม่มีเอกสารค้างอนุมัติในระบบครับ'
    });
    return;
  }

  for (const doc of outgoing) {
    await sendTelegramApprovalRequest({ kind: 'outgoing', doc, requester: { full_name: 'รายการค้างอนุมัติ' } });
  }
  for (const doc of sales) {
    await sendTelegramApprovalRequest({ kind: 'sale', doc, requester: { full_name: 'รายการค้างอนุมัติ' } });
  }
  for (const doc of purchases) {
    await sendTelegramApprovalRequest({ kind: 'purchase', doc, requester: { full_name: 'รายการค้างอนุมัติ' } });
  }
}

async function pollOnce() {
  const { botToken, approvalEnabled } = getTelegramConfig();
  if (!botToken || !approvalEnabled) {
    return 15000;
  }
  try {
    const updates = await telegramApi(botToken, 'getUpdates', {
      offset: lastUpdateOffset,
      timeout: 20,
      allowed_updates: ['callback_query', 'message']
    });
    if (Array.isArray(updates)) {
      for (const upd of updates) {
        if (typeof upd.update_id === 'number' && upd.update_id >= lastUpdateOffset) {
          lastUpdateOffset = upd.update_id + 1;
        }
        if (upd.callback_query) {
          await handleCallbackQuery(botToken, upd.callback_query);
        } else if (upd.message?.text && /^\/pending(@\S+)?$/i.test(upd.message.text.trim())) {
          await handlePendingCommand(botToken, upd.message);
        }
      }
    }
    return 1000;
  } catch (err) {
    // 409 Conflict occurs if webhook is set or another instance polls simultaneously; back off gracefully
    if (!String(err.message || '').includes('409')) {
      console.error('[TelegramApprovalBot] poll error:', err.message);
    }
    return 10000;
  }
}

function startTelegramApprovalBot() {
  if (pollerStarted) return;
  if (process.env.NODE_ENV === 'test' || process.env.PPIT_DISABLE_TELEGRAM_BOT === '1') return;
  pollerStarted = true;

  const loop = async () => {
    const delay = await pollOnce();
    setTimeout(loop, delay);
  };
  setTimeout(loop, 4000);
}

function notifyApprovalPendingAsync({ kind, doc, requester, baseUrl = '' }) {
  if (process.env.NODE_ENV === 'test' || process.env.PPIT_DISABLE_TELEGRAM_BOT === '1') return;
  setImmediate(() => {
    sendTelegramApprovalRequest({ kind, doc, requester, baseUrl }).catch((err) => {
      console.error(`[TelegramApproval] notify failed (${kind}#${doc?.id}):`, err.message);
    });
  });
}

module.exports = {
  registerApprovalHandlers,
  sendTelegramApprovalRequest,
  notifyApprovalPendingAsync,
  startTelegramApprovalBot,
  buildApprovalLink,
  buildApprovalMessageText
};
