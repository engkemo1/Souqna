
const fs=require('fs');let f='twistgo-mobile.cjs';let s=fs.readFileSync(f,'utf8');if(!s.includes('const special=require')){s=s.replace('function visual(g,n,t){','const special=require("./twistgo-mobile-states.cjs");\nfunction visual(g,n,t){\nconst custom=special(g,n,t,{ico,field,action,row,heading,map,status,logo});if(custom!==null)return custom;');s=s.replace('.statuspill{display:inline-block','.statuspill.wait{background:#fff0e6;color:#993900}.statuspill{display:inline-block');fs.writeFileSync(f,s)}

