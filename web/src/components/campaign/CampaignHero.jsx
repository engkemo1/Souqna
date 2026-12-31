import { useEffect, useState } from 'react';
import { useCampaigns } from '../../lib/campaigns.js';
import { HeroBanner } from './parts.jsx';
import SliderDots from '../ui/SliderDots.jsx';

const EVERY = 6500;

/**
 * One wide horizontal banner at the top of the marketplace home. When both a discount and a free-shipping campaign are live,
 * they take turns (slide + fade), with dots to jump; it pauses while the shopper hovers/touches it. One banner = no motion.
 */
export default function CampaignHero() {
  const { discount, shipping, soon, offset } = useCampaigns();
  const items = [discount, shipping, soon?.discount, soon?.shipping].filter((c) => c && c.showHero);
  const [i, setI] = useState(0);
  const [hold, setHold] = useState(false);
  const n = items.length;
  useEffect(() => {
    if (n < 2 || hold) return undefined;
    const id = setInterval(() => { if (!document.hidden) setI((x) => (x + 1) % n); }, EVERY);
    return () => clearInterval(id);
  }, [n, hold]);
  if (!n) return null;
  const cur = i % n;
  return (
    <div className="container pt-3 sm:pt-4" onMouseEnter={() => setHold(true)} onMouseLeave={() => setHold(false)} onTouchStart={() => setHold(true)} onTouchEnd={() => setTimeout(() => setHold(false), 4000)} onFocusCapture={() => setHold(true)} onBlurCapture={() => setHold(false)}>
      <div className="relative">
        {/* every slide sits in the same grid cell, so the box is as tall as the tallest one and nothing jumps */}
        <div className="grid" style={{ overflow: 'hidden', borderRadius: '1.5rem' }}>
          {items.map((c, k) => {
            const on = k === cur;
            const dir = k < cur ? -1 : 1;
            return (
              <div key={`${c.id}${c.phase || ''}`} aria-hidden={!on} inert={on ? undefined : ''} style={{ gridArea: '1 / 1', display: 'flex', opacity: on ? 1 : 0, transform: on ? 'none' : `translateX(${dir * 6}%)`, transition: 'opacity .7s ease, transform .7s cubic-bezier(.22,.8,.3,1)', pointerEvents: on ? 'auto' : 'none' }}>
                <HeroBanner c={c} offset={offset} />
              </div>
            );
          })}
        </div>
        <SliderDots count={n} index={cur} onSelect={setI} labels={items.map((c) => (c.kind === 'shipping' ? 'الشحن المجاني' : 'التخفيضات'))} label="العروض" />
      </div>
    </div>
  );
}
