
const fs=require('fs'),path=require('path'),vm=require('vm'),{chromium}=require('playwright');
const out=path.resolve('output/twistrivo/complete');fs.mkdirSync(out,{recursive:true});
const orig=fs.readFileSync('twistgo-design.cjs','utf8');
const groups=vm.runInNewContext('('+orig.match(/const groups=(\{[\s\S]*?\n\});/)[1]+')');
const ref=fs.readFileSync('twistrivo-reference.cjs','utf8').split('const html=')[0];
const r=new Function('require',ref+';return {screens,css,fonts,brand,I,map,bar,field,btn,nav,offer,avatar};')(require);
const {I,brand,map,bar,field,btn,nav,offer,avatar}=r;
const refScreens=Object.fromEntries(r.screens.map(([id,title,body])=>[id,body]));
const row=(a,b,ic='box',badge='')=>'<div class="rrow"><div class="ric">'+I(ic)+'</div><div class="rt"><b>'+a+'</b><small>'+b+'</small></div>'+(badge?'<span class="pill">'+badge+'</span>':'')+'</div>';
const f=(a,b,ic='pin')=>field(a,b,ic);
const fields=s=>s.split(';').filter(Boolean).map(x=>{let [a,b,c]=x.split('=');return f(a,b,c||'pin')}).join('');
const rows=s=>s.split(';').filter(Boolean).map(x=>{let [a,b,c,d]=x.split('=');return row(a,b,c||'box',d||'')}).join('');
const form=(title,sub,data,action)=>bar(title,sub)+'<div class="pad form">'+fields(data)+'</div><div class="bottom">'+btn(action)+'</div>';
const list=(title,sub,data,action='عرض التفاصيل')=>bar(title,sub)+'<div class="pad">'+rows(data)+'</div><div class="bottom">'+btn(action)+'</div>';
const state=(title,sub,ic,action)=>bar(title)+'<div class="state"><div class="stateicon">'+I(ic)+'</div><h2>'+title+'</h2><p>'+sub+'</p></div><div class="bottom">'+btn(action)+'</div>';
const mapview=(title,sub,data,action)=>bar(title,sub)+'<div class="mapsection">'+map(true,true)+'</div><div class="drawer"><div class="handle"></div>'+rows(data)+btn(action)+'</div>';
const merchantForms={
6:['دخول التاجر','استخدم رقم هاتفك المسجل','رقم الهاتف=010 1234 5678=phone','إرسال رمز التحقق'],
7:['تسجيل حساب تاجر','ابدأ برقم هاتفك','رقم الهاتف=010 1234 5678=phone','إرسال الرمز'],
8:['التحقق من الهاتف','أرسلنا رمزًا إلى 010 1234 5678','رمز التحقق=4　8　2　9=shield','تأكيد الرمز'],
9:['بيانات التاجر','الخطوة 1 من 2','الاسم الكامل=أحمد محمد=user;اسم النشاط=مطعم الشيف كريم=box;الهاتف=010 1234 5678=phone','متابعة'],
10:['تفاصيل النشاط','الخطوة 2 من 2','نوع النشاط=مطعم وكافيه=box;اسم الفرع=فرع وسط بنها=pin;عنوان الفرع=شارع سعد زغلول=pin','حفظ النشاط'],
11:['توثيق النشاط','راجع المستندات المطلوبة','إثبات الهوية=إرفاق صورة واضحة=shield;مستند النشاط=إرفاق المستند=box','إرسال للمراجعة'],
14:['إنشاء طلب جديد','الخطوة 1 من 3','فرع الاستلام=مطعم الشيف كريم · بنها=pin;موقع التسليم=كفر الجزار · القليوبية=pin;اسم المستلم=محمود أحمد عبد الفتاح=user;هاتف المستلم=010 2345 6789=phone;نوع الشحنة=وجبة ساخنة=box;الوزن=أقل من 2 كجم=box','مراجعة الطلب'],
17:['تفاصيل العنوان','نقطة التسليم','الشارع=شارع بورسعيد=pin;المبنى=12=box;الدور والشقة=الدور الثاني=box;علامة مميزة=بجوار المدرسة=pin','حفظ العنوان'],
18:['بيانات المستلم','تظهر للمندوب بعد الإسناد','الاسم=محمود أحمد عبد الفتاح=user;الهاتف=010 2345 6789=phone','حفظ المستلم'],
19:['نوع الشحنة','اختر النوع المناسب','الفئة=وجبة مغلفة=box;القيمة المعلنة=250 ج.م=money;المناولة=يحفظ بشكل مستقيم=box','متابعة'],
20:['الحجم والوزن','بيانات الشحنة','الحجم=متوسط=box;الوزن=2 كجم=box;المركبة المناسبة=موتوسيكل=bike','حفظ الحجم'],
21:['تعليمات التوصيل','ساعد المندوب على تنفيذ الطلب','تعليمات الاستلام=اسأل عن مسؤول الفرع=list;تعليمات التسليم=اتصل عند الوصول=phone','حفظ التعليمات'],
22:['جدولة الطلب','حدد وقت الاستلام','نوع الموعد=فوري=clock;الموعد المجدول=اليوم 5:30 مساءً=clock;جاهزية الطلب=خلال 10 دقائق=clock','تأكيد الموعد'],
23:['الميزانية والموعد','شروط البحث عن مندوب','الميزانية القصوى=45 ج.م=money;آخر موعد للتسليم=6:15 مساءً=clock;نطاق البحث=3 كم=pin','حفظ الشروط'],
24:['طريقة الدفع','رسوم التوصيل فقط','الطريقة=دفع إلكتروني=card;حساب الشركة=فاتورة للحسابات المعتمدة=list','متابعة'],
25:['مراجعة الطلب','الخطوة الأخيرة قبل النشر','الاستلام=مطعم الشيف كريم · بنها=pin;التسليم=كفر الجزار=pin;جاهزية الطلب=الآن=clock;نوع الشحنة=وجبة مغلفة=box;طريقة الدفع=دفع إلكتروني=card','نشر واستقبال العروض'],
31:['تأكيد اختيار العرض','طلب #TG-84920','المندوب=أحمد محمد=user;أجر المندوب=30 ج.م=money;رسوم المنصة=8 ج.م=money;الإجمالي=38 ج.م=money','تأكيد الاختيار'],
39:['تقييم المندوب','بعد اكتمال التوصيل','الالتزام=★ ★ ★ ★ ★=user;سلامة الشحنة=ممتاز=shield;ملاحظات=اكتب تجربتك اختياريًا=list','إرسال التقييم'],
42:['إلغاء الطلب','راجع شروط الإلغاء','السبب=الطلب لم يعد مطلوبًا=list;رسوم الإلغاء=تظهر حسب حالة الطلب=money','تأكيد الإلغاء'],
44:['توسيع نطاق البحث','لن يتغير السعر دون موافقتك','النطاق الحالي=3 كم=pin;النطاق المقترح=5 كم=pin','توسيع البحث'],
45:['تعديل الميزانية','تظهر الميزانية للمندوبين','الميزانية الحالية=35 ج.م=money;الميزانية الجديدة=45 ج.م=money','تحديث الميزانية'],
46:['طلب إرجاع','طلب #TG-84920','سبب الإرجاع=المستلم غير متاح=list;وجهة الإرجاع=فرع بنها=pin;التكلفة=تظهر بعد المراجعة=money','إرسال الطلب'],
47:['الإبلاغ عن مشكلة','نراجع البلاغ مع الأطراف','نوع المشكلة=تأخر التوصيل=list;رقم الطلب=TG-84920=box;التفاصيل=اكتب وصف المشكلة=list','إرسال البلاغ'],
51:['إدارة الفروع','بيانات نشاطك','الفرع الرئيسي=وسط بنها=pin;عنوان الفرع=شارع سعد زغلول=pin','إضافة فرع'],
53:['إعدادات الحساب','تفضيلات التاجر','اسم النشاط=مطعم الشيف كريم=box;اللغة=العربية=user;الإشعارات=مفعلة=bell','حفظ التغييرات']};
const courierForms={
3:['دخول المندوب','حسابك في TwistRivo','رقم الهاتف=010 1234 5678=phone','إرسال الرمز'],
4:['تسجيل مندوب','ابدأ برقم هاتفك','رقم الهاتف=010 1234 5678=phone','إرسال الرمز'],
5:['التحقق من الهاتف','أدخل الرمز المرسل إلى هاتفك','رمز التحقق=4　8　2　9=shield','تأكيد الرمز'],
6:['البيانات الشخصية','إنشاء حساب مندوب','الاسم=أحمد محمد=user;منطقة العمل=بنها والقرى المحيطة=pin','متابعة'],
7:['التحقق من الهوية','المستندات خاصة بفريق المراجعة','إثبات الهوية=رفع صورة المستند=shield;صورة التحقق=التقاط صورة=user','إرسال للمراجعة'],
8:['اختيار المركبة','حدد وسيلة التوصيل','المركبة=موتوسيكل=bike;الحمولة=طرود صغيرة ووجبات=box','متابعة'],
9:['مستندات المركبة','أرفق المستندات المطلوبة','رخصة القيادة=إرفاق صورة=shield;رخصة المركبة=إرفاق صورة=shield','إرسال للمراجعة'],
21:['وقت الوصول','حدد وقت وصولك للاستلام','وقت الوصول=5 دقائق=clock;مدة الرحلة=20 دقيقة=clock','مراجعة العرض'],
22:['تأكيد العرض','طلب #TG-84920','أجرك=30 ج.م=money;الاستلام=مطعم الشيف كريم=pin;التسليم=كفر الجزار=pin','إرسال العرض'],
29:['تأكيد الاستلام','تحقق من الشحنة قبل المغادرة','حالة الشحنة=مغلفة وسليمة=box;رمز الاستلام=ـــ ـــ ـــ ـــ=shield','تأكيد الاستلام'],
30:['رمز الاستلام','اطلب الرمز من التاجر','رمز التحقق=ـــ ـــ ـــ ـــ=shield','تحقق من الرمز'],
35:['تعذر التسليم','سجل السبب لفريق الدعم','سبب التعذر=المستلم لا يرد=phone;محاولات التواصل=محاولة واحدة=list;ملاحظات=أضف تفاصيل=list','إبلاغ الدعم'],
36:['إرجاع الشحنة','تابع تعليمات الإرجاع','وجهة الإرجاع=مطعم الشيف كريم=pin;حالة الشحنة=مع المندوب=box','تأكيد الإرجاع'],
45:['الإعدادات','تفضيلات الحساب','اللغة=العربية=user;الإشعارات=مفعلة=bell;الموقع=أثناء التوفر والتوصيل=pin','حفظ التغييرات'],
47:['الإبلاغ عن حادث','تواصل مع الدعم عند الحاجة','نوع الحادث=مشكلة أثناء التوصيل=shield;التفاصيل=اكتب وصف المشكلة=list','إرسال البلاغ'],
49:['الوجهة التقريبية','وجهتك خاصة ولا تظهر للتاجر','الوجهة=مرصفا · القليوبية=pin','حفظ الوجهة'],
50:['المسافة الإضافية','حدد أقصى انحراف مقبول','الحد الأقصى=2 كم=pin','حفظ الحد'],
51:['الوقت الإضافي','حدد وقت الانحراف المقبول','الحد الأقصى=10 دقائق=clock','حفظ الحد'],
54:['عرض على المسار','طلب متوافق مع طريقك','المسافة الإضافية=2 كم=pin;الوقت الإضافي=10 دقائق=clock;أجرك=25 ج.م=money','إرسال العرض']};
const statesM={12:['قيد المراجعة','سنبلغك بعد مراجعة بيانات النشاط.','clock','متابعة الحالة'],26:['تم نشر الطلب','يمكن للمناديب تقديم عروضهم الآن.','check','متابعة العروض'],32:['تم اختيار المندوب','أحمد محمد في طريقه للاستلام.','check','متابعة التتبع'],34:['وصل المندوب','جهز الطلب للاستلام.','pin','عرض التفاصيل'],35:['تم استلام الشحنة','بدأ المندوب رحلته إلى المستلم.','box','متابعة التوصيل'],37:['تم التسليم','اكتمل توصيل طلبك بنجاح.','check','تقييم المندوب'],43:['لا توجد عروض بعد','وسع نطاق البحث أو راجع ميزانيتك.','clock','تعديل البحث']};
const statesC={10:['قيد المراجعة','بياناتك لدى فريق التحقق.','clock','متابعة الحالة'],11:['تم تفعيل الحساب','يمكنك استقبال طلبات مناسبة.','check','فتح الطلبات'],12:['تعذر التحقق','راجع المستند المطلوب وأعد إرساله.','shield','مراجعة المستندات'],15:['غير متاح للعمل','فعّل التوفر عندما تكون مستعدًا.','clock','تفعيل التوفر'],24:['تم قبول عرضك','توجه إلى نقطة الاستلام.','check','فتح المسار'],25:['لم يتم اختيار العرض','يمكنك تقديم عرض على طلب آخر.','clock','الطلبات القريبة'],26:['انتهت صلاحية العرض','راجع الطلبات المتاحة الآن.','clock','عرض الطلبات'],34:['اكتمل التوصيل','تم تسجيل مستحقات الطلب.','check','عرض الأرباح']};
const moneyForms={1:['اختيار طريقة الدفع','رسوم التوصيل','بطاقة بنكية=دفع إلكتروني=card;محفظة إلكترونية=حسب توفر مقدم الدفع=money;فاتورة شركة=للحسابات المعتمدة=list','متابعة الدفع'],2:['تفصيل التكلفة','طلب #TG-84920','أجر المندوب=35 ج.م=money;رسوم المنصة=10 ج.م=money;الإجمالي قبل الضرائب=45 ج.م=money','تأكيد المبلغ'],3:['الدفع الآمن','صفحة مقدم الدفع','المبلغ=45 ج.م قبل الضرائب=money;طريقة الدفع=صفحة دفع مستضافة=shield','فتح صفحة الدفع'],8:['فاتورة التاجر','INV-1041','الخدمة=توصيل طلب=box;رسوم المنصة=10 ج.م=money','عرض الفاتورة'],13:['طلب استرداد','PAY-1041','سبب الاسترداد=إلغاء قبل الاستلام=list;المبلغ=حسب سياسة الإلغاء=money','إرسال الطلب'],15:['نزاع دفع','DSP-1041','الحالة=قيد المراجعة=clock;الأدلة=إثبات التسليم=shield','إرسال للمراجعة'],16:['التحصيل عند الاستلام','ميزة مستقبلية','حالة التفعيل=غير مفعل=shield;المتطلبات=ضوابط مالية وتسويات مستقلة=list','العودة للخيارات']};
function mobile(g,n,id,t){
 if(n===1&&['M','C'].includes(g))return '<div class="splash">'+brand+'<h2>توصيل أسهل مع تويست ريفو</h2><p>بنها والقرى المحيطة</p></div>';
 if(refScreens[id])return refScreens[id];
 let spec=g==='M'?merchantForms[n]:g==='C'?courierForms[n]:g==='P'?moneyForms[n]:null;
 if(spec)return form(...spec);
 let st=g==='M'?statesM[n]:g==='C'?statesC[n]:null;
 if(st)return state(...st);
 if(g==='M'&&n<=4||g==='C'&&n<=2)return bar(t)+'<div class="introart">'+I(n===3?'money':n===4?'pin':'box')+'</div><div class="state"><h2>'+t+'</h2><p>انشر الطلب، قارن عروض المناديب وتابع التوصيل بسهولة.</p></div><div class="bottom">'+btn('التالي')+'</div>';
 if(g==='M'&&n===5)return bar('اختيار نوع الحساب')+'<div class="pad">'+rows('أنا تاجر=انشر طلبات التوصيل=box;أنا مندوب=قدم عروض الأسعار=user')+'</div><div class="bottom">'+btn('متابعة')+'</div>';
 if(g==='M'&&[15,16,33,36].includes(n))return mapview(t,'طلب #TG-84920','أحمد محمد=مندوب موثق · وصول خلال 4 دقائق=user;حالة الطلب=في الطريق=clock','متابعة الطلب');
 if(g==='M'&&[27,28,30].includes(n))return bar(t,'طلب #TG-84920')+'<div class="pad"><div class="live">● وصل عرضان جديدان</div>'+offer('أحمد محمد',30,5,'4.9')+offer('محمد علي',35,3,'4.7')+'</div>';
 if(g==='M'&&n===38)return form(t,'إيصال TG-84920','أجر المندوب=30 ج.م=money;رسوم المنصة=8 ج.م=money;الإجمالي=38 ج.م=money;الحالة=تم التسليم=check','حفظ الإيصال');
 if(g==='M'&&[40,41].includes(n))return list(t,'آخر طلبات التوصيل','TG-84920=بنها إلى كفر الجزار · 38 ج.م=box=جارٍ;TG-84919=بنها إلى مرصفا · 43 ج.م=check=مكتمل;TG-84918=سندنهور · 40 ج.م=check=مكتمل');
 if(g==='M'&&[48,49,50,52,54].includes(n))return list(t,'بيانات حساب التاجر',({48:'عرض جديد=أحمد محمد قدم عرضًا على TG-84920=bell;تم التسليم=طلب TG-84919=check',49:'فاتورة INV-1041=38 ج.م=money;فاتورة INV-1040=43 ج.م=money',50:'PAY-1041=38 ج.م · مدفوع=money;PAY-1040=43 ج.م · مدفوع=money',52:'أحمد محمد=4.9 · 126 توصيلة=user;محمد علي=4.7 · 89 توصيلة=user',54:'دعم الطلبات=تابع مشكلة في طلب=shield;الدفع والتسويات=راجع حالة فاتورتك=money'})[n]);
 if(g==='C'&&[14,16,17,18,19,52,53].includes(n))return mapview(t,'بنها والقرى المحيطة','طلب #TG-84920=بنها إلى كفر الجزار · 2.8 كم=box;وقت الرحلة=20 دقيقة=clock','عرض التفاصيل');
 if(g==='C'&&n===20)return bar('تقديم عرض سعر','طلب #TG-84920')+'<div class="pad form"><div class="routebox"><div><i></i><b>مطعم الشيف كريم · بنها</b></div><div><i></i><b>كفر الجزار · القليوبية</b></div><small>2.8 كم · خلال 30 دقيقة</small></div><label>حدد أجرك المطلوب</label><div class="stepper"><span>−</span><b>30 ج.م</b><span>+</span></div>'+fields('رسوم المنصة على التاجر=8 ج.م=money;إجمالي التاجر=38 ج.م=money')+'<label>وقت الوصول</label><div class="chips"><span class="chosen">5 دقائق</span><span>10 دقائق</span></div></div><div class="bottom">'+btn('إرسال العرض للتاجر')+'</div>';
 if(g==='C'&&[27,28,31,32].includes(n))return mapview(t,'طلب #TG-84920','نقطة الاستلام=مطعم الشيف كريم · بنها=pin;الوجهة=كفر الجزار=pin','تحديث حالة الطلب');
 if(g==='C'&&n===33)return form('تأكيد التسليم','طلب #TG-84920','المستلم=محمود أحمد عبد الفتاح=user;العنوان=كفر الجزار · شارع بورسعيد=pin;رمز التسليم=4　8　2　_=shield','تأكيد التسليم');
 if(g==='C'&&n===48)return bar('في طريقي','طلبات مناسبة لمسارك')+'<div class="pad form">'+fields('موقعك الحالي=بنها · وسط البلد=pin;الوجهة التقريبية=مرصفا=pin')+'<label>أقصى انحراف إضافي</label><div class="chips"><span class="chosen">2 كم</span><span>4 كم</span><span>6 كم</span></div><label>أقصى وقت إضافي</label><div class="chips"><span class="chosen">10 دقائق</span><span>20 دقيقة</span></div>'+map(true)+'<div class="live">● طلبان محتملان على مسارك</div></div><div class="bottom">'+btn('تفعيل البحث على مساري')+'</div>';
 if(g==='C'&&[23,41,42,43,44,46].includes(n))return list(t,'حساب المندوب',({23:'TG-84920=عرضك 30 ج.م · بانتظار التاجر=clock;TG-84919=تم قبول عرضك=check',41:'TG-84919=بنها إلى مرصفا · 34 ج.م=check;TG-84918=بنها إلى جمجرة · 30 ج.م=check',42:'متوسط التقييم=4.9 من 5 · 126 توصيلًا=user;آخر تقييم=التزام بالموعد · 5 نجوم=user',43:'عرض مقبول=طلب TG-84919=bell;تسوية مكتملة=34 ج.م=money',44:'أحمد محمد=مندوب موثق=user;مركبتك=موتوسيكل=bike',46:'الدعم=مشكلة في طلب أو تسوية=shield;بلاغ جديد=تواصل مع فريق التشغيل=list'})[n]);
 if(g==='C'&&[37,38,39,40].includes(n)||g==='P'&&[9,10,11].includes(n))return bar(t,'مستحقات التوصيل')+'<div class="pad"><div class="balance"><small>أرباح الفترة</small><h2>340 ج.م</h2><small>10 توصيلات مكتملة</small></div>'+rows('TG-84919=34 ج.م · تمت التسوية=money;TG-84918=30 ج.م · قيد التسوية=clock')+'</div>'+nav;
 if(g==='R')return n===6?state('تم التسليم','شكرًا لاستخدام TwistRivo.','check','عرض الإيصال'):mapview(t,'مرجع الطلب #TG-84920','أحمد محمد=مندوب التوصيل · 4.9=user;الوقت المتوقع=20 دقيقة=clock','طلب المساعدة');
 if(g==='P')return state(t,n===6?'لم يكتمل الدفع. تحقق من حالة العملية قبل إعادة المحاولة.':'حالة العملية موثقة لدى مقدم الدفع.',n===6?'clock':'check','عرض تفاصيل العملية');
 return state(t,'يمكنك مراجعة التفاصيل ومتابعة الحالة الحالية.','clock','متابعة');
}


const adminSpec={
1:['دخول الإدارة','الوصول للموظفين المخولين','البريد الإلكتروني=ops@twistrivo.example= user;كلمة المرور=••••••••=shield'],
2:['نظرة عامة','مؤشرات التشغيل اليوم','طلبات اليوم=128;مكتمل=104;إيراد المنصة=1,040 ج.م'],
3:['خريطة التشغيل','الطلبات والمندوبون المتاحون','متاحون=32;طلبات جارية=18'],
4:['كل الطلبات','جميع حالات التوصيل','TG-84920=جار التوصيل=pin;TG-84919=مكتمل=check;TG-84918=بانتظار عروض=clock'],
5:['الطلبات الجارية','طلبات تحتاج متابعة','TG-84920=بنها إلى كفر الجزار=pin;TG-84916=بنها إلى مرصفا=pin'],
6:['بانتظار العروض','طلبات مفتوحة للمزايدة','TG-84918=مر 40 ثانية=clock;TG-84915=مر 65 ثانية=clock'],
7:['الطلبات المتأخرة','راجع مواعيد التسليم','TG-84912=تأخر الاستلام 8 دقائق=clock'],
8:['الطلبات الملغاة','أسباب الإلغاء','TG-84911=إلغاء التاجر قبل الاستلام=list'],
9:['المرتجعات','طلبات الإرجاع المفتوحة','TG-84910=بانتظار استلام التاجر=box'],
10:['تفاصيل الطلب','TG-84920','التاجر=مطعم الشيف كريم=box;المندوب=أحمد محمد=user;الإجمالي=38 ج.م=money'],
11:['التجار','الحسابات التجارية','مطعم الشيف كريم=نشط · بنها=box;مكتبة النور=قيد المراجعة=clock'],
12:['تفاصيل التاجر','مطعم الشيف كريم','الفرع=وسط بنها=pin;الحساب=معتمد=shield;الفواتير=12 فاتورة=money'],
13:['المناديب','الشبكة المحلية','أحمد محمد=موثق · متاح=user;محمد علي=موثق · مشغول=user'],
14:['تفاصيل المندوب','أحمد محمد','التقييم=4.9 من 5=user;المركبة=موتوسيكل=bike;التوصيلات=126 طلبًا=box'],
15:['قائمة التحقق','طلبات تفعيل المناديب','حسن محمود=مستندات بانتظار المراجعة=shield'],
16:['مراجعة المستندات','حسن محمود','إثبات الهوية=مرفق للمراجعة=shield;رخصة المركبة=مرفق للمراجعة=shield;قرار المراجعة=اعتماد أو رفض=list'],
17:['مناطق التغطية','حدود التشغيل','بنها=مفعلة=pin;كفر الجزار=مفعلة=pin;مرصفا=مفعلة=pin'],
18:['رسوم الخدمة','إعدادات تجريبية','الرسوم داخل المدينة=8 ج.م=money;الرسوم خارج المدينة=10 ج.م=money'],
19:['إعدادات التسعير','تغييرات خاضعة للمراجعة','نطاق البحث=3 كم=pin;مدة العرض=60 ثانية=clock'],
20:['اللوحة المالية','إيراد المنصة مستقل عن أجر المندوب','إجمالي التوصيل=4,940 ج.م=money;إيراد المنصة=1,040 ج.م=money;التسويات=قيد المراجعة=clock'],
21:['المدفوعات','سجل عمليات الدفع','PAY-1041=ناجح · 38 ج.م=money;PAY-1040=قيد التحقق · 43 ج.م=clock'],
22:['تسويات المناديب','مستحقات مكتملة','SET-1041=أحمد محمد · 30 ج.م=money;SET-1040=محمد علي · 35 ج.م=money'],
23:['النزاعات','حالات تحتاج قرارًا','DSP-1041=تأخر التسليم · قيد المراجعة=shield'],
24:['تذاكر الدعم','قائمة المتابعة','SUP-1041=مشكلة في العنوان · مفتوحة=phone'],
25:['مراجعة التقييمات','بلاغات التقييم','RAT-1041=اعتراض على تقييم · قيد المراجعة=user'],
26:['الإشعارات','رسائل التشغيل','تنبيه تأخير=طلب TG-84912=bell;مراجعة جديدة=مستندات مندوب=shield'],
27:['التقارير','الفترة والتصدير','تقرير الطلبات=آخر 7 أيام=list;تقرير التسويات=هذا الشهر=money'],
28:['التحليلات','مؤشرات الأداء','وقت أول عرض=48 ثانية=clock;التسليم في الموعد=92% =check'],
29:['صلاحيات الموظفين','إدارة الوصول','مسؤول التشغيل=متابعة الطلبات=list;المحاسب=التسويات والتقارير=money'],
30:['سجل الإجراءات','آخر تغييرات النظام','تعديل رسوم الخدمة=مدير النظام · 12:30=shield;اعتماد مندوب=فريق المراجعة · 11:45=check'],
31:['إعدادات النظام','الإعدادات العامة','اللغة=العربية=user;المنطقة الزمنية=القاهرة=clock;الدعم=فريق التشغيل=phone']
};
const side='<aside class="admin-side">'+brand+['نظرة عامة','الطلبات','التجار','المناديب','المالية','الدعم','الإعدادات'].map((x,i)=>'<div>'+I(['home','box','user','bike','money','phone','shield'][i])+x+'</div>').join('')+'</aside>';
function desktop(n,t){
 let [title,sub,data]=adminSpec[n];
 let items=data.split(';').map(s=>s.split('='));
 let metric=[2,20,28].includes(n)?'<div class="kpis">'+items.map(([a,b])=>'<div><small>'+a+'</small><strong>'+b+'</strong></div>').join('')+'</div><div class="chart"><b>نشاط الأسبوع</b><div class="bars">'+[38,62,49,75,58,90,72].map(v=>'<i style="height:'+v+'%"></i>').join('')+'</div></div>':'';
 return '<div class="admin-layout">'+side+'<div class="admin-body"><div class="admin-top">إدارة التشغيل <span>● متصل</span></div><h2>'+title+'</h2><p class="muted">'+sub+'</p>'+metric+([3,17].includes(n)?map(true,true):'')+'<div class="admin-table"><div class="table-title">البيانات الحالية</div>'+items.map(([a,b,c])=>row(a,b,c||'list')).join('')+'</div><div class="admin-actions">'+btn('عرض التفاصيل')+'</div></div></div>';
}
const webCopy=[
['وصّل طلباتك بعروض مناديب قريبين منك','انشر طلبك، قارن العروض وتابع التوصيل مباشرة.','ابدأ كتاجر'],
['كيف تعمل الخدمة','انشر الطلب، اختر عرض المندوب، ثم تابع حالة التوصيل.','إنشاء حساب'],
['حلول للتجار','أدر طلبات مطعمك أو محلك من مكان واحد.','سجل نشاطك'],
['فرص للمناديب','اختر الطلبات المناسبة لموقعك وقدم سعرك بنفسك.','سجل كمندوب'],
['أسعار واضحة','أجر المندوب ورسوم المنصة يظهران قبل قبول العرض.','ابدأ كتاجر'],
['مناطق التغطية','بنها وكفر الجزار وجمجرة ومرصفا وسندنهور.','تحقق من التغطية'],
['الأسئلة الشائعة','كيف يتم اختيار المندوب؟ التاجر يقارن العروض ويختار المناسب.','تواصل معنا'],
['اتصل بنا','أرسل استفسارك لفريق التشغيل.','إرسال الرسالة'],
['تسجيل الدخول','أدخل رقم هاتفك لإرسال رمز التحقق.','إرسال الرمز'],
['إنشاء حساب','اختر حساب تاجر أو مندوب للبدء.','متابعة'],
['الخصوصية','تستخدم بيانات الموقع أثناء التوفر وتنفيذ الطلب حسب الصلاحيات.','تواصل بشأن الخصوصية'],
['الشروط والأحكام','تراجع شروط الخدمة والإلغاء والتسويات قبل الإطلاق التجاري.','التواصل مع الدعم']
];
function oldWebsite(n,t){let [title,desc,cta]=webCopy[n-1];return '<div class="web-layout"><div class="web-nav">'+brand+'<span>كيف تعمل الخدمة　 للتجار　 للمناديب　 الأسعار</span></div><div class="web-hero"><div><div class="eyebrow">TwistRivo · بنها والقليوبية</div><h1>'+title+'</h1><p>'+desc+'</p>'+btn(cta)+'</div>'+map(true,true)+'</div><div class="web-features">'+row('عروض من المناديب','قارن السعر والوقت','money')+row('تتبع مباشر','تابع الطلب من الاستلام للتسليم','pin')+row('رسوم واضحة','التكلفة قبل التأكيد','shield')+'</div></div>'}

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

let screens=[];
for(const [g,arr] of Object.entries(groups))arr.forEach((title,i)=>{let n=i+1,id=g+String(n).padStart(2,'0'),wide=['A','W'].includes(g);
let body=g==='A'?desktop(n,title):g==='W'?website(n,title):mobile(g,n,id,title);
screens.push({id,title,group:g,wide,body});
});
const names={M:'التاجر',C:'المندوب',A:'الإدارة',R:'المستلم',W:'الموقع',P:'الدفع'};
const guides=[
['G01','رحلة الطلب','ينشر التاجر الطلب مع عنوان الاستلام والتسليم ووقت الجاهزية. يقدم المندوبون عروضهم، ويختار التاجر عرضًا واحدًا. يؤكد المندوب الاستلام والتسليم، ويتابع المستلم رابطًا مؤقتًا.'],
['G02','التسعير والعمولة','مثال تجريبي أجر المندوب 30 جنيهًا ورسوم المنصة 8 جنيهات، والإجمالي 38 جنيهًا قبل الضرائب الواجبة. الرسوم قابلة للتعديل وتظهر قبل القبول. تراجع الضرائب ورسوم الدفع مع مختص.'],
['G03','الدفع والتسويات','يختار التاجر العرض ويؤكد الدفع عبر مقدم مرخص أو فاتورة حساب معتمد. يتحقق الخادم من إشعار الدفع، وتصبح مستحقات المندوب قابلة للتسوية وفق العقد بعد التسليم. يراجع الدعم حالات الاسترداد والنزاع. قيمة البضاعة منفصلة.'],
['G04','الربح ونقطة التعادل','بافتراض رسوم 10 جنيهات وتكلفة متغيرة 3 جنيهات ومصاريف ثابتة 40 ألف جنيه، يكون الهامش 7 جنيهات. التعادل نحو 220 طلبًا يوميًا على 26 يومًا. عند 100 طلب يوميًا تكون الخسارة التشغيلية 21,800 جنيه، وعند 300 يكون الربح 14,600 جنيه قبل الضرائب والتأسيس.'],
['G05','التنفيذ التقني','تطبيق Flutter للتاجر والمندوب، وخادم NestJS وقاعدة PostgreSQL مع PostGIS. تستخدم خدمة توجيه لحساب وقت الطريق وWebSocket للتتبع. يقبل الخادم عرضًا واحدًا بمعاملة ذرية، ويتحقق من صلاحية الدفع وإشعاراته دون تكرار.'],
['G06','خطة الإطلاق','اختبر الطلب مع تجار بنها والقرى المحيطة في مرحلة واحدة. راقب وقت أول عرض، نسبة التسليم في الموعد، أجر المندوب بعد تكاليفه وهامش المنصة. راجع عقود التشغيل والخصوصية والتأمين والدفع قبل الإطلاق.']
];
for(const [id,title,body] of guides)screens.push({id,title,group:'G',wide:true,body:'<div class="guidepage">'+brand+'<div class="eyebrow">دليل المنتج · '+id+'</div><h1>'+title+'</h1><p>'+body+'</p></div>'});
const extraCss=`
body{background:#e8edf4!important}.workspace{min-height:100vh;display:grid;grid-template-columns:265px 1fr;direction:rtl}.catalog{background:white;border-left:1px solid #dce4ed;height:100vh;position:sticky;top:0;overflow:auto;padding:18px 12px}.catalog .brand{padding:6px}.catalog input{width:100%;border:1px solid #dce4ed;border-radius:9px;padding:10px;font:inherit;margin:14px 0}.catalog h4{color:#5b6577;margin:14px 5px 5px;font-size:13px}.entry{display:block;width:100%;border:0;background:transparent;text-align:right;padding:7px 9px;border-radius:8px;color:#03244d;font:inherit;font-size:12px;cursor:pointer}.entry:hover,.entry.active{background:#fff0e6;color:#903400}.viewer{min-width:0;padding:20px;display:flex;align-items:center;flex-direction:column}.toolbar{width:100%;max-width:1080px;display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:12px}.toolbar button,.toolbar select{border:1px solid #cbd5e1;background:white;color:#03244d;border-radius:9px;padding:9px 12px;font:inherit;cursor:pointer}.toolbar .printbtn{background:#03244d;color:white;margin-right:auto}.sheet{display:none}.sheet.active{display:block}.screen{margin:0!important}.screen .primary,.screen .cta,.screen .chips span,.screen .back,.screen .outline{cursor:pointer}.screen .pad{overflow:auto}.rrow{display:flex;align-items:center;gap:10px;background:white;border:1px solid #dce4ed;border-radius:12px;padding:12px;margin:8px 0}.ric{background:#fff0e6;color:#a43b00;border-radius:10px;padding:8px;display:grid;place-items:center}.rt{flex:1}.state{flex:1;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;padding:20px;gap:10px}.stateicon,.introart{background:#e1f1e7;color:#157337;border-radius:50%;width:76px;height:76px;display:grid;place-items:center}.stateicon .ic,.introart .ic{width:36px;height:36px}.introart{background:#03244d;color:#f8620a;border-radius:24px;width:auto;height:235px;margin:16px}.introart .ic{width:90px;height:90px}.state p,.guidepage p,.web-hero p{color:#5b6577;line-height:1.9}.mapsection{height:365px;flex:1;min-height:160px}.mapsection .map{height:100%;border-radius:0}.desktop-sheet{width:min(1080px,100%);background:white;border-radius:15px;overflow:hidden;box-shadow:0 5px 20px #03244d18}.admin-layout{display:flex;min-height:580px}.admin-side{width:185px;background:#03244d;color:white;padding:16px 12px;flex-shrink:0}.admin-side .brand{color:white;margin-bottom:24px}.admin-side>div:not(.brand){display:flex;align-items:center;gap:10px;padding:10px;border-radius:9px}.admin-side>div:nth-child(2){background:#f8620a;color:#03244d}.admin-body{padding:20px;flex:1;min-width:0}.admin-top,.table-title{display:flex;justify-content:space-between;border-bottom:1px solid #e2e8f0;padding-bottom:12px;margin-bottom:14px;font-weight:600}.admin-top span,.eyebrow{color:#a43b00;font-size:12px}.muted{color:#5b6577;margin:5px 0 16px}.kpis,.web-features{display:flex;gap:10px}.kpis>div,.chart,.admin-table{border:1px solid #e2e8f0;border-radius:12px;padding:12px;margin:8px 0;background:#f8fafc}.kpis>div{flex:1}.kpis strong{font-size:22px}.bars{height:100px;display:flex;align-items:end;gap:12px}.bars i{background:#f8620a;flex:1;border-radius:5px 5px 0 0}.admin-actions .primary{display:inline-block;padding:10px 22px}.web-layout{padding:25px}.web-nav{display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #e2e8f0;padding-bottom:14px}.web-hero{display:grid;grid-template-columns:1fr 1fr;gap:20px;align-items:center;padding:30px 0}.web-hero h1,.guidepage h1{font-size:35px;line-height:1.4}.web-hero .map{height:280px;border-radius:18px}.web-hero .primary{display:inline-block;padding:12px 25px}.web-features .rrow{flex:1}.guidepage{padding:35px;min-height:350px}.guidepage .eyebrow{margin:18px 0}.sheetlabel{font-size:12px;color:#5b6577;margin:0 0 8px}.desktop-sheet .screen{width:auto;height:auto;box-shadow:none;border-radius:0;background:white}.screen .bar .back{cursor:pointer}.catalog .brand svg{width:30px;height:30px}.nav div{cursor:pointer}.primary:focus-visible,.entry:focus-visible{outline:3px solid #f8620a}
@page mobile{size:390px 844px;margin:0}@page wide{size: A4 landscape;margin:10mm}@media print{html,body{background:white!important;margin:0;padding:0}.workspace,.viewer{display:block!important;padding:0;margin:0;min-height:0}.catalog,.toolbar,.sheetlabel{display:none!important}.sheet,.sheet.active{display:block!important;page:mobile;break-after:page;margin:0;padding:0;width:390px;height:844px;overflow:hidden}.screen{box-shadow:none!important;border-radius:0!important}.sheet.wide{page:wide;width:100%;height:auto;min-height:175mm;overflow:visible}.desktop-sheet{width:100%;box-shadow:none;border-radius:0}.admin-layout{min-height:165mm}.guidepage{min-height:150mm}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
@media print{.sheetlabel{display:none!important}.sheet{height:843px!important;width:390px!important;overflow:hidden!important}.sheet.wide{width:270mm!important;height:183mm!important;min-height:0!important;overflow:hidden!important}.admin-layout,.guidepage{min-height:0!important}.admin-side{min-height:145mm}.desktop-sheet{margin:0!important}}
@media(max-width:700px){.workspace{display:block}.catalog{position:static;height:auto;max-height:240px;border:0}.viewer{padding:8px}.screen{max-width:100%}.web-hero{grid-template-columns:1fr}.admin-side{width:110px}.web-nav span{display:none}}
`;
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
let sheets=screens.map((s,i)=>'<section class="sheet '+(s.wide?'wide desktop-sheet':'')+(i===0?' active':'')+'" data-id="'+s.id+'"><div class="sheetlabel">'+s.id+' · '+s.title+'</div>'+(s.wide?s.body:'<div class="screen"><div class="sys"><b>9:41</b><b>▮▮▮ ▰</b></div>'+s.body+'</div>')+'</section>').join('');
let catalog=Object.entries(names).map(([g,name])=>'<h4>'+name+'</h4>'+screens.filter(s=>s.group===g).map(s=>'<button class="entry" data-go="'+s.id+'">'+s.id+' · '+esc(s.title)+'</button>').join('')).join('')+'<h4>دليل التنفيذ</h4>'+screens.filter(s=>s.group==='G').map(s=>'<button class="entry" data-go="'+s.id+'">'+s.id+' · '+s.title+'</button>').join('');
const runtime=`
const ids=Array.from(document.querySelectorAll('.sheet')).map(x=>x.dataset.id);
let current=0;
function go(id){let i=ids.indexOf(id);if(i<0)return;current=i;document.querySelectorAll('.sheet').forEach(x=>x.classList.toggle('active',x.dataset.id===id));document.querySelectorAll('.entry').forEach(x=>x.classList.toggle('active',x.dataset.go===id));document.getElementById('position').textContent=id+' · '+(i+1)+' / '+ids.length;history.replaceState(null,'','#'+id);window.scrollTo(0,0)}
document.addEventListener('click',e=>{let b=e.target.closest('[data-go]');if(b){go(b.dataset.go);return}let el=e.target.closest('.primary,.cta,.back,.outline,.chips span,.nav div,.stepper span');if(!el)return;
if(el.matches('.chips span')){el.parentElement.querySelectorAll('span').forEach(x=>x.classList.remove('chosen'));el.classList.add('chosen');return}
if(el.matches('.stepper span')){let b=el.parentElement.querySelector('b');let n=parseInt(b.textContent)||30;b.textContent=Math.max(0,n+(el.textContent.includes('+')?1:-1))+' ج.م';return}
let id=ids[current];let links={M01:'M05',M05:'M13',M13:'M14',M14:'M25',M25:'M26',M26:'M27',M27:'M29',M28:'M29',M29:'M31',M30:'M31',M31:'P02',P02:'P03',P03:'P04',P04:'P05',P05:'M32',M32:'M33',M33:'M35',M35:'M36',M36:'M37',M37:'M39',C13:'C18',C18:'C20',C19:'C20',C20:'C21',C21:'C22',C22:'C23',C23:'C24',C24:'C27',C27:'C28',C28:'C29',C29:'C30',C30:'C31',C31:'C33',C33:'C34',C34:'C37',C48:'C52',C52:'C53',C53:'C54'};
if(el.matches('.back'))go(ids[Math.max(0,current-1)]);else if(el.matches('.nav div')){let txt=el.textContent;go(txt.includes('أرباح')?'C37':txt.includes('طلبات')?(id.startsWith('C')?'C17':'M40'):(id.startsWith('C')?'C13':'M13'))}else go(links[id]||ids[Math.min(ids.length-1,current+1)]);
});
document.getElementById('search').addEventListener('input',e=>{let q=e.target.value.trim().toLowerCase();document.querySelectorAll('.entry').forEach(x=>x.hidden=!x.textContent.toLowerCase().includes(q))});
document.getElementById('prev').onclick=()=>go(ids[Math.max(0,current-1)]);
document.getElementById('next').onclick=()=>go(ids[Math.min(ids.length-1,current+1)]);
document.getElementById('print').onclick=()=>window.print();
go(ids.includes(location.hash.slice(1))?location.hash.slice(1):'M13');
`;
const html='<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>TwistRivo | Design Studio</title><style>'+r.fonts+r.css+extraCss+'</style><div class="workspace"><aside class="catalog">'+brand+'<input id="search" placeholder="ابحث باسم الشاشة أو رقمها">'+catalog+'</aside><main class="viewer"><div class="toolbar"><button id="prev">السابق</button><b id="position"></b><button id="next">التالي</button><button class="printbtn" id="print">طباعة الكل PDF</button></div>'+sheets+'</main></div><script>'+runtime+'</script>'+"\n<script>\n(function(){\nconst modal=document.createElement('dialog');modal.className='edit-dialog';modal.innerHTML='<form method=\"dialog\"><h3></h3><input aria-label=\"القيمة\"><div><button value=\"save\">حفظ</button><button value=\"cancel\">إلغاء</button></div></form>';document.body.appendChild(modal);\nconst style=document.createElement('style');style.textContent='.edit-dialog{border:1px solid #dce4ed;border-radius:18px;padding:22px;color:#03244d;max-width:90vw;direction:rtl}.edit-dialog::backdrop{background:#03244d66}.edit-dialog input{display:block;width:100%;padding:12px;border:1px solid #cbd5e1;border-radius:9px;font:inherit;margin:12px 0}.edit-dialog button{border:0;border-radius:8px;padding:8px 16px;margin:4px;cursor:pointer}.edit-dialog button:first-child{background:#f8620a;color:#03244d}.web-detail{background:#f1f4f9;padding:14px;border-radius:16px}.formrow{cursor:pointer}';document.head.appendChild(style);\nlet target=null;\ndocument.addEventListener('click',e=>{let el=e.target.closest('.formrow');if(!el)return;let val=el.querySelector('span');if(!val)return;target=val;modal.querySelector('h3').textContent=el.querySelector('label').textContent;modal.querySelector('input').value=val.textContent;modal.showModal();});\nmodal.addEventListener('close',()=>{if(modal.returnValue==='save'&&target)target.textContent=modal.querySelector('input').value;target=null;modal.returnValue='';});\ndocument.querySelectorAll('.primary,.cta,.back,.nav div,.formrow').forEach(el=>{el.tabIndex=0;el.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();el.click();}})});\n})();\n</script>\n"+'</html>';
fs.writeFileSync(path.join(out,'TwistRivo_Design_Studio.html'),html);
(async()=>{let b=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});let p=await b.newPage({viewport:{width:1280,height:900}});await p.goto('file:///'+path.join(out,'TwistRivo_Design_Studio.html').replaceAll('\\','/'));await p.evaluate(()=>document.fonts.ready);await p.pdf({path:path.join(out,'TwistRivo_All_Screens.pdf'),printBackground:true,preferCSSPageSize:true});await p.locator('.sheet.active').screenshot({path:path.join(out,'merchant-preview.png')});await b.close();console.log('Exported',screens.length,'pages')})().catch(e=>{console.error(e);process.exitCode=1});

