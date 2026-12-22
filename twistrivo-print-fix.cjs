
const fs=require('fs');let f='twistrivo-complete.cjs',s=fs.readFileSync(f,'utf8');
s=s.replace('@media(max-width:700px){.workspace','@media print{.sheetlabel{display:none!important}.sheet{height:843px!important;width:390px!important;overflow:hidden!important}.sheet.wide{width:270mm!important;height:183mm!important;min-height:0!important;overflow:hidden!important}.admin-layout,.guidepage{min-height:0!important}.admin-side{min-height:145mm}.desktop-sheet{margin:0!important}}\n@media(max-width:700px){.workspace');
s=s.replace("if(refScreens[id])return refScreens[id];","if(n===1&&['M','C'].includes(g))return '<div class=\"splash\">'+brand+'<h2>توصيل أسهل مع تويست ريفو</h2><p>بنها والقرى المحيطة</p></div>';\n if(refScreens[id])return refScreens[id];");
fs.writeFileSync(f,s);

