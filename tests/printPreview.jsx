import React from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import QRCode from 'qrcode';
import AccountingPaper from '../ppit-sale/client/components/AccountingPaper';
import { makeSample } from '../ppit-sale/client/components/SalePrintLayoutEditor';
import Sale from '../ppit-sale/client/components/SaleDocPrintModal';
import Purchase from '../ppit-sale/client/components/PurchaseGrPrintModal';
import Wht from '../ppit-sale/client/components/Wht50TawiPrintModal';

const root=createRoot(document.getElementById('root'));
window.fetch=async()=>new Response(JSON.stringify({data:{},ok:true}),{headers:{'Content-Type':'application/json'}});
window.preview=async input=>{
  const {type,template,report}=input;
  const doc=makeSample(type);
  if(type==='FA-LBL') input.qr=await QRCode.toDataURL(report.code);
  const Modal=__SALE_PRINT_LAYOUT__.saleTypes.includes(type)?Sale:Purchase;
  flushSync(()=>root.render(null));
  flushSync(()=>root.render(type==='WHT50'
    ? <Wht doc={report.doc} template={template} savedCompany={input.company}/>
    : report ? <AccountingPaper snapshot={input}/> : <Modal doc={doc} mode={type} templatePreview={template}/>));
  if(type==='WHT50'){
    let html;
    window.open=()=>({document:{open(){},close(){},write(s){html=s},getElementById(){return null}}});
    document.querySelector('button').click();
    return html;
  }
  for(let i=0;i<100;i++){
    await new Promise(resolve=>setTimeout(resolve,10));
    const frame=document.querySelector('iframe');
    if (!frame) continue;
    if (!report) return frame.srcdoc;
    const paper=frame.contentDocument;
    if (paper?.querySelector('article')) return paper.documentElement.outerHTML;
  }
  throw Error('preview not ready');
};
