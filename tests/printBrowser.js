const assert = require('node:assert/strict');
const path = require('node:path');

// Optional browser pass. All inputs come from the isolated suite or the editor's sample.
module.exports = async function checkPrintBrowser(previews, templates) {
  assert.equal(process.env.PPIT_TEST_ISOLATED,'1');
  const { chromium } = require('playwright-core');
  const { PDFDocument } = require('pdf-lib');
  const { schema } = require('../ppit-sale/server/printLayout');
  const root = path.resolve(__dirname,'..');
  const bundle = await require('../client/node_modules/esbuild').build({
    stdin:{ contents: require('node:fs').readFileSync(path.join(__dirname,'printPreview.jsx'),'utf8'),
      loader:'jsx',resolveDir:__dirname },
    nodePaths:[path.join(root,'client/node_modules')], bundle:true,write:false,
    define:{__SALE_PRINT_LAYOUT__:JSON.stringify(schema),'import.meta.env':'{}','process.env.NODE_ENV':'"production"'}
  });
  const browser=await chromium.launch({executablePath:process.env.PPIT_PRINT_BROWSER,headless:true});
  try {
    const page=await browser.newPage();
    const paper=await browser.newPage({javaScriptEnabled:false});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',route=>route.abort());
    await paper.route('**/*',route=>route.abort());
    await page.setContent('<div id="root"></div>');
    await page.addScriptTag({content:bundle.outputFiles[0].text});
    const types=new Set();
    const cases=[...previews];
    for (const type of [...schema.saleTypes,...schema.purchaseTypes].filter(t=>t!=='CUSTOM')) {
      cases.push({type,template:templates.find(t=>t.doc_type===type && t.is_default)});
    }
    const trial=previews.find(p=>p.type==='TB');
    cases.push({...trial,stress:true,landscape:false,template:{...trial.template,paper_size:'A5',
      layout:{report:{titleSide:'left',density:'compact',fieldsAt:'top'}}},
      report:{...trial.report,rows:Array.from({length:65},(_,i)=>['T'+i,'ทดสอบ',0,0,1,1,0,0])}});
    for (const item of cases) {
      const {type}=item;
      try {
        const html=await page.evaluate(input=>window.preview(input),item);
        assert.equal(errors.length,0,errors.join('\n'));
        await paper.setContent(html);
        const text=await paper.locator('body').innerText();
        assert.ok(text.trim().length>10,type);
        assert.doesNotMatch(text,/\b(?:NaN|undefined)\b/);
        const pdf=await PDFDocument.load(await paper.pdf({preferCSSPageSize:true,printBackground:true}));
        assert.ok(pdf.getPageCount()>0);
        if (item.stress) {
          assert.match(text,/T64/);
          assert.match(text,/ยกมา/);
          assert.ok(pdf.getPageCount()>1);
          assert.equal(pdf.getPageCount(),await paper.locator('article').count(),'A5 page count');
          assert.ok(Math.abs(pdf.getPage(0).getWidth()-420)<3);
        }
        types.add(type);
      } catch (e) { throw Error(type+' '+errors.join(' ')+' '+e.message); }
    }
    assert.equal(types.size,118);
    console.log('PDF verified',types.size,'types, including both JV paths and A5 pagination');
  } finally { await browser.close(); }
};
