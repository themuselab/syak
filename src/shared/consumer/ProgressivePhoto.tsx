import { useEffect, useState } from 'react';

/** Paint the already-cached feed thumbnail while the full detail image decodes. */
export function ProgressivePhoto({ src, preview, alt, className, ratio, onRatio }: {
  src: string; preview?: string; alt: string; className?: string; ratio?: number;
  onRatio?: (ratio: number) => void;
}) {
  const [decoded, setDecoded] = useState('');
  useEffect(() => {
    if (!preview || preview === src) return;
    let active = true;
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => {
      void image.decode().catch(() => {}).then(() => {
        if (active) setDecoded(src);
      });
    };
    image.src = src;
    return () => { active = false; image.onload = null; image.src = ''; };
  }, [src, preview]);
  return <img className={className} src={decoded === src ? src : preview || src}
    alt={alt} decoding="async" fetchPriority="high"
    style={ratio ? { aspectRatio: ratio } : undefined}
    // Drop the placeholder color so a letterboxed photo blends into the page.
    onLoad={event => {
      const { naturalWidth, naturalHeight, style } = event.currentTarget;
      style.background = 'transparent';
      if (!ratio && naturalHeight) onRatio?.(naturalWidth / naturalHeight);
    }} />;
}
