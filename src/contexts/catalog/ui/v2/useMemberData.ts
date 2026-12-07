import { useCallback, useEffect, useState } from "react";
import type { SavedShop } from "./MemberTabs";
import { useSession, ensureSession } from '../../../../shared/auth/session';

export type MemberRequest = <T>(path: string, body?: object) => Promise<T>;
export function useMemberData(request: MemberRequest, enabled: boolean) {
  const {user:member}=useSession();
  const [favorites, setFavorites] = useState<SavedShop[]>([]);
  const [favoriteEnabled, setFavoriteEnabled] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    setLoading(true);
    setError("");
    setFavorites([]);
    setFavoriteEnabled(null);
    (async () => {
      try {
        const profile = await ensureSession();
        if (!active) return;
        if (!profile) return;
        const [saved, settings] = await Promise.allSettled([
          request<{ favorites: SavedShop[] }>("/favorites"),
          request<{ favoriteEnabled: boolean }>("/notifications/settings"),
        ]);
        if (!active) return;
        if (saved.status === "fulfilled") setFavorites(saved.value.favorites);
        else setError("저장한 샵을 불러오지 못했어요.");
        if (settings.status === "fulfilled")
          setFavoriteEnabled(settings.value.favoriteEnabled);
        else setError("알림 설정을 불러오지 못했어요.");
      } catch (error) {
        if (!active) return;
        setFavorites([]);
        setFavoriteEnabled(null);
        if ((error as { status?: number }).status !== 401)
          setError("계정 정보를 불러오지 못했어요.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [request, enabled, revision, member?.id]);
  const update = useCallback(
    async (next: boolean) => {
      const settings = await request<{ favoriteEnabled: boolean }>(
        "/notifications/settings",
        { favoriteEnabled: next },
      );
      setFavoriteEnabled(settings.favoriteEnabled);
    },
    [request],
  );
  return {
    member,
    favorites,
    favoriteEnabled,
    loading,
    error,
    onRetry: () => setRevision((r) => r + 1),
    onFavoriteChange: update,
  };
}
