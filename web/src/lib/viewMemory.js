import { useEffect, useRef } from 'react';
import { useNavigationType } from 'react-router-dom';

/* Back button = same place. List pages («رجالي», «حريمي», search …) remember what the shopper had on screen
 * (filters, the products added by «تحميل المزيد») and how far he had scrolled, and give it back on «back». */
const VIEW = new Map();

function restoreScroll(y) {
  let n = 0;
  const go = () => {
    // wait (up to ~0.7s) until the restored list is tall enough, then jump
    if (document.documentElement.scrollHeight >= y + window.innerHeight - 40 || n++ > 40) window.scrollTo(0, y);
    else requestAnimationFrame(go);
  };
  requestAnimationFrame(go);
}

/** key: identifies the view (department slug / search url). snapshot: the state worth keeping. restore(state) / reset(): apply it back / start clean. */
export function useViewMemory(key, snapshot, restore, reset) {
  const navType = useNavigationType();
  const fns = useRef({ restore, reset });
  fns.current = { restore, reset };
  useEffect(() => {
    const saved = navType === 'POP' ? VIEW.get(key) : null;
    if (saved) { fns.current.restore(saved.state); restoreScroll(saved.y); } else { VIEW.delete(key); fns.current.reset(); }
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const s = VIEW.get(key); VIEW.set(key, { state: snapshot, y: s ? s.y : 0 }); if (VIEW.size > 30) VIEW.delete(VIEW.keys().next().value); }, [key, snapshot]);
  useEffect(() => {
    // the position is taken at the moment a link is clicked (before the next page replaces this one)
    const save = () => { const s = VIEW.get(key); if (s) s.y = window.scrollY; };
    document.addEventListener('click', save, true);
    window.addEventListener('pagehide', save);
    return () => { document.removeEventListener('click', save, true); window.removeEventListener('pagehide', save); };
  }, [key]);
}
