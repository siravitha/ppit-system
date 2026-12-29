import React from 'react';
import AccountingPaper from './AccountingPaper';
import { defaultPrintLayout } from '../utils/printLayout';

export function reportLandscape(template, count) {
  const orientation = template.layout?.report?.orientation;
  return orientation === 'landscape' || (orientation !== 'portrait' && count >= 7);
}

export default function ReportLayoutEditor({ template, onChange }) {
  const config = template.layout?.report || {
    orientation:'auto', titleSide:'right', fieldsAt:'bottom', density:'normal'
  };
  const change = (key,value) => {
    const layout = template.doc_type === 'JV'
      ? (template.layout?.blocks ? template.layout : { ...defaultPrintLayout('JV'), ...(template.layout || {}), version: 1 })
      : { ...(template.layout || {}), version: 2 };
    onChange({ ...layout, report:{ ...config, [key]:value } });
  };
  const controls = [
    ['orientation','แนวกระดาษ',{auto:'ตามจำนวนคอลัมน์',portrait:'แนวตั้ง',landscape:'แนวนอน'}],
    ['titleSide','ตำแหน่งชื่อรายงาน',{left:'ซ้าย',right:'ขวา'}],
    ['fieldsAt','ช่องกรอกเพิ่มเติม',{top:'ก่อนตาราง',bottom:'หลังตาราง'}],
    ['density','ระยะห่างแถว',{compact:'กระชับ',normal:'ปกติ',roomy:'กว้าง'}]
  ];
  return <div className="space-y-3">
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {controls.map(([key,label,options]) => <label key={key}>{label}
        <select className="block w-full rounded-xl border border-slate-300 py-2 px-3 mt-1"
          value={config[key]} onChange={e => change(key,e.target.value)}>
          {Object.entries(options).map(([id,name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>)}
    </div>
    <p>ตัวอย่างผังจากข้อมูลจำลอง คอลัมน์จริงขึ้นกับรายงานที่เลือก</p>
    <div className="h-80">
      <AccountingPaper snapshot={{
        type:template.doc_type, template, company:{ company_name:'บริษัทตัวอย่าง' },
        caption:'ตัวอย่างรายงาน', landscape:reportLandscape(template,3),
        report:{ headers:['รหัส','รายการ','ยอดรวม'],rows:[['01','รายการตัวอย่าง',100]],totals:[2] },
        fields:[['หมายเหตุ','ตัวอย่างช่องกรอก']]
      }} />
    </div>
  </div>;
}
