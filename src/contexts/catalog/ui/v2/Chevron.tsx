/** 목록 이동(›)·뒤로가기(‹) 공용 화살표. 글자 대신 SVG라 글꼴과 무관하게 크기·중앙 정렬이 같다. */
export function Chevron({ back = false }: { back?: boolean }) {
  const size = back ? 24 : 20;
  return (
    <svg
      className="v2-chevron"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={back ? 2 : 1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={back ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} />
    </svg>
  );
}
