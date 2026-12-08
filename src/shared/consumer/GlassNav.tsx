import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import './glass.css';

const tabs = ['home', 'search', 'calendar', 'my'] as const;
export function GlassNav({ active, children }: {active: typeof tabs[number]; children: ReactNode}) {
  const lens = useRef<HTMLSpanElement>(null);
  const previous = useRef(active);
  useEffect(() => {
    if (previous.current === active) return;
    previous.current = active;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !lens.current?.animate) return;
    // Only the small highlight deforms; the photo feed and backdrop never animate.
    const motion = lens.current.animate([
      {transform:'scale(1, 1)'},
      {transform:'scale(1.16, .88)',offset:.32},
      {transform:'scale(.96, 1.04)',offset:.74},
      {transform:'scale(1, 1)'},
    ], {duration:560,easing:'cubic-bezier(.2,.8,.2,1)'});
    return () => motion.cancel();
  }, [active]);
  return <nav className="v2-nav syak-glass-nav" aria-label="주요 메뉴" style={{'--active-index':tabs.indexOf(active)} as CSSProperties}>
    <span className="syak-glass-track" aria-hidden="true"><span className="syak-glass-position"><span className="syak-glass-lens" ref={lens}/></span></span>
    {children}
  </nav>;
}
