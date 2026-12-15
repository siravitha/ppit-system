/**
 * Offline Code 128B Barcode SVG generator & Thai EAN-13 generator (zero dependencies).
 * Produces crisp vector barcodes readable by standard USB 1D/2D scanners and camera readers.
 */

// Standard ISO/IEC 15417 Code 128 bar/space width patterns (indices 0..106)
const CODE128_PATTERNS = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
  '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
  '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
  '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
  '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
  '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
  '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
  '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
  '114131', '311141', '411131', '211412', '211214', '211232', '2331112'
];

const START_B = 104;
const STOP = 106;

function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function encodeCode128B(rawText) {
  const clean = String(rawText || '')
    .trim()
    .replace(/[^\x20-\x7E]/g, '');
  if (!clean) return null;

  const codes = [START_B];
  let checksum = START_B;
  for (let i = 0; i < clean.length; i += 1) {
    const val = clean.charCodeAt(i) - 32;
    codes.push(val);
    checksum += val * (i + 1);
  }
  codes.push(checksum % 103);
  codes.push(STOP);

  const widths = [];
  for (const c of codes) {
    const pat = CODE128_PATTERNS[c];
    for (let j = 0; j < pat.length; j += 1) {
      widths.push(Number(pat[j]));
    }
  }
  return { text: clean, widths };
}

export function generateCode128Svg(
  rawText,
  { height = 46, barWidth = 1.6, quietZone = 10, showText = true, fontSize = 11 } = {}
) {
  const encoded = encodeCode128B(rawText);
  if (!encoded) return '';

  const { text, widths } = encoded;
  const totalModules = widths.reduce((sum, w) => sum + w, 0);
  const svgWidth = Math.round((totalModules * barWidth + quietZone * 2) * 100) / 100;
  const textHeight = showText ? fontSize + 5 : 0;
  const svgHeight = height + textHeight + 6;

  let x = quietZone;
  const rects = [];
  for (let i = 0; i < widths.length; i += 1) {
    const w = widths[i] * barWidth;
    if (i % 2 === 0) {
      rects.push(`<rect x="${x.toFixed(2)}" y="3" width="${w.toFixed(2)}" height="${height}" fill="#0f172a"/>`);
    }
    x += w;
  }

  const labelEl = showText
    ? `<text x="${(svgWidth / 2).toFixed(2)}" y="${height + fontSize + 4}" text-anchor="middle" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="${fontSize}" font-weight="600" fill="#0f172a">${escapeXml(text)}</text>`
    : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${svgWidth} ${svgHeight}" width="100%" height="${svgHeight}" style="max-width:${svgWidth}px;display:block;margin:0 auto;background:#ffffff">${rects.join('')}${labelEl}</svg>`;
}

/**
 * Generates a 13-digit Thai-prefix EAN-13 barcode with valid check digit.
 */
export function generateEan13Barcode(seed = '') {
  const digitsFromSeed = String(seed || '').replace(/\D/g, '');
  const rnd = `${Date.now().toString().slice(-6)}${Math.floor(100 + Math.random() * 900)}`;
  const body = `885${(digitsFromSeed + rnd).slice(0, 9).padEnd(9, '0')}`;
  let sum = 0;
  for (let i = 0; i < 12; i += 1) {
    const d = Number(body[i]) || 0;
    sum += i % 2 === 0 ? d : d * 3;
  }
  const checkDigit = (10 - (sum % 10)) % 10;
  return `${body}${checkDigit}`;
}
