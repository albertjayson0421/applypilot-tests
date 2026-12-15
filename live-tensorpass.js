// Live check: TensorPass custom upload zone + honeypot. Attaches a tiny local PDF; never submits.
const puppeteer=require('puppeteer-core');const fs=require('fs'),path=require('path'),os=require('os');
const src=fs.readFileSync(path.join(require('./ext'),'panel.js'),'utf8');const s=src.indexOf('async function scanPage(');const e=src.indexOf('async function fillPage(');const fe=src.indexOf('\n',src.indexOf('return results;}',e));
const pdf=Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n');
const att={name:'Albert_Arguelles_Resume.pdf',type:'application/pdf',size:pdf.length,base64:pdf.toString('base64'),lastModified:Date.now()};
(async()=>{const b=await puppeteer.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,userDataDir:fs.mkdtempSync(path.join(os.tmpdir(),'ap-')),args:['--no-first-run']});
 const p=await b.newPage();await p.setViewport({width:1300,height:1000});await p.goto('https://tensorpass.app/careers/ai-engineer/apply',{waitUntil:'networkidle2',timeout:60000});
 const c=await p.createCDPSession();const {frameTree}=await c.send('Page.getFrameTree');const {executionContextId}=await c.send('Page.createIsolatedWorld',{frameId:frameTree.frame.id,worldName:'t'});
 const ev=async x=>{const r=await c.send('Runtime.evaluate',{expression:x,contextId:executionContextId,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails).slice(0,600));return r.result.value;};
 await ev('window.__scan=('+require('./lib/page').fn('scanPage')+');window.__fill=('+require('./lib/page').fn('fillPage')+');1');
 const r=await ev('__scan()');const f=r.fields.find(x=>x.type==='file');
 const res=await ev('__fill('+JSON.stringify([{id:f.id,value:att.name,type:'file',i:0,question:f.question,options:[],manual:true,attachment:att,recoverable:true}])+',location.href)');
 console.log('fill result:',res);let bad=0;const ok=(c,n)=>{console.log(c?'PASS':'FAIL',n);if(!c)bad++;};ok(f&&f.question==='Resume','Resume upload detected');ok(!r.fields.some(x=>/leave this empty/i.test(x.question)),'honeypot not scanned');ok(res[0]==='Filled','resume attached and verified');
 console.log('page shows:',await p.evaluate(()=>document.querySelector('[class*=zone]')?.closest('[class*=field]')?.innerText.replace(/\s+/g,' ')));
 console.log('trap value:',JSON.stringify(await p.evaluate(()=>document.getElementById('application-website').value)));
 ok(await p.evaluate(()=>document.getElementById('application-website').value)==='','honeypot still empty');
 await b.close();process.exitCode=bad?1:0;})().catch(e=>{console.error('ERR',e.message);process.exit(2)});
