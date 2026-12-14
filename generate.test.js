const {JSDOM}=require('jsdom');const fs=require('fs');const path=require('path');const dir=process.argv[2]||require('./ext');
let bad=0;const ok=(c,n)=>{console.log(c?'PASS':'FAIL',n);if(!c)bad++;};
const html=fs.readFileSync(path.join(dir,'panel.html'),'utf8').replace(/<script[^>]*><\/script>/g,'');
const dom=new JSDOM(html,{url:'chrome-extension://x/panel.html',runScripts:'dangerously',pretendToBeVisual:true});const w=dom.window;
const store={settings:{endpoint:'https://openrouter.ai/api/v1/chat/completions',model:'paid/model',key:'sk-test',consent:true},profile:{info:'Country: Philippines\nSeniority: Sr.\nEmployment type: Full-time\nSource: LinkedIn',resume:'Senior full stack engineer'},memory:{facts:{},knowledge:[]}};
const tabObj={id:1,url:'https://job-boards.greenhouse.io/embed/job_app?token=1'};
w.chrome={storage:{local:{get:async k=>{const r={};for(const x of [].concat(k||Object.keys(store)))if(x in store)r[x]=store[x];return r;},set:async o=>Object.assign(store,o),remove:async()=>{},setAccessLevel:()=>{}},onChanged:{addListener:()=>{}}},permissions:{contains:async()=>true,request:async()=>true},tabs:{query:async()=>[tabObj],create:async()=>{}},scripting:{executeScript:async()=>[{result:null}]},runtime:{getManifest:()=>({version:'t'})}};
let calls=[];w.fetch=async(url,opt)=>{const body=JSON.parse(opt.body);calls.push({t:Date.now(),fields:JSON.parse(body.messages[1].content).fields.map(f=>f.question)});
 if(calls.length===1)return {ok:false,status:429,statusText:'Too Many Requests',json:async()=>({error:{message:'rate limited'}})};
 const ids=JSON.parse(body.messages[1].content).fields.map(f=>f.id);return {ok:true,status:200,json:async()=>({choices:[{finish_reason:'stop',message:{content:JSON.stringify(ids.map(id=>({id,value:'AI answer '+id})))}}]})};};
w.addEventListener('error',e=>console.log('script error:',e.message));for(const f of ['memory.js','joblinks.js','search.js','panel.js']){const s=w.document.createElement('script');s.textContent=fs.readFileSync(path.join(dir,f),'utf8');w.document.body.append(s);}
(async()=>{await new Promise(r=>setTimeout(r,300));
 w.eval(`modelCooldown.set=function(k,v){return Map.prototype.set.call(this,k,Date.now()+1500)};`); // shorten provider cooldown for the test
 const o=(...l)=>l.map(x=>({value:x,label:x}));
 const fields=[{id:'a',type:'combobox',question:'What is the Seniority of your last or current position?*',options:o('Sr.','Mid.','Jr.','Intern.'),manual:false,existing:false,required:true},
  {id:'b',type:'combobox',question:'Are you looking for Full-time or Part-time role?*',options:o('Full-time','Part-time','Both'),manual:false,existing:false,required:true},
  {id:'c',type:'combobox',question:'Source: (Where did you find this Job Posting)*',options:o('LinkedIn','Acklen Avenue Wbsite'),manual:false,existing:false,required:true},
  {id:'d',type:'combobox',question:'Country*',options:[],manual:false,existing:false,required:true},
  {id:'e',type:'textarea',question:'Please provide your top 5 to 10 technologies*',options:[],manual:false,existing:false,required:true,maxLength:null},
  {id:'f',type:'text',question:'What is your last or current position?*',options:[],manual:false,existing:false,required:true,maxLength:null}];
 w.__f=fields;w.eval(`fields=window.__f;target={id:1,url:${JSON.stringify(tabObj.url)},frameId:0,frameUrl:${JSON.stringify(tabObj.url)}};answers=[];render();`);
 const statuses=[];const st=w.document.getElementById('status');new w.MutationObserver(()=>statuses.push(st.textContent)).observe(st,{childList:true,characterData:true,subtree:true});
 const t0=Date.now();const ctrl=new w.AbortController();await w.eval('generate')(false,ctrl.signal);const ms=Date.now()-t0;
 const ans=w.eval('answers');const val=i=>ans[i]?.value;
 console.log('answers:',ans.map(a=>a.value),'calls:',calls.map(c=>c.fields.length),'ms',ms);
 ok(val(0)==='Sr.'&&val(1)==='Full-time'&&val(2)==='LinkedIn'&&val(3)==='Philippines','4 screening answers filled locally');
 ok(calls.every(c=>c.fields.every(q=>!/Seniority|Full-time|Source|Country/.test(q))),'screening questions never sent to AI');
 ok(calls.length>=2&&/AI answer/.test(val(4)||'')&&/AI answer/.test(val(5)||''),'after 429: auto-retried and AI answers arrived');
 ok(statuses.some(s=>/retrying failed answers in \d+s/.test(s)),'countdown shown');
 ok(calls.length<=3,'bounded retries ('+calls.length+' API calls)');
 // second scenario: always 429 -> only one auto retry, then stops
 calls=[];w.fetch=async(url,opt)=>{calls.push(1);return {ok:false,status:429,statusText:'Too Many Requests',json:async()=>({error:{message:'rate limited'}})};};
 w.eval('answers=[];changes.clear();render();');await w.eval('generate')(false,new w.AbortController().signal);
 const n=calls.length;console.log('always-429 API calls:',n);ok(n<=4,'persistent 429: one auto-retry only, then stops');
 // third: Stop during countdown
 calls=[];w.eval('answers=[];changes.clear();render();');const c3=new w.AbortController();setTimeout(()=>c3.abort(),1200);const t3=Date.now();await w.eval('generate')(false,c3.signal);
 ok(Date.now()-t3<4000&&calls.length<=2,'Stop cancels the countdown');
 process.exit(bad?1:0);})().catch(e=>{console.error('ERR',e);process.exit(2)});
