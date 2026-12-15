// Long dropdowns (nationality, country: 200-600 options) keep their option list, so the card is a dropdown, not a text box (v0.4.60).
const src=require('fs').readFileSync(require('path').join(require('./ext'),'panel.js'),'utf8');
const grab=n=>{const i=src.indexOf('function '+n+'(');let d=0,j=src.indexOf('{',i);for(;j<src.length;j++){if(src[j]==='{')d++;else if(src[j]==='}'&&--d===0)break;}return src.slice(i,j+1);};
let bad=0;const ok=(c,n)=>{console.log(c?'PASS':'FAIL',n);if(!c)bad++;};
const formatDate=()=>'';eval(grab('normalizeAnswer'));
const big=['Filipino','Finnish','French','Fijian',...Array.from({length:230},(_,i)=>'Nation '+i)].map(l=>({value:l,label:l}));
const f={type:'combobox',options:big,question:'Nationality'};
ok(normalizeAnswer({value:'filipino'},f).value==='Filipino','exact answer maps onto a long list');
ok(normalizeAnswer({value:'Filipino (Philippines)'},f).value==='Filipino','a unique near answer maps onto a long list');
ok(normalizeAnswer({value:'F'},f).value===''&&/choose an available option/.test(normalizeAnswer({value:'F'},f).note),'an ambiguous answer is not guessed');
ok(normalizeAnswer({value:'Fin'},{...f,options:big.slice(0,4)}).value==='','short lists still need an exact option');
const flat=src.replace(/\s+/g,'');ok(flat.split('if(opts.length>600)opts=[];').length===2&&!flat.includes('if(opts.length>200)opts=[];'),'the scanner keeps lists up to 600 options');
ok(flat.includes('options:f.options.length>200?[]:f.options'),'lists over 200 options are not sent to the AI');
ok(/chips\.includes\(picked\)/.test(src)&&src.split("[class*=multi-value],[class*=multiValue],[class*=MultiValue]").length>=4,'multi-select chips count as the selected value in scan and fill');
process.exit(bad?1:0);
