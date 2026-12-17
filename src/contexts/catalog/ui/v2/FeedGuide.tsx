import { adCardHeight, type feedAdLayout } from "./feedAdLayout";

import type { Guide } from "./feedGuideDeck";

export function FeedGuide({ guide, top, format }: {
  guide: Guide;
  top: number;
  format: NonNullable<ReturnType<typeof feedAdLayout>>;
}) {
  return (
    <aside style={{
      position: "absolute", top, left: format.left, width: format.width, height: adCardHeight,
      boxSizing: "border-box", display: "grid", placeContent: "center", justifyItems: "center",
      textAlign: "center", wordBreak: "keep-all", textWrap: "balance", gap: 10,
      borderRadius: 12, background: "var(--syak-panel)", padding: 20, lineHeight: 1.5,
    }}>
      <img src="/brand/syak-symbol-pink.png" alt="샥" width="36" height="36" />
      <strong style={{ fontSize: 16 }}>{guide.title}</strong>
      <span style={{ fontSize: 14, fontWeight: 400, color: "#ced4da" }}>{guide.text}</span>
      {guide.email && (
        <a href={`mailto:${guide.email}?subject=${encodeURIComponent("샥 피드 광고 문의")}`}
          style={{ color: "#ffaac5", fontSize: 14, fontWeight: 700, padding: "11px 0", textDecoration: "underline", textUnderlineOffset: 4 }}>
          {guide.email}
        </a>
      )}
    </aside>
  );
}
