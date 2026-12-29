import { totalsRow } from '../utils/accountingReports.mjs';
import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { generateCode128Svg } from '../utils/barcodeSvg';

const fmt = new Intl.NumberFormat('th-TH',{ minimumFractionDigits:2, maximumFractionDigits:2 });
function Cells({ row }) {
  return row.map((cell,i) => <td key={i} className={typeof cell === 'number' ? 'number' : ''}>
    {typeof cell === 'number' ? fmt.format(cell) : cell}
  </td>);
}

export default function AccountingPaper({ frame, snapshot, id }) {
  const [body,setBody] = useState(null);
  const { report:r, template:t, company:c, fields, caption, landscape, type, qr, photo } = snapshot;
  const color = /^#[0-9a-f]{6}$/i.test(t.accent_color) ? t.accent_color : '#0f766e';
  const a5 = t.paper_size === 'A5';
  const size = a5 ? 'A5' : 'A4';
  const width = (landscape ? (a5 ? 210 : 297) : (a5 ? 148 : 210)) - 20;
  const label = type === 'FA-LBL';
  const layout = t.layout?.report;
  const customMargins = t.layout?.margins;
  const customTypo = t.layout?.typography;
  const pageMarginTop = customMargins ? customMargins.top : 22;
  const pageMarginBottom = customMargins ? customMargins.bottom : 9;
  const pageMarginLeft = customMargins ? customMargins.left : 10;
  const pageMarginRight = customMargins ? customMargins.right : 10;
  const marginDeltaMm = (pageMarginTop - 22) + (pageMarginBottom - 9);
  const pagedHeightMm = Math.max(100, (landscape ? (a5 ? 117 : 177) : (a5 ? 177 : 261)) - marginDeltaMm);
  const fontSizeCss = customTypo?.fontSize ? `${customTypo.fontSize}px` : '12px';
  const lineHeightCss = customTypo?.lineHeight ? String(customTypo.lineHeight) : '1.45';
  const left = layout?.titleSide === 'left';
  const top = layout?.fieldsAt === 'top';
  const padding = layout?.density === 'compact' ? 2 : layout?.density === 'roomy' ? 6 : 4;
  const fieldRows = fields.map(([k,v],j) => <div key={j} className="field"><strong>{k}</strong>　{v}</div>);
  const capacity = Math.max(2, Math.floor(((landscape ? 13 : 21.5) - (a5 ? 7 : 0)) * 26 / (18 + padding * 2)));
  const pages = [];
  let start = 0, used = 0;
  r.rows.forEach((row,i) => {
    const weight = Math.max(1,...row.map(cell => Math.ceil(String(cell).length / Math.max(10,Math.floor(width*0.65/row.length)))));
    if (used && used + weight > capacity) { pages.push([start,i]); start=i; used=0; }
    used += weight;
  });
  pages.push([start,r.rows.length]);
  const barcode = label && /^[ -~]+$/.test(r.code) ? generateCode128Svg(r.code,{showText:false}) : '';
  return <>
    <iframe title="ตัวอย่างเอกสาร" ref={frame} srcDoc="<!doctype html><html lang='th'><body></body></html>"
      onLoad={e => setBody(e.currentTarget.contentDocument.body)} className="w-full h-full border-0" />
    {body && createPortal(<>
      <style>{`
        @page { size: ${size} ${landscape?'landscape':'portrait'}; margin:${pageMarginTop}mm ${pageMarginRight}mm ${pageMarginBottom}mm ${pageMarginLeft}mm }
        *{box-sizing:border-box} body{margin:0;background:#e2e8f0;color:#172535;font:${fontSizeCss}/${lineHeightCss} Tahoma,sans-serif}
        article{background:white;padding:${Math.max(4, pageMarginTop - 1)}mm ${Math.max(4, pageMarginRight - 2)}mm ${Math.max(4, pageMarginBottom - 1)}mm ${Math.max(4, pageMarginLeft - 2)}mm;margin:12px auto;width:${width+16}mm;max-width:100%;overflow-wrap:anywhere;display:flex;flex-direction:column}
        article.paged{min-height:${pagedHeightMm}mm}
        article+article{break-before:page;page-break-before:always} header,.sign,footer{display:flex;justify-content:space-between;gap:10px;flex-shrink:0}
        header{align-items:center;border-bottom:2px solid ${color};padding-bottom:8px}header img{max-width:80px;max-height:54px}
        h2{margin:0;color:${color};font-size:18px} small{color:#536679} p{white-space:pre-wrap;margin:6px 0}
        .tbl-wrap{flex:1;min-height:0;display:flex;flex-direction:column}
        table{border-collapse:collapse;width:100%;font-size:${r.headers.length>6?10.5:12}px}
        thead{display:table-header-group} tfoot{display:table-row-group}
        td,th{border:1px solid #cbd5e1;padding:${padding}px 5px;text-align:left}th,.total{font-weight:bold;background:#f1f5f9;color:${color}}
        .number{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
        tr,.sign,.field,.tag,footer{break-inside:avoid;page-break-inside:avoid} .field{border-bottom:1px dotted #a2adbc;padding:4px 0;white-space:pre-wrap}
        .sign{padding-top:42px;text-align:center}.sign div{width:30%;border-top:1px solid #667788;padding:4px}
        footer{color:#475569;border-top:1px solid #ddd;margin-top:10px;padding-top:4px;font-size:10px}
        .tag{border:1px dashed #64748b;width:95mm;display:flex;align-items:center;padding:4mm;gap:8px}
        .tag svg{display:block;width:50mm;height:14mm}.tag img{width:27mm}
        @media print{body{background:white} article{width:100%;margin:0;padding:0} article.paged{height:${pagedHeightMm}mm;overflow:hidden} *{print-color-adjust:exact}}
      `}</style>
      {label ? <article><div className="tag"><img src={qr} alt="QR" /><div>
        <small>{c.company_name}</small><h2>{r.code}</h2>{r.name}
        {barcode && <div dangerouslySetInnerHTML={{__html:barcode}} />}
      </div></div></article> : pages.map(([first,end],i) => <article key={i} className={r.headers.length ? 'paged' : ''}>
        <header>
          {!!Number(t.show_logo) && c.company_logo && <img src={c.company_logo} alt="" />}
          <div style={{flex:1}}><strong>{c.company_name || 'PPIT Sale'}</strong><br/>{c.company_address}
            {!!Number(t.show_tax_id) && c.company_tax_id && <div>เลขผู้เสียภาษี {c.company_tax_id}</div>}</div>
          <div style={{textAlign:left?'left':'right',order:left?-1:1}}><h2>{t.header_title_th || t.template_name}</h2>
            <small>{t.header_title_en}</small><div>{type} {id ? '#' + id : ''}</div></div>
        </header>
        <p>{caption}</p>
        {r.note && <p>{r.note}</p>}
        {photo && i === 0 && <img alt="สินทรัพย์" src={photo} style={{maxWidth:150,maxHeight:90}} />}
        {top && i===0 && fieldRows}
        {!!r.headers.length && <div className="tbl-wrap"><table><thead><tr>{r.headers.map((h,j) => <th key={j}>{h}</th>)}</tr></thead>
          <tbody>
            {!!first && !!r.totals.length && <tr className="total"><Cells row={totalsRow(r,first,'ยกมา')} /></tr>}
            {r.rows.slice(first,end).map((row,j) => <tr key={j}><Cells row={row} /></tr>)}
            {!r.rows.length && <tr><td colSpan={r.headers.length}>ไม่พบรายการในช่วงที่เลือก</td></tr>}
            {!!r.totals.length && <tr className="total"><Cells row={totalsRow(r,end,end===r.rows.length?'รวม':'ยกไป')} /></tr>}
          </tbody></table></div>}
        {i===pages.length-1 && <>
          {!top && fieldRows}
          {!!snapshot.photos?.length && <div style={{display:'flex',gap:8,marginTop:10,breakInside:'avoid'}}>
            {snapshot.photos.map((src,n)=><img key={n} src={src} alt={'ภาพประกอบ '+(n+1)}
              style={{width:'31%',height:'34mm',objectFit:'contain'}}/>)}
          </div>}
          <p>{t.terms_text}</p>
        </>}
        {!!Number(t.show_signature) && <section className="sign">{[1,2,3].map(n => <div key={n}>
          {t['signer_label_'+n]}<br/><small>วันที่ ....... / ....... / ............</small></div>)}</section>}
        <footer><span>{t.footer_note || t.template_code}</span><span>หน้า {i+1} / {pages.length}</span></footer>
      </article>)}
    </>,body)}
  </>;
}
