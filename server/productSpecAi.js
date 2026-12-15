const { getAiConfig, chatWithOllama } = require('./aiClient');

function extractJsonObject(raw) {
  const text = String(raw || '').trim();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const candidate = fenced ? fenced[1].trim() : text;
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(candidate.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

/**
 * Official manufacturer domain allowlist by normalized brand name / alias.
 * Only pages hosted on these domains (or their subdomains) are trusted for external spec & warranty lookup.
 */
const OFFICIAL_BRAND_DOMAINS = {
  // Computers, Notebooks & Workstations
  apple: ['apple.com', 'support.apple.com'],
  lenovo: ['lenovo.com', 'psref.lenovo.com', 'support.lenovo.com'],
  dell: ['dell.com', 'delltechnologies.com'],
  hp: ['hp.com', 'support.hp.com', 'h20195.www2.hp.com'],
  asus: ['asus.com'],
  acer: ['acer.com'],
  msi: ['msi.com'],
  microsoft: ['microsoft.com', 'learn.microsoft.com'],
  surface: ['microsoft.com', 'support.microsoft.com'],
  samsung: ['samsung.com'],
  lg: ['lg.com'],
  huawei: ['huawei.com', 'consumer.huawei.com', 'e.huawei.com'],
  razer: ['razer.com', 'mysupport.razer.com'],
  gigabyte: ['gigabyte.com'],
  fujitsu: ['fujitsu.com'],
  dynabook: ['dynabook.com'],
  toshiba: ['dynabook.com', 'toshiba.com'],
  vaio: ['vaio.com'],
  framework: ['frame.work'],

  // CPUs, GPUs & Chipsets
  intel: ['intel.com', 'ark.intel.com'],
  amd: ['amd.com'],
  nvidia: ['nvidia.com'],
  qualcomm: ['qualcomm.com'],
  mediatek: ['mediatek.com'],
  'apple silicon': ['apple.com'],
  arm: ['arm.com'],
  broadcom: ['broadcom.com'],
  'texas instruments': ['ti.com'],
  ti: ['ti.com'],
  micron: ['micron.com'],
  'sk hynix': ['skhynix.com'],
  tsmc: ['tsmc.com'],

  // PC Components
  asrock: ['asrock.com'],
  biostar: ['biostar.com.tw'],
  corsair: ['corsair.com'],
  'cooler master': ['coolermaster.com'],
  coolermaster: ['coolermaster.com'],
  nzxt: ['nzxt.com'],
  thermaltake: ['thermaltake.com'],
  'lian li': ['lian-li.com'],
  'fractal design': ['fractal-design.com'],
  seasonic: ['seasonic.com'],
  noctua: ['noctua.at'],
  deepcool: ['deepcool.com'],
  'g.skill': ['gskill.com'],
  gskill: ['gskill.com'],
  kingston: ['kingston.com'],
  crucial: ['crucial.com'],
  adata: ['adata.com'],
  apacer: ['apacer.com'],
  teamgroup: ['teamgroupinc.com'],
  'western digital': ['westerndigital.com', 'wd.com'],
  wd: ['westerndigital.com', 'wd.com'],
  seagate: ['seagate.com'],
  kioxia: ['kioxia.com'],
  solidigm: ['solidigm.com'],
  sapphire: ['sapphiretech.com'],
  powercolor: ['powercolor.com'],
  zotac: ['zotac.com'],
  palit: ['palit.com'],
  galax: ['galax.com'],
  pny: ['pny.com'],

  // Enterprise & Networking
  cisco: ['cisco.com'],
  hpe: ['hpe.com', 'support.hpe.com'],
  'hewlett packard enterprise': ['hpe.com'],
  'hpe aruba': ['arubanetworks.com', 'hpe.com'],
  aruba: ['arubanetworks.com', 'hpe.com'],
  juniper: ['juniper.net'],
  'juniper networks': ['juniper.net'],
  fortinet: ['fortinet.com'],
  'palo alto': ['paloaltonetworks.com'],
  'palo alto networks': ['paloaltonetworks.com'],
  'check point': ['checkpoint.com'],
  checkpoint: ['checkpoint.com'],
  hillstone: ['hillstonenet.com'],
  'hillstone networks': ['hillstonenet.com'],
  sophos: ['sophos.com'],
  sonicwall: ['sonicwall.com'],
  ubiquiti: ['ui.com'],
  unifi: ['ui.com'],
  mikrotik: ['mikrotik.com'],
  ruijie: ['ruijienetworks.com'],
  'ruijie networks': ['ruijienetworks.com'],
  'huawei enterprise': ['e.huawei.com', 'huawei.com'],
  h3c: ['h3c.com'],
  'tp-link': ['tp-link.com'],
  tplink: ['tp-link.com'],
  'd-link': ['dlink.com'],
  dlink: ['dlink.com'],
  netgear: ['netgear.com'],
  linksys: ['linksys.com'],
  zyxel: ['zyxel.com'],
  'extreme networks': ['extremenetworks.com'],
  arista: ['arista.com'],
  'arista networks': ['arista.com'],
  supermicro: ['supermicro.com'],
  ibm: ['ibm.com'],
  oracle: ['oracle.com'],
  nutanix: ['nutanix.com'],
  synology: ['synology.com'],
  qnap: ['qnap.com'],
  truenas: ['truenas.com', 'ixsystems.com'],
  ixsystems: ['ixsystems.com', 'truenas.com'],

  // Peripherals
  logitech: ['logitech.com', 'support.logi.com'],
  steelseries: ['steelseries.com'],
  hyperx: ['hyperx.com'],
  keychron: ['keychron.com'],
  glorious: ['gloriousgaming.com'],
  elgato: ['elgato.com'],
  wacom: ['wacom.com'],
  benq: ['benq.com'],
  aoc: ['aoc.com'],
  viewsonic: ['viewsonic.com'],
  philips: ['philips.com', 'philips.co.th'],
  sony: ['sony.com', 'sony.co.th'],
  creative: ['creative.com'],
  bose: ['bose.com'],
  jbl: ['jbl.com'],
  shure: ['shure.com'],
  rode: ['rode.com'],
  anker: ['anker.com'],
  ugreen: ['ugreen.com'],
  belkin: ['belkin.com'],
  baseus: ['baseus.com'],

  // Printers, Scanners & Office
  canon: ['canon.com', 'th.canon', 'canon.co.th'],
  epson: ['epson.com', 'epson.co.th'],
  brother: ['brother.com', 'brother.co.th'],
  ricoh: ['ricoh.com', 'ricoh.co.th'],
  xerox: ['xerox.com'],
  kyocera: ['kyoceradocumentsolutions.com'],
  'konica minolta': ['konicaminolta.com'],
  fujifilm: ['fujifilm.com'],
  lexmark: ['lexmark.com'],
  pantum: ['pantum.com'],
  zebra: ['zebra.com'],
  honeywell: ['honeywell.com', 'sps.honeywell.com'],

  // UPS & Power
  apc: ['apc.com', 'se.com'],
  'schneider electric': ['se.com', 'apc.com'],
  eaton: ['eaton.com'],
  vertiv: ['vertiv.com'],
  emerson: ['vertiv.com'],
  cyberpower: ['cyberpower.com'],
  delta: ['deltapowersolutions.com', 'deltaww.com'],
  syndome: ['syndome.com'],
  leonics: ['leonics.com'],

  // CCTV & Physical Security
  hikvision: ['hikvision.com'],
  dahua: ['dahuasecurity.com'],
  axis: ['axis.com'],
  'axis communications': ['axis.com'],
  hanwha: ['hanwhavision.com'],
  'hanwha vision': ['hanwhavision.com'],
  bosch: ['boschsecurity.com'],
  'bosch security': ['boschsecurity.com'],
  uniview: ['uniview.com'],
  imou: ['imoulife.com'],
  ezviz: ['ezviz.com'],
  tapo: ['tapo.com', 'tp-link.com'],

  // Software, Cloud & Security
  google: ['cloud.google.com', 'workspace.google.com', 'support.google.com'],
  aws: ['aws.amazon.com'],
  amazon: ['aws.amazon.com'],
  adobe: ['adobe.com', 'helpx.adobe.com'],
  autodesk: ['autodesk.com'],
  vmware: ['vmware.com', 'broadcom.com'],
  'red hat': ['redhat.com'],
  redhat: ['redhat.com'],
  canonical: ['ubuntu.com', 'canonical.com'],
  ubuntu: ['ubuntu.com', 'canonical.com'],
  sap: ['sap.com'],
  salesforce: ['salesforce.com'],
  servicenow: ['servicenow.com'],
  atlassian: ['atlassian.com'],
  cloudflare: ['cloudflare.com', 'developers.cloudflare.com'],
  crowdstrike: ['crowdstrike.com'],
  'trend micro': ['trendmicro.com'],
  trendmicro: ['trendmicro.com'],
  kaspersky: ['kaspersky.com'],
  eset: ['eset.com'],
  bitdefender: ['bitdefender.com'],
  veeam: ['veeam.com'],
  veritas: ['veritas.com']
};

function resolveOfficialDomains(brand) {
  const raw = String(brand || '').trim().toLowerCase();
  if (!raw) return [];
  if (OFFICIAL_BRAND_DOMAINS[raw]) return OFFICIAL_BRAND_DOMAINS[raw];
  const cleaned = raw.replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim();
  if (OFFICIAL_BRAND_DOMAINS[cleaned]) return OFFICIAL_BRAND_DOMAINS[cleaned];
  for (const [key, domains] of Object.entries(OFFICIAL_BRAND_DOMAINS)) {
    if (cleaned === key || cleaned.startsWith(`${key} `) || cleaned.includes(key)) {
      return domains;
    }
  }
  return [];
}

function isHostAllowed(hostname, allowedDomains, brand) {
  const host = String(hostname || '').toLowerCase().replace(/^www\./, '');
  if (!host) return false;
  if (allowedDomains.length > 0) {
    return allowedDomains.some((d) => {
      const dom = d.toLowerCase().replace(/^www\./, '');
      return host === dom || host.endsWith(`.${dom}`);
    });
  }
  const brandSlug = String(brand || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  return brandSlug.length >= 3 && host.includes(brandSlug);
}

function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

function htmlToPlainText(html, maxLen = 6500) {
  const stripped = String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<(br|p|div|li|tr|h[1-6])[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');
  return decodeHtmlEntities(stripped)
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, maxLen);
}

async function fetchWithTimeout(url, timeoutMs = 8000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      signal: ctrl.signal,
      redirect: 'follow',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9,th;q=0.8'
      }
    });
    if (!res.ok) return null;
    const ct = String(res.headers.get('content-type') || '').toLowerCase();
    if (!ct.includes('text/html') && !ct.includes('text/plain') && !ct.includes('xhtml')) {
      return null;
    }
    const text = await res.text();
    return { url: res.url || url, html: text };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function extractDuckDuckGoLinks(html) {
  const links = [];
  const seen = new Set();
  const re = /href="([^"]+)"[^>]*class="[^"]*result__a[^"]*"|class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"/gi;
  let match;
  while ((match = re.exec(html)) !== null) {
    let rawHref = match[1] || match[2] || '';
    if (!rawHref) continue;
    if (rawHref.startsWith('//')) rawHref = `https:${rawHref}`;
    try {
      const parsed = new URL(rawHref, 'https://html.duckduckgo.com');
      let targetUrl = rawHref;
      if (parsed.hostname.includes('duckduckgo.com') && parsed.searchParams.get('uddg')) {
        targetUrl = decodeURIComponent(parsed.searchParams.get('uddg'));
      }
      if (/^https?:\/\//i.test(targetUrl) && !seen.has(targetUrl)) {
        seen.add(targetUrl);
        links.push(targetUrl);
      }
    } catch {
      // Ignore malformed links
    }
  }
  return links;
}

async function querySearxng(searxngUrl, query, timeoutMs = 10000) {
  const base = String(searxngUrl || '').trim().replace(/\/+$/, '');
  if (!base) return { ok: false, error: 'ยังไม่ได้ตั้งค่า SearXNG URL', results: [] };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const url = `${base}/search?format=json&q=${encodeURIComponent(query)}&language=all`;
    const res = await fetch(url, {
      method: 'GET',
      signal: ctrl.signal,
      headers: { Accept: 'application/json' }
    });
    if (!res.ok) {
      return { ok: false, error: `SearXNG HTTP ${res.status}`, results: [] };
    }
    const data = await res.json();
    return {
      ok: true,
      error: null,
      results: Array.isArray(data?.results) ? data.results : []
    };
  } catch (err) {
    return { ok: false, error: err?.message || 'เชื่อมต่อ SearXNG ไม่ได้', results: [] };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Search official manufacturer websites via SearXNG on DGX and fetch verified product/warranty pages.
 */
async function searchOfficialProductPages({ brand = '', model = '', sku = '', part_number = '', searxngUrl = '' }) {
  const allowedDomains = resolveOfficialDomains(brand);
  const terms = [brand, model, sku, part_number].map((v) => String(v || '').trim()).filter(Boolean);
  if (terms.length === 0) return { allowedDomains, pages: [], searchError: null };

  const baseQuery = terms.join(' ');
  const queries = [];
  if (allowedDomains.length > 0) {
    const siteExpr = allowedDomains.slice(0, 3).map((d) => `site:${d}`).join(' OR ');
    queries.push(`(${siteExpr}) ${baseQuery} specifications`);
    queries.push(`(${siteExpr}) ${baseQuery} warranty`);
  } else {
    queries.push(`${baseQuery} official specifications warranty`);
  }

  const candidateMap = new Map();
  let lastSearchError = null;

  for (const q of queries) {
    const sx = await querySearxng(searxngUrl, q, 10000);
    if (!sx.ok) {
      lastSearchError = sx.error;
      continue;
    }
    for (const item of sx.results) {
      const link = String(item?.url || '').trim();
      if (!link) continue;
      try {
        const u = new URL(link);
        if (!isHostAllowed(u.hostname, allowedDomains, brand)) continue;
        if (!candidateMap.has(link)) {
          candidateMap.set(link, {
            url: link,
            title: String(item.title || link).trim(),
            snippet: String(item.content || '').trim()
          });
        }
      } catch {
        // Skip invalid URL
      }
    }
    if (candidateMap.size >= 4) break;
  }

  const pages = [];
  for (const cand of Array.from(candidateMap.values()).slice(0, 3)) {
    const fetched = await fetchWithTimeout(cand.url, 8000);
    const pageText = fetched?.html ? htmlToPlainText(fetched.html, 5500) : '';
    const combinedText = [
      cand.snippet ? `Search Snippet: ${cand.snippet}` : '',
      pageText.length >= 150 ? `Page Content:\n${pageText}` : ''
    ]
      .filter(Boolean)
      .join('\n\n');

    if (combinedText.length < 40) continue;
    const titleMatch = fetched?.html?.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const title = titleMatch
      ? decodeHtmlEntities(titleMatch[1]).replace(/\s+/g, ' ').trim()
      : cand.title;
    pages.push({ url: fetched?.url || cand.url, title, text: combinedText });
  }
  return { allowedDomains, pages, searchError: pages.length === 0 ? lastSearchError : null };
}

/**
 * Generate 7-10 structured product/service specification bullet points grounded strictly in official sources.
 */
async function generateProductSpecWithAi({
  brand = '',
  model = '',
  sku = '',
  part_number = '',
  item_type = 'product',
  name = ''
}) {
  const cfg = getAiConfig();
  if (!cfg.ai_enabled) {
    throw new Error('Local AI ถูกปิดใช้งานอยู่ กรุณาเปิดใช้งานในเมนูตั้งค่า Local AI (DGX)');
  }

  const { allowedDomains, pages, searchError } = await searchOfficialProductPages({
    brand,
    model,
    sku,
    part_number,
    searxngUrl: cfg.ai_searxng_url
  });
  if (pages.length === 0 && searchError) {
    throw new Error(`ไม่สามารถค้นหาผ่าน SearXNG (${cfg.ai_searxng_url}): ${searchError}`);
  }

  const isService = item_type === 'service';
  const sourceBlock = pages.length > 0
    ? pages
        .map((p, idx) => `--- OFFICIAL SOURCE ${idx + 1} (${p.url}) ---\nTitle: ${p.title}\n${p.text}`)
        .join('\n\n')
    : 'NO OFFICIAL EXTERNAL PAGES RETRIEVED.';

  const system = [
    'คุณคือผู้เชี่ยวชาญด้านสเปคสินค้าไอทีและเอกสารเสนอราคาองค์กร',
    'หน้าที่: สรุปสเปคสินค้า/บริการเป็นภาษาไทยผสมคำศัพท์เทคนิคมาตรฐานสำหรับใบเสนอราคา จำนวน 7 ถึง 10 ข้อ',
    'กฎเหล็ก:',
    '1. ใช้ข้อมูลจาก OFFICIAL SOURCE ที่แนบมาเท่านั้น ห้ามแต่งสเปคหรือแต่งระยะเวลาการรับประกันเองโดยเด็ดขาด',
    '2. ข้อสุดท้ายหรือหนึ่งใน 7-10 ข้อ ต้องเป็นหัวข้อ "การรับประกัน (Warranty)" เสมอ:',
    '   - หาก OFFICIAL SOURCE ระบุข้อมูลรับประกัน/Warranty ให้สรุประยะเวลา เงื่อนไข และระบุชื่อเจ้าของผลิตภัณฑ์/โดเมนอ้างอิง',
    '   - หากไม่พบข้อมูลรับประกันใน OFFICIAL SOURCE หรือไม่มี OFFICIAL SOURCE ให้ระบุว่า "การรับประกัน: N/A (ไม่พบข้อมูลรับประกันจากเว็บไซต์เจ้าของผลิตภัณฑ์)" เท่านั้น',
    '3. ตอบเป็น JSON เท่านั้น ตามโครงสร้าง:',
    '   {"suggested_name": "ชื่อสินค้ามาตรฐาน", "specs": ["หัวข้อ: รายละเอียด", ...7-10 items...], "warranty_found": true|false, "warranty_summary": "..."}'
  ].join('\n');

  const prompt = [
    `ประเภท: ${isService ? 'บริการ / ซอฟต์แวร์ / MA' : 'สินค้าฮาร์ดแวร์ / ครุภัณฑ์'}`,
    `ยี่ห้อ (Brand): ${brand || '-'}`,
    `รุ่น (Model): ${model || '-'}`,
    `รหัสสินค้า (SKU): ${sku || '-'}`,
    `Part Number: ${part_number || '-'}`,
    `ชื่อที่กรอกไว้: ${name || '-'}`,
    isService
      ? 'แนวทาง 7-10 ข้อสำหรับบริการ/ซอฟต์แวร์: ขอบเขตงาน/ความสามารถหลัก, รูปแบบไลเซนส์/การส่งมอบ, ระบบที่รองรับ, ความปลอดภัย/มาตรฐาน, SLA/เวลาตอบสนอง, การบำรุงรักษา/อัปเดต, การรับประกัน/Support จากเจ้าของผลิตภัณฑ์ (หรือ N/A), เอกสารส่งมอบ'
      : 'แนวทาง 7-10 ข้อสำหรับสินค้า: หน่วยประมวลผล/ชิปเซ็ต, หน่วยความจำ, พื้นที่จัดเก็บข้อมูล, การแสดงผล/ประสิทธิภาพหลัก, พอร์ตเชื่อมต่อ/เครือข่าย, ระบบปฏิบัติการ/ซอฟต์แวร์, ระบบจ่ายไฟ/ขนาด, อุปกรณ์ในกล่อง/มาตรฐาน, การรับประกัน (Warranty จากเจ้าของผลิตภัณฑ์ หรือ N/A)',
    '',
    sourceBlock
  ].join('\n');

  const raw = await chatWithOllama({
    model: cfg.ai_text_model,
    system,
    prompt,
    formatJson: true,
    temperature: 0.05,
    timeoutMs: 90000
  });

  const parsed = extractJsonObject(raw) || {};
  let specs = Array.isArray(parsed.specs)
    ? parsed.specs.map((s) => String(s || '').replace(/^\d+[\.\)]\s*/, '').trim()).filter(Boolean)
    : [];

  if (specs.length === 0) {
    specs = [
      `รุ่นสินค้า: ${[brand, model, sku].filter(Boolean).join(' ') || '-'}`,
      'รายละเอียดสเปค: N/A (ไม่สามารถดึงรายละเอียดสเปคจากเว็บไซต์เจ้าของผลิตภัณฑ์ได้)',
      'การรับประกัน: N/A (ไม่พบข้อมูลรับประกันจากเว็บไซต์เจ้าของผลิตภัณฑ์)'
    ];
  }

  const hasWarrantyLine = specs.some((line) => /รับประกัน|warranty/i.test(line));
  if (!hasWarrantyLine) {
    specs.push(
      parsed.warranty_found && parsed.warranty_summary
        ? `การรับประกัน: ${parsed.warranty_summary}`
        : 'การรับประกัน: N/A (ไม่พบข้อมูลรับประกันจากเว็บไซต์เจ้าของผลิตภัณฑ์)'
    );
  }

  if (pages.length === 0) {
    specs = specs.map((line) =>
      /รับประกัน|warranty/i.test(line)
        ? 'การรับประกัน: N/A (ไม่พบข้อมูลรับประกันจากเว็บไซต์เจ้าของผลิตภัณฑ์)'
        : line
    );
  }

  specs = specs.slice(0, 10);
  const formattedDescription = specs.map((line, idx) => `${idx + 1}. ${line}`).join('\n');

  return {
    ok: true,
    suggested_name: String(parsed.suggested_name || [brand, model].filter(Boolean).join(' ') || sku || '').trim(),
    description: formattedDescription,
    specs,
    warranty_found: pages.length > 0 && Boolean(parsed.warranty_found),
    sources: pages.map((p) => ({ title: p.title, url: p.url })),
    allowed_domains: allowedDomains,
    model_used: cfg.ai_text_model
  };
}

module.exports = {
  OFFICIAL_BRAND_DOMAINS,
  resolveOfficialDomains,
  searchOfficialProductPages,
  generateProductSpecWithAi
};
