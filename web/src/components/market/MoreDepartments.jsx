import { Link } from 'react-router-dom';
import { useI18n } from '../../lib/i18n.jsx';
import SmartImage from '../ui/SmartImage.jsx';

/** The sections that do not get a shelf of their own on the home page: one photo and a name each, instead of eight more shelves to scroll past. */
export default function MoreDepartments({ rails = [] }) {
  const { lang } = useI18n();
  const list = rails.filter((r) => r.items?.length);
  if (!list.length) return null;
  return (
    <section className="container py-6 sm:py-12" aria-labelledby="more-departments">
      <h2 id="more-departments" className="mb-4 font-display text-display-sm font-bold sm:mb-6">{lang === 'ar' ? 'أقسام تانية' : 'More sections'}</h2>
      <ul className="grid grid-cols-4 gap-x-2.5 gap-y-4 sm:gap-5 lg:grid-cols-8">
        {list.map((r) => {
          const name = r.name?.[lang] || r.name?.ar;
          return (
            <li key={`${r.slug} ${r.href}`}>
              <Link to={r.href} className="group block text-center">
                <SmartImage media={r.items[0].image} alt="" ratio="1 / 1" sizes="(min-width:1024px) 12vw, 24vw" className="rounded-2xl ring-1 ring-line transition group-hover:shadow-lg group-active:scale-95" />
                <span className="mt-2 line-clamp-2 block text-[12.5px] font-bold leading-[1.35] sm:text-sm">{name}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
