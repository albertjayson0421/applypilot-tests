const fs=require('fs');const src=fs.readFileSync((process.argv[2]||require('path').join(require('./ext'),'panel.js')),'utf8');
const grab=n=>{const i=src.indexOf('function '+n+'(');let d=0,j=src.indexOf('{',i);for(;j<src.length;j++){if(src[j]==='{')d++;else if(src[j]==='}'&&--d===0)break;}return src.slice(i,j+1);};
const ts=src.slice(src.search(/const screeningTopics\s*=/),src.indexOf('function profileLines('));
eval(ts+grab('profileLines')+grab('matchOption')+grab('screeningValue'));
let bad=0;const ok=(c,n)=>{console.log(c?'PASS':'FAIL',n);if(!c)bad++;};
const info=`Full name: Albert
Country: Philippines
Current location: Porac, Pampanga, Philippines
Seniority: Sr.
Employment type: Full-time
Source: LinkedIn
English level: Advanced (C1)
Hourly rate: $25 USD/hour
Remote: Yes
What technologies do you NOT want to work with?: None in particular`;
const o=(...l)=>l.map((x,i)=>({value:x,label:x}));
const F=(question,type,options=[],extra={})=>({question,type,options,manual:false,existing:false,...extra});
const v=f=>screeningValue(f,info);
ok(v(F('What is the Seniority of your last or current position?*','combobox',o('Sr.','Mid.','Jr.','Intern.')))?.value==='Sr.','seniority -> Sr.');
ok(v(F('Are you looking for Full-time or Part-time role?*','combobox',o('Full-time','Part-time','Both')))?.value==='Full-time','employment type -> Full-time');
ok(v(F('Source: (Where did you find this Job Posting)*','combobox',o('LinkedIn','Acklen Avenue Wbsite')))?.value==='LinkedIn','source -> LinkedIn');
ok(v(F('Country*','combobox'))?.value==='Philippines','country free-text combobox -> Philippines');
ok(v(F('Place of Residence*','combobox',o('Peru','Philippines','Poland')))?.value==='Philippines','place of residence -> Philippines option');
ok(v(F('What are your hourly salary expectations in USD?*','text'))?.value==='$25 USD/hour','hourly text');
ok(v(F('Do you have an advanced English level to participate in global meetings?*','combobox',o('Yes','No')))===null,'english Yes/No not guessed (left to AI)');
ok(v(F('Describe your experience working remotely','textarea'))===null,'remote topic never fills free text');
ok(v(F('Are you open to remote work?','radio',[{value:'0',label:'Yes'},{value:'1',label:'No'}]))?.value==='0','remote radio -> Yes index');
ok(v(F('If selected, do you agree to an Employment and Criminal Records Verification?*','combobox',o('Yes','No'),{manual:true}))===null,'sensitive/manual never answered');
ok(v(F('What technologies do you NOT want to work with?*','text'))?.value==='None in particular','exact question line');
ok(v(F('Years of experience with React','text'))===null,'tech-specific years not matched');
ok(v(F('Seniority','select-one',o('Senior','Mid')))===null,'"Sr." does not guess "Senior" (no unique safe match)');
ok(v(F('Hourly rate','number'))===null,'non-numeric value skipped for number input');
const two=screeningValue(F('Country*','combobox'),'Country: Philippines\nCountry: Peru');ok(two===null,'conflicting saved values ignored');
process.exit(bad?1:0);
