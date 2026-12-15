const crypto = require('crypto');
const fs = require('fs');

const THAI_MONTHS = {
  'มกราคม': 1, 'ม.ค.': 1, 'กุมภาพันธ์': 2, 'ก.พ.': 2, 'มีนาคม': 3, 'มี.ค.': 3,
  'เมษายน': 4, 'เม.ย.': 4, 'พฤษภาคม': 5, 'พ.ค.': 5, 'มิถุนายน': 6, 'มิ.ย.': 6,
  'กรกฎาคม': 7, 'ก.ค.': 7, 'สิงหาคม': 8, 'ส.ค.': 8, 'กันยายน': 9, 'ก.ย.': 9,
  'ตุลาคม': 10, 'ต.ค.': 10, 'พฤศจิกายน': 11, 'พ.ย.': 11, 'ธันวาคม': 12, 'ธ.ค.': 12
};

const THAI_DIGITS = { '๐': '0', '๑': '1', '๒': '2', '๓': '3', '๔': '4', '๕': '5', '๖': '6', '๗': '7', '๘': '8', '๙': '9' };

function normalizeThaiDigits(str) {
  return String(str || '').replace(/[๐-๙]/g, (c) => THAI_DIGITS[c] || c);
}

function computeFileSha256(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return '';
  const buf = fs.readFileSync(filePath);
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function parseThaiDatePhrase(phrase) {
  const clean = normalizeThaiDigits(phrase).replace(/\s+/g, ' ').trim();
  const m = clean.match(/(\d{1,2})\s+(มกราคม|ม\.ค\.|กุมภาพันธ์|ก\.พ\.|มีนาคม|มี\.ค\.|เมษายน|เม\.ย\.|พฤษภาคม|พ\.ค\.|มิถุนายน|มิ\.ย\.|กรกฎาคม|ก\.ค\.|สิงหาคม|ส\.ค\.|กันยายน|ก\.ย\.|ตุลาคม|ต\.ค\.|พฤศจิกายน|พ\.ย\.|ธันวาคม|ธ\.ค\.)\s+(\d{4})/);
  if (!m) return '';
  const day = parseInt(m[1], 10);
  const month = THAI_MONTHS[m[2]];
  let year = parseInt(m[3], 10);
  if (year > 2400) year -= 543;
  if (!month || day < 1 || day > 31 || year < 1990 || year > 2100) return '';
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

async function extractPdfText(filePath) {
  try {
    const pdfParse = require('pdf-parse');
    const buf = fs.readFileSync(filePath);
    if (typeof pdfParse === 'function') {
      const data = await pdfParse(buf);
      return data?.text || '';
    }
    if (pdfParse && typeof pdfParse.PDFParse === 'function') {
      const parser = new pdfParse.PDFParse({ data: buf });
      const res = await parser.getText();
      return res?.text || '';
    }
    return '';
  } catch {
    return '';
  }
}

async function extractContractFieldsFromPdf(filePath) {
  const raw = await extractPdfText(filePath);
  if (!raw || raw.trim().length < 20) return {};

  const text = normalizeThaiDigits(raw).replace(/\r/g, ' ');
  const out = {};

  // Contract value: จำนวนเงิน ... บาท / เป็นเงินทั้งสิ้น ... บาท
  const valMatch = text.match(/(?:จำนวนเงิน|เป็นเงินทั้งสิ้น|มูลค่าสัญญา|ราคารวมทั้งสิ้น)\s*[:\s]*([\d,]+(?:\.\d{2})?)\s*บาท/);
  if (valMatch) {
    const n = parseFloat(valMatch[1].replace(/,/g, ''));
    if (Number.isFinite(n) && n > 0) out.contract_value = n;
  }

  // Sign date: ทำขึ้น ณ วันที่ ... / ลงวันที่ ...
  const signMatch = text.match(/(?:ทำขึ้น\s*ณ\s*วันที่|ลงวันที่|ทำสัญญาเมื่อวันที่)\s*([^\n]{5,35})/);
  if (signMatch) {
    const d = parseThaiDatePhrase(signMatch[1]);
    if (d) out.sign_date = d;
  }

  // Delivery date: ภายในวันที่ ...
  const delivMatch = text.match(/(?:ส่งมอบ.*ภายในวันที่|ครบกำหนดส่งมอบ.*วันที่|ภายในวันที่)\s*([^\n]{5,35})/);
  if (delivMatch) {
    const d = parseThaiDatePhrase(delivMatch[1]);
    if (d) out.delivery_date = d;
  }

  // Guarantee amount: หลักประกันสัญญา ... จำนวนเงิน ... บาท
  const gMatch = text.match(/หลักประกัน(?:สัญญา)?[^.\n]{0,80}?([\d,]+(?:\.\d{2})?)\s*บาท/);
  if (gMatch) {
    const n = parseFloat(gMatch[1].replace(/,/g, ''));
    if (Number.isFinite(n) && n > 0) out.guarantee_amount = n;
  }

  return out;
}

module.exports = {
  computeFileSha256,
  extractContractFieldsFromPdf
};
