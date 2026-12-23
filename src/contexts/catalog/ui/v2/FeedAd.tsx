import { useAdFit } from "./adFit";
import { type Dispatch, type SetStateAction } from "react";
import {
  adCardHeight,
  creativeHeight,
  type feedAdLayout,
} from "./feedAdLayout";

export function FeedAd({
  slot,
  top,
  format,
  onFail,
}: {
  slot: number;
  top: number;
  format: NonNullable<ReturnType<typeof feedAdLayout>>;
  onFail: Dispatch<SetStateAction<Set<string>>>;
}) {
  const { width, unit, left } = format;
  const host = useAdFit(unit, width, creativeHeight, slot, onFail);
  return (
    <aside
      aria-label="광고"
      style={{
        position: "absolute",
        left,
        top,
        width,
        height: adCardHeight,
        display: "grid",
        justifyItems: "center",
        alignContent: "start",
        background: "rgba(128,128,128,.06)",
        borderRadius: 14,
      }}
    >
      <span style={{ fontSize: 11, lineHeight: "24px", fontWeight: 600 }}>
        광고
      </span>
      <div ref={host} style={{ width, height: creativeHeight, overflow: "hidden" }} />
    </aside>
  );
}
