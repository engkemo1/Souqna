import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown } from 'lucide-react';
import { SERVICE_PAGES } from '@souqna/shared/services';

/** The tab title of a service page: the same words the server gives search engines (a different one after loading used to replace it). */
export function useServiceTitle(path, on = true) {
  useEffect(() => { if (on) document.title = SERVICE_PAGES[path].title; }, [path, on]);
}

/** What the service does, how it goes and the common questions, under the form. Arabic only, like the pages themselves. */
export default function ServiceGuide({ path, page = SERVICE_PAGES[path] }) {
  const s = page;
  return (
    <section className="mt-10 space-y-8 border-t border-line pt-8" aria-label={s.name}>
      {s.sections.map((x) => (
        <div key={x.h}>
          <h2 className="font-display text-xl font-bold">{x.h}</h2>
          {x.p && <p className="mt-2 text-[15px] leading-7 text-muted">{x.p}</p>}
          <ul className="mt-3 space-y-2.5 text-[15px] leading-7">{x.list.map((l) => <li key={l} className="flex items-start gap-3"><span aria-hidden="true" className="mt-3 h-1.5 w-1.5 shrink-0 rounded-full bg-[#F8620A]" /><span>{l}</span></li>)}</ul>
        </div>
      ))}
      <div>
        <h2 className="font-display text-xl font-bold">أسئلة بتتسأل كتير</h2>
        <div className="mt-3 divide-y divide-line rounded-3xl border border-line bg-elevated">{s.faq.map(([q, a]) => (
          <details key={q} className="group px-4 sm:px-5"><summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 py-3 text-[15px] font-semibold">{q}<ChevronDown className="h-4 w-4 shrink-0 text-muted transition group-open:rotate-180" /></summary><p className="pb-4 text-[15px] leading-7 text-muted">{a}</p></details>
        ))}</div>
      </div>
      <nav className="flex flex-wrap gap-2" aria-label="خدمات تانية من تويست">{Object.entries(SERVICE_PAGES).filter(([p]) => p !== path).map(([p, o]) => <Link key={p} to={p} className="inline-flex min-h-11 items-center rounded-full border border-line-strong bg-elevated px-4 text-sm font-semibold hover:border-fg">{o.name}</Link>)}<Link to="/categories" className="inline-flex min-h-11 items-center rounded-full border border-line-strong bg-elevated px-4 text-sm font-semibold hover:border-fg">كل الأقسام</Link></nav>
    </section>
  );
}

/** Above the results of a search that is really about a service («تصميم تيشيرت باسمي», «جهاز العروسة»). */
export function ServiceHint({ path }) {
  const s = SERVICE_PAGES[path];
  return (
    <Link to={path} className="mb-5 flex items-center gap-3 rounded-3xl border border-[#F8620A] bg-[#FFF3EB] p-3 text-[#03244D] transition hover:brightness-[.98] sm:p-4">
      <img src={path === '/jihaz' ? '/brand/svc-bride.webp' : '/brand/svc-design.webp'} alt="" width="96" height="72" loading="lazy" decoding="async" className="h-[60px] w-20 shrink-0 rounded-2xl object-cover" />
      <span className="min-w-0 flex-1"><b className="block text-[15px] font-bold">{s.h1}</b><span className="mt-0.5 block text-[13px] leading-5 text-[#43516a]">{path === '/jihaz' ? 'اكتبي قايمتك وميزانيتك ونجهّزلك اختيارات بالأسعار.' : 'ابعت فكرتك أو ارسمها، ويوصلك السعر الأول.'}</span></span>
      <span className="shrink-0 rounded-xl bg-[#ff8a3d] px-3.5 py-2.5 text-[13px] font-bold text-white">ابدأ</span>
    </Link>
  );
}
