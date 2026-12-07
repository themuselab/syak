import { useState } from "react";
export function ShopAvatar({ src, name }: { src?: string | null; name: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  return src && failed !== src ? <img src={src} alt={`${name} ?? ??`} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(src)} /> : <img src="/v2/shop.svg" alt={`${name} ?? ?? ??`} />;
}
