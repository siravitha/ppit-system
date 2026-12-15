const { db, getSetting, setSetting, logActivity } = require('./db');

const DEFAULT_PUBLIC_URL = (process.env.PPIT_PUBLIC_URL || 'https://183.89.207.216:3443').replace(/\/+$/, '');

const THAI_MONTHS_SHORT = [
  'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.',
  'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'
];

function formatThaiDateShort(iso) {
  if (!iso) return '-';
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getDate()} ${THAI_MONTHS_SHORT[d.getMonth()]} ${d.getFullYear() + 543}`;
}

function daysUntil(dateStr) {
  if (!dateStr) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(target.getTime())) return null;
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

function buildDigestMessage() {
  const orgName = getSetting('company_name', 'ห้างหุ้นส่วนจำกัด แปซิฟิก พลัส ไอที');
  const activeContracts = db
    .prepare(`SELECT * FROM contracts WHERE status NOT IN ('เสร็จสิ้น', 'ยกเลิก')`)
    .all();

  const deliveryAlerts = [];
  const warrantyAlerts = [];
  const installmentAlerts = [];

  for (const c of activeContracts) {
    if (c.delivery_date && !c.actual_delivery_date) {
      const d = daysUntil(c.delivery_date);
      if (d !== null && d <= 30) {
        deliveryAlerts.push({ ...c, days: d });
      }
    }
    if (c.warranty_end_date) {
      const d = daysUntil(c.warranty_end_date);
      if (d !== null && d <= 30) {
        warrantyAlerts.push({ ...c, days: d });
      }
    }
  }

  const unpaidInst = db
    .prepare(
      `SELECT i.*, c.contract_no, c.agency
       FROM contract_installments i
       JOIN contracts c ON i.contract_id = c.id
       WHERE i.status != 'รับเงินแล้ว' AND i.due_date != '' AND c.status != 'ยกเลิก'`
    )
    .all();

  for (const inst of unpaidInst) {
    const d = daysUntil(inst.due_date);
    if (d !== null && d <= 30) {
      installmentAlerts.push({ ...inst, days: d });
    }
  }

  deliveryAlerts.sort((a, b) => a.days - b.days);
  warrantyAlerts.sort((a, b) => a.days - b.days);
  installmentAlerts.sort((a, b) => a.days - b.days);

  const total = deliveryAlerts.length + warrantyAlerts.length + installmentAlerts.length;
  if (total === 0) return null;

  const lines = [`📢 แจ้งเตือนกำหนดการสัญญา — ${orgName}`, `รวมทั้งหมด ${total} รายการที่ต้องติดตาม`, ''];

  if (deliveryAlerts.length) {
    lines.push(`📦 ครบกำหนดส่งมอบ (${deliveryAlerts.length}):`);
    for (const a of deliveryAlerts.slice(0, 8)) {
      const tag = a.days < 0 ? `เกิน ${Math.abs(a.days)} วัน` : a.days === 0 ? 'วันนี้!' : `อีก ${a.days} วัน`;
      lines.push(`• ${a.contract_no} (${a.agency}) — ${formatThaiDateShort(a.delivery_date)} [${tag}]`);
    }
    lines.push('');
  }

  if (warrantyAlerts.length) {
    lines.push(`🛡️ ครบกำหนดรับประกัน / ขอคืนหลักประกัน (${warrantyAlerts.length}):`);
    for (const a of warrantyAlerts.slice(0, 8)) {
      const tag = a.days < 0 ? `เกิน ${Math.abs(a.days)} วัน` : a.days === 0 ? 'วันนี้!' : `อีก ${a.days} วัน`;
      const gTag = a.guarantee_status === 'วางค้ำอยู่' ? ' [วางค้ำอยู่ -> ทำเรื่องขอคืน]' : '';
      lines.push(`• ${a.contract_no} (${a.agency}) — ${formatThaiDateShort(a.warranty_end_date)} [${tag}]${gTag}`);
    }
    lines.push('');
  }

  if (installmentAlerts.length) {
    lines.push(`💳 ถึงรอบวางบิล / งวดงาน (${installmentAlerts.length}):`);
    for (const a of installmentAlerts.slice(0, 8)) {
      const tag = a.days < 0 ? `เกิน ${Math.abs(a.days)} วัน` : a.days === 0 ? 'วันนี้!' : `อีก ${a.days} วัน`;
      lines.push(`• ${a.contract_no} ${a.title} — ${formatThaiDateShort(a.due_date)} [${tag}]`);
    }
    lines.push('');
  }

  const arSummary = buildArOverdueMessage();
  if (arSummary) {
    lines.push(arSummary.sectionText);
  }

  const grandTotalCount = total + (arSummary?.count || 0);
  if (grandTotalCount === 0) return null;
  if (total === 0 && arSummary) {
    return { text: `📢 แจ้งเตือนกำหนดการ — ${orgName}\n\n${arSummary.text}`, count: arSummary.count };
  }

  return { text: lines.join('\n').trim(), count: grandTotalCount };
}

function buildArOverdueMessage() {
  const rows = db
    .prepare(
      `SELECT doc_type, doc_number, due_date, customer_name, balance_due
       FROM sale_documents s
       WHERE s.doc_type IN ('BL', 'IV', 'TX')
         AND s.status NOT IN ('ร่าง', 'ยกเลิก', 'รับชำระครบแล้ว')
         AND s.balance_due > 0.009
         AND s.due_date != ''
         AND NOT (
           s.doc_type = 'BL' AND EXISTS (
             SELECT 1 FROM sale_documents ch WHERE ch.source_doc_id = s.id AND ch.doc_type IN ('IV','TX') AND ch.status != 'ยกเลิก'
           )
         )
       ORDER BY s.due_date ASC`
    )
    .all();

  const urgent = [];
  let totalAmount = 0;
  for (const r of rows) {
    const d = daysUntil(r.due_date);
    if (d !== null && d <= 7) {
      urgent.push({ ...r, days: d });
      totalAmount += Number(r.balance_due) || 0;
    }
  }
  if (urgent.length === 0) return null;

  const subLines = [`💰 ลูกหนี้ครบกำหนด/เกินกำหนดชำระ PPIT Sale (${urgent.length} ฉบับ | รวม ${totalAmount.toLocaleString('th-TH', { minimumFractionDigits: 2 })} บาท):`];
  for (const r of urgent.slice(0, 10)) {
    const tag = r.days < 0 ? `เกิน ${Math.abs(r.days)} วัน` : r.days === 0 ? 'ครบวันนี้!' : `อีก ${r.days} วัน`;
    subLines.push(`• ${r.doc_number} (${r.customer_name}) — ฿${Number(r.balance_due).toLocaleString('th-TH', { minimumFractionDigits: 2 })} [${tag}]`);
  }
  const sectionText = subLines.join('\n');
  return { text: sectionText, sectionText, count: urgent.length, total_amount: Math.round(totalAmount * 100) / 100 };
}

async function sendTelegram(botToken, chatId, text) {
  const res = await fetch(`https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    throw new Error(data.description || `Telegram HTTP ${res.status}`);
  }
}

async function sendLineMessaging(channelToken, targetId, text) {
  const res = await fetch('https://api.line.me/v2/bot/message/push', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${channelToken}`
    },
    body: JSON.stringify({
      to: targetId,
      messages: [{ type: 'text', text: text.slice(0, 4900) }]
    })
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`LINE Messaging HTTP ${res.status}: ${body}`);
  }
}

async function sendDigest({ isTest = false, user = null } = {}) {
  const channel = getSetting('notify_channel', 'telegram');
  const tgToken = getSetting('telegram_bot_token', '').trim();
  const tgChat = getSetting('telegram_chat_id', '').trim();
  const lineToken = getSetting('line_channel_token', '').trim();
  const lineTarget = getSetting('line_target_id', '').trim();

  const digest = buildDigestMessage();
  const text = digest
    ? digest.text
    : isTest
    ? `✅ ทดสอบการเชื่อมต่อแจ้งเตือนอัตโนมัติ — ${getSetting('company_name', 'PPIT Doc')}\n(ขณะนี้ยังไม่มีสัญญาใกล้ครบกำหนดใน 30 วัน)`
    : null;

  if (!text) return { sent: false, reason: 'ไม่มีรายการแจ้งเตือน' };

  const sentTo = [];
  const errors = [];

  if (channel === 'telegram' || channel === 'both') {
    if (tgToken && tgChat) {
      try {
        await sendTelegram(tgToken, tgChat, text);
        sentTo.push('Telegram');
      } catch (err) {
        errors.push(`Telegram: ${err.message}`);
      }
    } else if (isTest && channel === 'telegram') {
      throw new Error('กรุณากรอก Telegram Bot Token และ Chat ID');
    }
  }

  if (channel === 'line' || channel === 'both') {
    if (lineToken && lineTarget) {
      try {
        await sendLineMessaging(lineToken, lineTarget, text);
        sentTo.push('LINE');
      } catch (err) {
        errors.push(`LINE: ${err.message}`);
      }
    } else if (isTest && channel === 'line') {
      throw new Error('กรุณากรอก LINE Channel Access Token และ User/Group ID');
    }
  }

  if (isTest && sentTo.length === 0) {
    throw new Error(errors.join('; ') || 'ยังไม่ได้ตั้งค่าช่องทางแจ้งเตือน');
  }

  if (sentTo.length > 0) {
    const today = new Date().toISOString().slice(0, 10);
    if (!isTest) setSetting('notify_last_sent_date', today);
    logActivity(user, 'NOTIFY', 'system', null, `ส่งแจ้งเตือนสรุปผ่าน ${sentTo.join(' & ')} (${digest?.count || 0} รายการ)`);
  }

  return { sent: sentTo.length > 0, channels: sentTo, errors, count: digest?.count || 0 };
}

function startNotificationScheduler() {
  const tick = async () => {
    try {
      if (getSetting('notify_enabled', '0') !== '1') return;
      const now = new Date();
      const targetHour = parseInt(getSetting('notify_hour', '8'), 10);
      if (now.getHours() < (Number.isNaN(targetHour) ? 8 : targetHour)) return;
      const today = now.toISOString().slice(0, 10);
      if (getSetting('notify_last_sent_date', '') === today) return;
      await sendDigest({ isTest: false });
    } catch (err) {
      console.error('[Notifier] error:', err.message);
    }
  };
  setTimeout(tick, 30 * 1000);
  setInterval(tick, 15 * 60 * 1000);
}

async function sendApprovalAlert({ doc, requester, baseUrl = '' } = {}) {
  const channel = getSetting('notify_channel', 'telegram');
  const tgToken = getSetting('telegram_bot_token', '').trim();
  const tgChat = getSetting('telegram_chat_id', '').trim();
  const lineToken = getSetting('line_channel_token', '').trim();
  const lineTarget = getSetting('line_target_id', '').trim();
  const publicBase = (getSetting('app_public_url', '') || baseUrl || DEFAULT_PUBLIC_URL).replace(/\/+$/, '');
  const link = `${publicBase}/?page=approvals&doc=${doc.id}`;

  const text = [
    `✍️ มีเอกสารรออนุมัติลงนามดิจิทัล`,
    `เลขที่: ${doc.doc_number || '-'}`,
    `เรื่อง: ${doc.subject || '-'}`,
    `เรียน: ${doc.recipient || '-'}`,
    `ผู้ขออนุมัติ: ${requester?.full_name || requester?.username || '-'}`,
    ``,
    `เปิดอนุมัติผ่านมือถือ: ${link}`
  ].join('\n');

  const sentTo = [];
  const errors = [];

  if ((channel === 'telegram' || channel === 'both') && tgToken && tgChat) {
    try {
      await sendTelegram(tgToken, tgChat, text);
      sentTo.push('Telegram');
    } catch (err) {
      errors.push(`Telegram: ${err.message}`);
    }
  }
  if ((channel === 'line' || channel === 'both') && lineToken && lineTarget) {
    try {
      await sendLineMessaging(lineToken, lineTarget, text);
      sentTo.push('LINE');
    } catch (err) {
      errors.push(`LINE: ${err.message}`);
    }
  }

  return { sent: sentTo.length > 0, channels: sentTo, errors, link };
}

async function sendArDigest({ user = null, isTest = true } = {}) {
  const channel = getSetting('notify_channel', 'telegram');
  const tgToken = getSetting('telegram_bot_token', '').trim();
  const tgChat = getSetting('telegram_chat_id', '').trim();
  const lineToken = getSetting('line_channel_token', '').trim();
  const lineTarget = getSetting('line_target_id', '').trim();
  const orgName = getSetting('company_name', 'PPIT Sale');

  const ar = buildArOverdueMessage();
  const text = ar
    ? `${orgName}\n${ar.text}`
    : `✅ ${orgName}: ขณะนี้ไม่มีลูกหนี้เกินกำหนดหรือครบกำหนดภายใน 7 วัน`;

  const sentTo = [];
  const errors = [];
  if ((channel === 'telegram' || channel === 'both') && tgToken && tgChat) {
    try {
      await sendTelegram(tgToken, tgChat, text);
      sentTo.push('Telegram');
    } catch (err) {
      errors.push(`Telegram: ${err.message}`);
    }
  }
  if ((channel === 'line' || channel === 'both') && lineToken && lineTarget) {
    try {
      await sendLineMessaging(lineToken, lineTarget, text);
      sentTo.push('LINE');
    } catch (err) {
      errors.push(`LINE: ${err.message}`);
    }
  }
  if (isTest && sentTo.length === 0) {
    throw new Error(errors.join('; ') || 'ยังไม่ได้ตั้งค่า Telegram/LINE สำหรับแจ้งเตือน');
  }
  if (sentTo.length > 0) {
    logActivity(user, 'NOTIFY_AR', 'sale_documents', null, `ส่งแจ้งเตือนลูกหนี้ผ่าน ${sentTo.join(' & ')} (${ar?.count || 0} รายการ)`);
  }
  return { sent: sentTo.length > 0, channels: sentTo, errors, count: ar?.count || 0 };
}

module.exports = {
  DEFAULT_PUBLIC_URL,
  buildDigestMessage,
  buildArOverdueMessage,
  sendDigest,
  sendArDigest,
  sendApprovalAlert,
  sendTelegram,
  sendLineMessaging,
  startNotificationScheduler
};
