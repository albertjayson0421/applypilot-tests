const {JSDOM}=require('jsdom');const fs=require('fs');const src=fs.readFileSync((process.argv[2]||require('path').join(require('./ext'),'panel.js')),'utf8');
const grab=n=>{const i=src.indexOf('function '+n+'(');let d=0,j=src.indexOf('{',i);for(;j<src.length;j++){if(src[j]==='{')d++;else if(src[j]==='}'&&--d===0)break;}return src.slice(src.lastIndexOf('\n',i)+1,j+1);};
let bad=0;const ok=(c,n)=>{console.log(c?'PASS':'FAIL',n);if(!c)bad++;};
// 1. frameProbe in jsdom (top page with Greenhouse iframe + small ad iframe)
const dom=new JSDOM(`<main><h1>Careers</h1><input type=search name=q><iframe id="grnhse_iframe" src="https://job-boards.greenhouse.io/embed/job_app?for=acklenavenue&token=4648965006"></iframe><iframe src="https://ads.example.net/x" ></iframe><iframe src="https://job-boards.greenhouse.io/hidden" style="display:none"></iframe></main>`,{url:'https://acklenavenue.com/careers/?gh_jid=4648965006',runScripts:'outside-only',pretendToBeVisual:true});
const w=dom.window;w.HTMLIFrameElement.prototype.getBoundingClientRect=function(){return this.id==='grnhse_iframe'?{width:800,height:2000}:{width:300,height:250}};
const probe=w.eval('('+grab('frameProbe').replace(/^function frameProbe/,'function')+')')();
console.log(probe);
ok(probe.frames.length===1&&/greenhouse/.test(probe.frames[0]),'probe lists the Greenhouse frame only (ad + hidden skipped)');
// 2. scanForm selection logic with mocked chrome
const code=['frameProbe','run','scanForm','showFrameActions'].map(grab).join('\n');
function makeEnv(probes,granted,scans){const calls=[];const els={framegrant:{hidden:true},openframe:{hidden:true}};const chrome={scripting:{executeScript:async({target,func,args})=>{calls.push({target,name:func.name});if(target.allFrames)return probes;if(func.name==='frameProbe')return [];const id=target.frameIds?.[0]??0;return [{frameId:id,result:func.name==='pageAgent'&&args?.[0]==='scan'?scans[id]:func(...(args||[]))}];}},permissions:{contains:async({origins})=>origins.every(o=>granted.includes(o))}};
 const $=id=>els[id];const scanPage={agent:'scan'},fillPage={agent:'fill'},lookUp={agent:'look'};let looking=null;async function pageAgent(){};function shadowDom(){};let blockedFrames,unreachedFrames;
 eval(code);return {scanForm,run,calls,els,get blocked(){return blockedFrames},get unreached(){return unreachedFrames}};}
const top={url:'https://acklenavenue.com/careers/?gh_jid=4648965006',id:7};
(async()=>{
 // before permission: only top frame reachable
 let e=makeEnv([{frameId:0,result:{url:top.url,controls:1,visible:true,frames:[probe.frames[0]]}}],['https://acklenavenue.com/*'],{0:{url:top.url,fields:[{q:'search'}]}});
 let r=await e.scanForm(top);ok(r.frameId===0&&r.result.fields.length===1,'without access: falls back to top page');
 ok(e.blocked.length===1&&e.unreached.length===1,'without access: grant + open-in-tab offered');
 // after permission: frame 12 reachable with the real form
 const gh='https://job-boards.greenhouse.io/embed/job_app?for=acklenavenue&token=4648965006';
 e=makeEnv([{frameId:0,result:{url:top.url,controls:1,visible:true,frames:[gh]}},{frameId:12,result:{url:gh,controls:20,visible:true,frames:[]}},{frameId:13,result:{url:'https://www.google.com/recaptcha/api2/anchor',controls:1,visible:false,frames:[]}}],['https://acklenavenue.com/*','https://job-boards.greenhouse.io/*'],{0:{url:top.url,fields:[{q:'search'}]},12:{url:gh,fields:Array(14).fill({q:'x'})}});
 r=await e.scanForm(top);ok(r.frameId===12&&r.result.fields.length===14,'with access: picks embedded form frame (14 fields)');
 ok(!e.calls.some(c=>c.target.frameIds?.[0]===13),'invisible recaptcha frame not scanned');
 ok(e.blocked.length===0&&e.unreached.length===0,'with access: no grant/open buttons');
 // fill routes to that frame
 e.calls.length=0;await e.run(top,function fillPage(items,url){return url},[[],gh],12);
 ok(e.calls[0].target.frameIds?.[0]===12,'fill injected into embedded frame');
 // top-frame form unchanged
 e=makeEnv([{frameId:0,result:{url:top.url,controls:9,visible:true,frames:[]}}],['https://acklenavenue.com/*'],{0:{url:top.url,fields:Array(9).fill({})}});
 r=await e.scanForm(top);ok(r.frameId===0&&r.result.fields.length===9&&!e.calls.some(c=>c.target.frameIds),'normal page: top frame, no frameIds');
 // removed frame error message
 process.exit(bad?1:0);})().catch(x=>{console.error('ERR',x);process.exit(2)});
