// Live check (network + local Chrome): runs the real scanPage/fillPage in an isolated world on the public Acklen Avenue Greenhouse form. Never submits.
// Usage: npm run test:live   Env: CHROME_PATH, FORM_URL, HOST_RESOLVER_RULES (e.g. when system DNS fails).
const puppeteer=require('puppeteer-core');const fs=require('fs');const path=require('path');
const src=fs.readFileSync((process.argv[2]||require('path').join(require('./ext'),'panel.js')),'utf8');
const start=src.indexOf('async function scanPage(');const end=src.indexOf('async function fillPage(');const fillEnd=src.indexOf('\n',src.indexOf('return results;}',end));
const scanSrc=require('./lib/page').fn('scanPage'),fillSrc=require('./lib/page').fn('fillPage');
(async()=>{const rules=process.env.HOST_RESOLVER_RULES;const b=await puppeteer.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,userDataDir:fs.mkdtempSync(path.join(require('os').tmpdir(),'applypilot-live-')),args:['--no-first-run',...(rules?['--host-resolver-rules='+rules]:[])]});
 const p=await b.newPage();await p.setViewport({width:1300,height:1000});
 await p.goto(process.env.FORM_URL||'https://job-boards.greenhouse.io/embed/job_app?for=acklenavenue&token=4648965006',{waitUntil:'networkidle2',timeout:60000});
 const c=await p.createCDPSession();const {frameTree}=await c.send('Page.getFrameTree');
 const {executionContextId}=await c.send('Page.createIsolatedWorld',{frameId:frameTree.frame.id,worldName:'applypilot-test'});
 const ev=async expr=>{const r=await c.send('Runtime.evaluate',{expression:expr,contextId:executionContextId,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(JSON.stringify(r.exceptionDetails).slice(0,800));return r.result.value;};
 await ev('window.__scan=('+scanSrc+');window.__fill=('+fillSrc+');1');
 const t0=Date.now();const r=await ev('__scan()');const scanMs=Date.now()-t0;
 const combos=r.fields.filter(f=>f.type==='combobox');
 for(const f of combos)console.log('SCAN',f.question.slice(0,48).padEnd(49),f.options.length,JSON.stringify(f.options.slice(0,5).map(o=>o.label)));
 console.log('scan ms',scanMs,'open menus after scan:',await ev(`document.querySelectorAll('[class*=select__menu]').length`));
 const want={'Country':'Philippines','What is the Seniority':'Sr.','Place of Residence':'Porac, Pampanga, Philippines'};
 const items=combos.filter(f=>!/Criminal/.test(f.question)).map(f=>{const k=Object.keys(want).find(k=>f.question.startsWith(k));return {id:f.id,value:k?want[k]:f.options[0]?.label||'',type:'combobox',i:0,question:f.question,options:f.options,manual:false,recoverable:true};});
 const res=await ev('__fill('+JSON.stringify(items)+',location.href)');
 const shown=await ev(`[...document.querySelectorAll('input[role=combobox]')].map(e=>{let box=e;for(let d=0;d<5&&box.parentElement;d++){if(box.parentElement.querySelectorAll('[role=combobox],select').length>1)break;box=box.parentElement;}return (e.labels?.[0]?.textContent||e.id).slice(0,30)+' => '+(box.querySelector('[class*=single-value]')?.textContent||'(empty)')})`);
 items.forEach((a,j)=>console.log('FILL',a.question.slice(0,40).padEnd(41),JSON.stringify(a.value).padEnd(32),res[j]));
 console.log(shown.join('\n'));
 let bad=0;const ok=(c,n)=>{console.log(c?'PASS':'FAIL',n);if(!c)bad++;};
 ok(JSON.stringify(combos.find(f=>/Seniority/.test(f.question))?.options.map(o=>o.label))==='["Sr.","Mid.","Jr.","Intern."]','scan reads Seniority options');
 ok(combos.filter(f=>f.options.length).length>=5,'scan reads options for most dropdowns');
 ok(res.every(x=>x==='Filled'),'every non-sensitive dropdown filled and verified');
 await b.close();process.exitCode=bad?1:0;})().catch(e=>{console.error('ERR',e.message);process.exit(2)});
