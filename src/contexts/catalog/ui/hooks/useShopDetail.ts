import { useEffect, useState } from "react";
import { usecases } from "../../../../app/composition-root";
import type { ShopDetail } from "../../domain/shop";

export function useShopDetail(id: string | null) {
  const [detail, setDetail] = useState<ShopDetail | null>(null);
  const [loading, setLoading] = useState(Boolean(id));
  const [attempt,setAttempt]=useState(0);

  useEffect(() => {
    setDetail(null);
    if (!id) {
      setLoading(false);
      return;
    }
    let alive = true;
    setLoading(true);
    usecases.catalog
      .getShopDetail(id)
      .then((d) => alive && setDetail(d))
      .catch(() => { if(alive)setDetail(null); })
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [id,attempt]);

  return { detail, loading, retry:()=>setAttempt(n=>n+1) };
}
