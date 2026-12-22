
const fs=require('fs');let f='twistrivo-complete.cjs',s=fs.readFileSync(f,'utf8');
s=s.replace('function website(n,t){','function oldWebsite(n,t){');
const insert=String.raw`
function website(n,t){
 if(n===1)return oldWebsite(n,t);
 const [title,desc,cta]=webCopy[n-1];
 let details={
 2:rows('01 · انشر الطلب=حدد نقطة الاستلام والوجهة والموعد=box;02 · قارن العروض=راجع السعر ووقت الوصول والتقييم=money;03 · تابع التسليم=تابع الطلب وأكد الاستلام=pin'),
 3:rows('إدارة الفروع=حدد فرع الاستلام لكل طلب=pin;عروض متعددة=اختر المندوب المناسب=money;تقارير التوصيل=راجع الطلبات والفواتير=list'),
 4:rows('توفر مرن=حدد وقت العمل المناسب=clock;في طريقي=اكتشف الطلبات المتوافقة مع مسارك=pin;مستحقات واضحة=تابع أرباح الطلبات والتسويات=money'),
 5:fields('أجر المندوب=يحدده المندوب=money;رسوم المنصة=تظهر قبل قبول العرض=money;الإجمالي=الأجر + الرسوم والضرائب الواجبة=card'),
 6:map(true,true)+rows('بنها=المدينة والقرى المفعلة=pin;القرى المحيطة=حسب حدود التغطية المتاحة=pin'),
 7:rows('كيف أختار مندوبًا؟=قارن العروض ثم أكد اختيارك=box;ماذا لو لم يصل عرض؟=راجع نطاق البحث أو الميزانية=clock;كيف أدفع؟=دفع إلكتروني أو فاتورة حساب معتمد=money'),
 8:fields('الاسم=اسمك الكامل=user;البريد الإلكتروني=البريد للتواصل=card;الرسالة=اكتب استفسارك=list'),
 9:fields('رقم الهاتف=010 1234 5678=phone'),
 10:rows('حساب تاجر=انشر طلبات التوصيل=box;حساب مندوب=قدم عروضًا على الطلبات=user'),
 11:rows('بيانات الحساب=تستخدم لتشغيل الخدمة والتحقق من الحساب=shield;بيانات الموقع=تشارك خلال مراحل التشغيل المصرح بها=pin;طلبات الخصوصية=تواصل مع الدعم لطلب المراجعة=phone'),
 12:rows('الطلبات والعروض=يثبت السعر عند قبول العرض=box;الإلغاء والمرتجعات=تظهر الشروط قبل التأكيد=list;المدفوعات=تخضع للتسوية وسياسة الاسترداد=money')
 }[n]||'';
 return '<div class="web-layout"><div class="web-nav">'+brand+'<span>الرئيسية　 كيف تعمل الخدمة　 للتجار　 للمناديب</span></div><div class="web-hero"><div><div class="eyebrow">TwistRivo · بنها والقليوبية</div><h1>'+title+'</h1><p>'+desc+'</p>'+btn(cta)+'</div><div class="web-detail">'+details+'</div></div></div>';
}
`;
s=s.replace('let screens=[];',insert+'\nlet screens=[];');
const more=String.raw`
<script>
(function(){
const modal=document.createElement('dialog');modal.className='edit-dialog';modal.innerHTML='<form method="dialog"><h3></h3><input aria-label="القيمة"><div><button value="save">حفظ</button><button value="cancel">إلغاء</button></div></form>';document.body.appendChild(modal);
const style=document.createElement('style');style.textContent='.edit-dialog{border:1px solid #dce4ed;border-radius:18px;padding:22px;color:#03244d;max-width:90vw;direction:rtl}.edit-dialog::backdrop{background:#03244d66}.edit-dialog input{display:block;width:100%;padding:12px;border:1px solid #cbd5e1;border-radius:9px;font:inherit;margin:12px 0}.edit-dialog button{border:0;border-radius:8px;padding:8px 16px;margin:4px;cursor:pointer}.edit-dialog button:first-child{background:#f8620a;color:#03244d}.web-detail{background:#f1f4f9;padding:14px;border-radius:16px}.formrow{cursor:pointer}';document.head.appendChild(style);
let target=null;
document.addEventListener('click',e=>{let el=e.target.closest('.formrow');if(!el)return;let val=el.querySelector('span');if(!val)return;target=val;modal.querySelector('h3').textContent=el.querySelector('label').textContent;modal.querySelector('input').value=val.textContent;modal.showModal();});
modal.addEventListener('close',()=>{if(modal.returnValue==='save'&&target)target.textContent=modal.querySelector('input').value;target=null;modal.returnValue='';});
document.querySelectorAll('.primary,.cta,.back,.nav div,.formrow').forEach(el=>{el.tabIndex=0;el.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();el.click();}})});
})();
</script>
`;
// Insert the interactive field editor before closing the generated HTML body.
s=s.replace("+'</script></html>';","+'</script>'+"+JSON.stringify(more)+"+'</html>';");fs.writeFileSync(f,s);

