/**
 * «رمضان» and «العيد»: one page each, at an address that stays the same every year, so what Google learns about it is not lost.
 * The words, the rows and the dates live here for the server, the web page and (through the server) the app.
 * Dates follow the moon and may move by a day: nothing on the pages promises an exact one.
 */
const STARTS = { ramadan: ['2027-02-08', '2028-01-28'], eid: ['2027-03-09', '2028-02-26'] };

export const OCCASIONS = {
  ramadan: {
    path: '/ramadan', name: 'لبس رمضان', h1: 'لبس رمضان', banner: '/brand/seasonal/banner-ramadan.webp',
    title: 'لبس رمضان{y}: عبايات وإسدالات وجلاليب بالأسعار | تويست',
    description: 'عبايات وإسدالات صلاة وجلاليب وطرح وبيجامات لرمضان من محلات قريبة منك، بالصور والأسعار والمقاسات. اطلب من بيتك، وادفع عند الاستلام.',
    intro: 'عبايات وإسدالات وجلاليب ولبس بيت، من محلات قريبة منك. اطلب من بيتك، وادفع لما تستلم.',
    rows: [
      { key: 'abaya', title: 'عبايات وجلاليب', depts: ['women_abaya'] },
      { key: 'prayer', title: 'إسدالات وملابس صلاة', depts: ['c57_mwjrt03k'] },
      { key: 'hijab', title: 'طرح وإيشاربات', depts: ['women_hijab'] },
      { key: 'modest', title: 'فساتين وأطقم محجبات', depts: ['modest_dresses'] },
      { key: 'home', title: 'بيجامات ولبس بيت للسهر والسحور', depts: ['women_underwear'], only: /بيجام|جلاب|بيتي|بيت|ترنج/ },
      { key: 'men', title: 'للرجالة', depts: ['men_tops', 'men_pants', 'men_sports'], mix: true },
      { key: 'gifts', title: 'هدايا رمضان', depts: ['perfumes', 'women_bags'], mix: true, only: /برف|عطر|خمر|perfum|مسك|عود|شنط|بوكس|هدي|سلسل|خاتم|حلق|أسور|اسور|انسيال|ساع|طقم/i },
    ],
    sections: [
      { h: 'تختار لبس رمضان إزاي؟', list: ['للصلاة والتراويح: إسدال واسع خامته مابتشفّش وسهل اللبس فوق لبس البيت', 'للعزومات: عباية أو فستان محجبات، ومعاهم طرحة سادة تمشي مع أكتر من طقم', 'للبيت والسحور: بيجامة أو جلابية قطن مريحة', 'قبل ما تطلب، بص على الخامة وجدول المقاسات، ولو محتار اسأل المحل من صفحة القطعة نفسها'] },
    ],
    faq: [
      ['أقيس قبل ما أدفع؟', 'لو التوصيل جوه بنها، أيوه: قيس وعاين مع المندوب وبعدين ادفع. برّه بنها بتدفع عند الاستلام، ولو المقاس ماطلعش مظبوط فيه استبدال حسب عدد الأيام المكتوب في صفحة القطعة.'],
      ['الطلب بيوصل في قد إيه؟', 'الميعاد بيظهر في صفحة كل قطعة حسب المحل ومنطقتك. ومن صفحة «تتبّع طلبك» تعرف هو فين خطوة بخطوة.'],
      ['ينفع أبعت هدية رمضان لحد؟', 'أيوه. في صفحة الطلب علّم «ابعتها هدية»، واكتب الكلام اللي عايزه على الكارت، ومش بنحط سعر جوه الكيس.'],
      ['لو المقاس ماطلعش مظبوط؟', 'كل محل بيحدد عدد أيام الاستبدال، والعدد مكتوب في صفحة القطعة قبل ما تطلب.'],
    ],
  },
  eid: {
    spring: true, // winter pieces give way to lighter ones
    path: '/eid', name: 'لبس العيد', h1: 'لبس العيد', banner: '/brand/seasonal/banner-eid.webp',
    title: 'لبس العيد{y}: أطفال وحريمي ورجالي بالأسعار | تويست',
    description: 'لبس العيد للعيلة كلها من محلات قريبة منك: فساتين وأطقم بناتي، أطقم أولادي، حريمي ورجالي وأحذية، بالصور والأسعار والمقاسات. ادفع عند الاستلام.',
    intro: 'لبس العيد ليك ولعيالك من محلات قريبة منك. اختار ميزانيتك، وادفع لما تستلم.',
    rows: [
      { key: 'girls', title: 'لبس العيد بناتي', depts: ['kids_dresses', 'c86_mx5aw6rh', 'kids_sets', 'kids_girls'] },
      { key: 'boys', title: 'لبس العيد أولادي', depts: ['kids_boys'] },
      { key: 'women', title: 'حريمي', depts: ['women_casual_dresses', 'modest_dresses', 'women_tops', 'women_pants', 'treng'], mix: true },
      { key: 'abaya', title: 'عبايات وجلاليب', depts: ['women_abaya'] },
      { key: 'men', title: 'رجالي', depts: ['men_tops', 'men_pants', 'men_formal_suits', 'men_sports'], mix: true },
      { key: 'shoes_women', title: 'أحذية حريمي', depts: ['custom_mvtog9ka'] },
      { key: 'shoes_men', title: 'أحذية رجالي وأطفال', depts: ['shoes', 'shoes_kids'] },
      { key: 'bags', title: 'شنط', depts: ['women_bags'] },
      { key: 'gifts', title: 'عطور وإكسسوارات', depts: ['perfumes', 'acc_jewelry', 'acc_watches'], mix: true, only: /برف|عطر|خمر|perfum|مسك|عود|شنط|بوكس|هدي|سلسل|خاتم|حلق|أسور|اسور|انسيال|ساع|طقم/i },
    ],
    sections: [
      { h: 'تجهّز لبس العيد من غير زحمة', list: ['ابدأ بالأطفال: مقاساتهم هي أول حاجة بتخلص', 'اختار ميزانيتك من فوق، وكل القطع هتتظبط عليها', 'محتار بين قطعتين؟ ابعتهم لصحابك ياخدوا رأي بدوسة واحدة', 'اطلب قبل العيد بأسبوع على الأقل، عشان لو حبيت تبدّل المقاس يبقى فيه وقت'] },
    ],
    faq: [
      ['أطلب لبس العيد قبلها بقد إيه؟', 'الأحسن قبل العيد بأسبوع على الأقل: المقاسات بتخلص في الأيام الأخيرة، وعشان يبقى فيه وقت للاستبدال. ميعاد التوصيل بيظهر في صفحة كل قطعة.'],
      ['أقيس قبل ما أدفع؟', 'لو التوصيل جوه بنها، أيوه: قيس وعاين مع المندوب وبعدين ادفع. برّه بنها بتدفع عند الاستلام، ولو المقاس ماطلعش مظبوط فيه استبدال حسب عدد الأيام المكتوب في صفحة القطعة.'],
      ['ينفع أطلب من أكتر من محل؟', 'أيوه. حط كل اللي عاجبك في سلة واحدة، حتى لو من محلات مختلفة، وهتشوف رسوم التوصيل والإجمالي قبل ما تأكد.'],
      ['أعرف مقاس ابني منين؟', 'صفحة القطعة فيها المقاسات بالسن أو بالسنتي. ولو مش متأكد، اكتب سؤالك تحت القطعة والمحل يرد عليك.'],
    ],
  },
};
export const occasionAt = (path) => Object.keys(OCCASIONS).find((k) => OCCASIONS[k].path === String(path).replace(/\/+$/, '')) || null;
/** The year of the next one (a week after it has passed, the following one); '' when the list above has run out. */
export function occasionTitle(key, now = Date.now()) {
  const next = STARTS[key].find((d) => Date.parse(d) + (key === 'ramadan' ? 30 : 7) * 864e5 > now);
  return OCCASIONS[key].title.replace('{y}', next ? ` ${next.slice(0, 4)}` : '');
}
export const BUDGETS = [300, 500, 1000];
