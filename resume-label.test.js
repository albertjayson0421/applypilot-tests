const {JSDOM}=require('jsdom');const fs=require('fs');
const src=fs.readFileSync((process.argv[2]||require('path').join(require('./ext'),'panel.js')),'utf8');
const start=src.indexOf('async function scanPage(');const end=src.indexOf('async function fillPage(');
const scanSrc=require('./lib/page').fn('scanPage');
const html=`<form>
<div class="form-group"><label for="">Resume: <span>*</span></label> <div class="custom-file"><input type="file" placeholder="Resume" multiple name="1138154" id="field1138154" class="custom-file-input"> <label class="custom-file-label">Choose files</label> <div></div></div></div>
<div class="form-group"><label for="">Cover Letter: <span>*</span></label> <div class="custom-file"><input type="file" placeholder="Cover Letter" name="c1" id="c1" class="custom-file-input"> <label class="custom-file-label" for="c1">Choose files</label></div></div>
<div class="form-group"><label for="">Photo: <span>*</span></label> <div class="custom-file"><input type="file" name="p1" id="p1" class="custom-file-input"> <label class="custom-file-label">1 file selected</label></div></div>
<label for="cv2">Upload your CV</label><input type="file" id="cv2">
<div><label for="t1">Choose files</label><input id="t1" name="t1"></div>
</form>`;
const dom=new JSDOM(html,{url:'https://careers-page.com/job/apply',pretendToBeVisual:true,runScripts:'outside-only'});
const w=dom.window;
Object.defineProperty(w.HTMLElement.prototype,'innerText',{get(){return this.textContent},set(v){this.textContent=v},configurable:true});
w.Element.prototype.getClientRects=function(){return [{width:10,height:10}]};
w.Element.prototype.getBoundingClientRect=function(){return {width:10,height:10,top:0,left:0,right:10,bottom:10}};
w.Element.prototype.checkVisibility=()=>true;
if(!w.crypto.randomUUID)w.crypto.randomUUID=()=>'00000000-0000-0000-0000-000000000000';
const fn=w.eval('('+scanSrc.trim()+')');
fn().then(r=>{const isResume=f=>f.type==='file'&&/\b(resume|résumé|cv|curriculum vitae)\b/i.test(f.question)&&!/cover letter|portfolio|certificate|transcript/i.test(f.question);
for(const f of r.fields)console.log(JSON.stringify(f.question),f.type,'manual='+f.manual,'resume='+isResume(f),f.resumeSelector?'resumeSelector':'');
const q=r.fields.map(f=>f.question);const res=r.fields.filter(isResume);
const checks=[[res.length===2,'two resume fields (custom + CV)'],[q.some(x=>/^Resume/.test(x)),'custom-file resume labelled Resume'],[q.some(x=>/^Cover Letter/.test(x))&&!res.some(f=>/Cover/.test(f.question)),'cover letter not resume'],[q.some(x=>/^Photo/.test(x)),'photo labelled Photo'],[q.includes('Choose files'),'non-file text input keeps its literal label']];
let bad=0;for(const [ok,n] of checks){console.log(ok?'PASS':'FAIL',n);if(!ok)bad++;}process.exit(bad?1:0);}).catch(e=>{console.error('ERR',e);process.exit(2)});
