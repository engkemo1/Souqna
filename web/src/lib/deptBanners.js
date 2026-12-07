/** Designed department banners (21:9, Arabic text baked in). Used by the department page and by the search page when a department or its main keyword is searched. */
export const DEPT_BANNERS = {
  women: '/brand/dept-women.webp', men: '/brand/dept-men.webp', kids: '/brand/dept-kids.webp', beauty: '/brand/dept-beauty.webp',
  accessories: '/brand/dept-accessories.webp', bags: '/brand/dept-bags.webp', women_bags: '/brand/dept-bags.webp',
  shoes: '/brand/dept-shoes.webp', hijab: '/brand/dept-hijab.webp', abaya: '/brand/dept-hijab.webp', games_gifts: '/brand/dept-toys.webp',
};

/** Keywords people type that mean "the whole department" (the home page links shoes as a search). */
const QUERY_DEPT = { 'أحذية': 'shoes', 'احذية': 'shoes', 'كوتشيات': 'shoes', 'كوتشي': 'shoes', 'حذاء': 'shoes', 'شنط': 'bags', 'طرح': 'hijab', 'حجاب': 'hijab', 'عبايات': 'abaya' };

/** Banner for a search: a department filter, or a bare department keyword, with no other filters. */
export function searchBanner({ department, q, sale }) {
  if (sale === '1') return null;
  const dept = department || QUERY_DEPT[(q || '').trim()];
  return dept && DEPT_BANNERS[dept] ? { src: DEPT_BANNERS[dept], dept } : null;
}
