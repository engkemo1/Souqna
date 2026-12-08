/** Share a link: the phone's own share sheet when there is one, otherwise a WhatsApp message (Egypt's main sharing channel), else copy. */
export const waShareUrl = (text) => `https://wa.me/?text=${encodeURIComponent(text)}`;

/** @returns 'native' | 'whatsapp' | 'copied' | 'cancelled' */
export async function shareLink({ title, text, url }) {
  const body = [text, url].filter(Boolean).join('\n');
  try {
    if (typeof navigator !== 'undefined' && navigator.share) { await navigator.share({ title, text, url }); return 'native'; }
  } catch (e) { if (e?.name === 'AbortError') return 'cancelled'; }
  try {
    const w = window.open(waShareUrl(body), '_blank', 'noopener');
    if (w) return 'whatsapp';
  } catch { /* popup blocked: fall through */ }
  try { await navigator.clipboard.writeText(url); return 'copied'; } catch { return 'cancelled'; }
}
