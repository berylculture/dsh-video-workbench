// Official batch runner: programs dir -> one still per program -> contact sheet.
// Usage: node render_storyboard.cjs <programsDir> <outDir>
const { chromium } = require('playwright'); const fs=require('fs'), path=require('path');
const { serveStatic } = require('../stage3d/lib/static_server.cjs');
(async()=>{ const pdir=path.resolve(process.argv[2]); const odir=path.resolve(process.argv[3]||pdir); fs.mkdirSync(odir,{recursive:true});
 const files=fs.readdirSync(pdir).filter(n=>/^program_\d+\.json$/.test(n)).sort(); const srv=await serveStatic(__dirname); const b=await chromium.launch({args:['--enable-webgl','--ignore-gpu-blocklist']});
 let allerr=0; for(const f of files){ const pr=JSON.parse(fs.readFileSync(path.join(pdir,f),'utf8')); const page=await b.newPage({viewport:{width:1080,height:1920},deviceScaleFactor:1}); let errs=[]; page.on('pageerror',e=>errs.push(String(e))); await page.goto(srv.url,{waitUntil:'load'}); await page.evaluate(({q,t})=>window.renderShot(q,t),{q:pr,t:Number(pr.previewTime||1)}); await page.screenshot({path:path.join(odir,f.replace('program_','shot_').replace('.json','.png'))}); if(errs.length) allerr++; console.log(f,errs.length?('ERR '+errs[0]):'ok'); await page.close(); }
 await b.close(); await srv.close(); if(allerr) process.exitCode=2;
})();
