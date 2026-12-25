import { useEffect } from 'react';

/** The browser tab and the history show which page this is («السلة · Twist»). */
export function useTitle(text) {
  useEffect(() => { document.title = `${text} · Twist`; }, [text]);
}
