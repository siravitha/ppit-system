export const printLayoutSchema = __SALE_PRINT_LAYOUT__;

export function layoutColumns(docType) {
  const { columnsByType, saleTypes, saleColumns, purchaseColumns } = printLayoutSchema;
  return columnsByType[docType] || (saleTypes.includes(docType) ? saleColumns : purchaseColumns);
}

export function defaultPrintLayout(docType) {
  const { blocks, saleTypes, saleWidths } = printLayoutSchema;
  const count = layoutColumns(docType).length;
  const widths = count === 5 ? [7, 42, 17, 17, 17]
    : count === 7 ? [6, 31, 12, 11, 9, 14, 17]
    : [6, 38, 12, 10, 16, 18];
  return {
    version: 1,
    blocks: blocks.map(({ id, slot }) => ({ id, slot })),
    tableWidth: 100,
    tableAlign: 'center',
    columns: saleTypes.includes(docType) ? [...saleWidths] : widths
  };
}

export function escapePrintHtml(value) {
  return String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export function applyPrintLayout(html, layout, { preview = false, margin = 10 } = {}) {
  if (!layout && !preview) return html;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const style = doc.createElement('style');
  const m = layout?.margins;
  const t = layout?.typography;
  const hasSheet = Boolean(doc.querySelector('.sheet'));
  const marginCss = m
    ? hasSheet
      ? `.sheet { padding: ${m.top}mm ${m.right}mm ${m.bottom}mm ${m.left}mm !important; }`
      : `@page { margin: ${m.top}mm ${m.right}mm ${m.bottom}mm ${m.left}mm !important; }
         @media screen { .page-wrap { padding: ${m.top}mm ${m.right}mm ${m.bottom}mm ${m.left}mm !important; } }`
    : '';
  const typoCss = t && (t.fontSize || t.lineHeight)
    ? `body { ${t.fontSize ? `font-size: ${t.fontSize}px !important;` : ''} ${t.lineHeight ? `line-height: ${t.lineHeight} !important;` : ''} }`
    : '';
  style.textContent = `
    ${preview ? `@media screen { body { box-sizing: border-box; padding: ${margin}mm; } }` : ''}
    ${marginCss}
    ${typoCss}
    .print-layout-row { display: flex; gap: 10px; align-items: flex-start; margin-bottom: 8px; }
    .print-layout-row > [data-print-block] { box-sizing: border-box; flex: 0 0 calc((100% - 10px) / 2); min-width: 0; }
    .print-layout-row > [data-print-block]:only-child { flex-basis: 50%; }
    .print-layout-row > .print-layout-right:only-child { margin-left: auto; }
    .print-layout-content > [data-print-block] { margin-bottom: 8px; }
    .print-layout-content [data-print-block] { overflow-wrap: anywhere; }
    .print-layout-content [data-print-block] img { max-inline-size: 100%; }
    .print-layout-content .logo { max-inline-size: min(100%, 96px); }
    .print-layout-content [data-print-block="logo"] { text-align: start; }
    .print-layout-content [data-print-block="logo"].print-layout-right { text-align: end; }
    .print-layout-content .sum-tbl { max-width: 100%; }
    .print-layout-content .items-table { table-layout: fixed; height: auto; }
    .print-layout-content .items-table :is(th, td) { padding-inline: 3px; white-space: normal; }
    .print-layout-content .items-table thead { display: table-header-group; }
    @media print {
      .print-layout-content tr, .print-layout-row, .print-layout-content [data-print-block="signatures"] { break-inside: avoid; }
    }
  `;
  doc.head.append(style);
  if (!layout?.blocks) return '<!doctype html>' + doc.documentElement.outerHTML;

  for (const sheet of doc.querySelectorAll('[data-print-layout]')) {
    const blocks = new Map([...sheet.querySelectorAll('[data-print-block]')]
      .map((element) => [element.dataset.printBlock, element]));
    const content = doc.createElement('div');
    content.className = 'print-layout-content';
    let row;
    let lastSlot;
    for (const { id, slot } of layout.blocks) {
      const element = blocks.get(id);
      if (!element) continue;
      if (slot === 'full') {
        content.append(element);
        row = null;
      } else {
        element.classList.add(`print-layout-${slot}`);
        if (row && lastSlot === 'left' && slot === 'right') {
          row.append(element);
          row = null;
        } else {
          row = doc.createElement('div');
          row.className = 'print-layout-row';
          row.append(element);
          content.append(row);
          lastSlot = slot;
        }
      }
    }
    const table = blocks.get('items');
    if (table) {
      table.style.width = `${layout.tableWidth}%`;
      table.style.marginLeft = layout.tableAlign === 'left' ? '0' : 'auto';
      table.style.marginRight = layout.tableAlign === 'right' ? '0' : 'auto';
      const headings = table.querySelectorAll('thead tr:first-child th');
      if (layout.columns?.length === headings.length) {
        const group = doc.createElement('colgroup');
        headings.forEach((heading, index) => {
          heading.style.removeProperty('width');
          const col = doc.createElement('col');
          col.style.width = `${layout.columns[index]}%`;
          group.append(col);
        });
        table.prepend(group);
      }
    }
    for (const element of [...sheet.children]) {
      if (!element.classList.contains('void-watermark')) element.remove();
    }
    sheet.append(content);
  }
  return '<!doctype html>' + doc.documentElement.outerHTML;
}
