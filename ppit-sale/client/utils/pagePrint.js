import { useEffect, useState } from 'react';
import { apiRequest } from '../../../client/src/api';
import { escapePrintHtml } from './printLayout';

// These pages own their tables and paper geometry. Only the letterhead is shared.
export const pagePrintTypes = {
  'ERP-PAGE': 'รายงาน ERP ตามหน้าจอ',
  'PERIOD-PAGE': 'รายงานตามงวด',
  'FS-PAGE': 'งบกำไรขาดทุนและงบดุลตามหน้าจอ',
  'ENTRY-PAGE': 'เอกสารบัญชีคู่',
  'CHEQUE-PAGE': 'เช็คสั่งจ่าย'
};

export function usePagePrint(type) {
  const [template, setTemplate] = useState(null);
  useEffect(() => {
    if (!type) return;
    let live = true;
    apiRequest('/api/erp/print-templates?active_only=1&doc_type=' + type)
      .then(({ data }) => {
        if (live) setTemplate(data.find(t => t.doc_type === type) || {});
      })
      .catch(() => { if (live) setTemplate({ failed: true }); });
    return () => { live = false; };
  }, [type]);
  const header = template?.header_title_th || '';
  const footer = template?.footer_note || '';
  const ready = () => {
    if (!template) { window.alert('กำลังโหลดแม่แบบ กรุณาลองอีกครั้ง'); return false; }
    return !template.failed || window.confirm('โหลดแม่แบบไม่ได้ ต้องการพิมพ์ด้วยรูปแบบเดิมหรือไม่');
  };
  function decorate(html) {
    if (!header && !footer) return html;
    return html.replace(/<body[^>]*>/i, tag => tag + '<strong>' + escapePrintHtml(header) + '</strong>')
      .replace(/<\/body>/i, tag => '<footer>' + escapePrintHtml(footer) + '</footer>' + tag);
  }
  return { header, footer, ready, decorate };
}
