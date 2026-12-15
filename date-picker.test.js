const {JSDOM}=require('jsdom');const fs=require('fs');
const src=fs.readFileSync((process.argv[2]||require('path').join(require('./ext'),'panel.js')),'utf8');
const grab=n=>{const i=src.indexOf('function '+n+'(');let d=0,j=src.indexOf('{',i);for(;j<src.length;j++){if(src[j]==='{')d++;else if(src[j]==='}'&&--d===0)break;}return src.slice(i,j+1);};
eval(grab('formatDate')+grab('dobQuestion')+grab('verifiedValue'));
let bad=0;const ok=(c,n)=>{console.log(c?'PASS':'FAIL',n);if(!c)bad++;};
ok(formatDate('2026-12-08','')==='2026-12-08','ISO default');
ok(formatDate('2026-12-08','MM/DD/YYYY')==='12/08/2026','MM/DD/YYYY');
ok(formatDate('December 8, 2026','dd.mm.yyyy')==='08.12.2026','month name -> dd.mm.yyyy');
ok(formatDate('8 Dec 2026','YYYY-MM-DD')==='2026-12-08','day month year');
ok(formatDate('2026-02-30','')==='','invalid date rejected');
ok(formatDate('08/12/2026','')==='','ambiguous numeric rejected');
const dobF={question:'Date of Birth: *',type:'text',options:[],datePicker:true};
ok(verifiedValue(dobF,'Full name: A\nDate of birth: 2026-12-08')==='2026-12-08','profile DOB line matches label with colon');
ok(verifiedValue({question:'Email: *',type:'email',options:[]},'Email: a@b.c')==='a@b.c','Email: label with colon matches');
ok(dobQuestion(dobF)&&!dobQuestion({question:'Start date',options:[]}),'dobQuestion');
const start=src.indexOf('async function scanPage(');const end=src.indexOf('async function fillPage(');
const fillEnd=src.indexOf('\n',src.indexOf('return results;}',end));
const html=`<form><div class="form-group"><label for="">Date of Birth: <span>*</span></label> <div><input type="text" placeholder="Date of Birth" name="1150686" id="field1150686" class="form-control datetimefield is-invalid" readonly="readonly"></div></div>
<div class="form-group"><label for="">Start: <span>*</span></label><div><input type="text" readonly class="form-control" name="ro1" value="locked"></div></div>
<div class="form-group"><label for="">Candidate ID</label><div><input type="text" readonly class="candidate-field" name="cid"></div></div>
<div class="form-group"><label for="">Joined</label><div><input type="text" readonly class="datepicker" data-date-format="mm/dd/yyyy" name="j"></div></div></form>`;
const dom=new JSDOM(html,{url:'https://careers-page.com/job/apply',pretendToBeVisual:true,runScripts:'outside-only'});const w=dom.window;
Object.defineProperty(w.HTMLElement.prototype,'innerText',{get(){return this.textContent},configurable:true});
w.Element.prototype.getClientRects=function(){return [{width:10,height:10}]};w.Element.prototype.checkVisibility=()=>true;
let changes=0;w.document.getElementById('field1150686').addEventListener('change',()=>changes++);
const scan=w.eval('('+require('./lib/page').fn('scanPage')+')');const fill=w.eval('('+require('./lib/page').fn('fillPage')+')');
(async()=>{const r=await scan();const qs=r.fields.map(f=>f.question);console.log(r.fields.map(f=>[f.question,f.type,!!f.datePicker,f.dateFormat]));
const dob=r.fields.find(f=>/Date of Birth/.test(f.question));
ok(dob&&dob.type==='text'&&dob.datePicker&&!dob.existing&&!dob.manual,'DOB picker detected, fillable');
ok(!qs.some(q=>/^Start/.test(q)),'plain read-only field still skipped');
ok(!qs.some(q=>/Candidate/.test(q)),'"candidate" class not mistaken for date');
ok(r.fields.find(f=>/Joined/.test(f.question))?.dateFormat==='mm/dd/yyyy','data-date-format captured');
const res=await fill([{id:dob.id,value:'2026-12-08',type:'text',i:0,question:dob.question,options:[],manual:false,datePicker:true,recoverable:true}],w.location.href);
const el=w.document.getElementById('field1150686');console.log('fill result:',res);
ok(res[0]==='Filled'&&el.value==='2026-12-08','fillPage filled read-only picker');ok(el.readOnly,'readonly restored');ok(changes>0,'change event fired');
process.exit(bad?1:0);})().catch(e=>{console.error('ERR',e);process.exit(2)});
