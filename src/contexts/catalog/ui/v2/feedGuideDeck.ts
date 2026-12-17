const guides = [
  { title: "우리 동네 샵 찾기", text: "상단에서 지역을 선택해 보세요. 가까운 샵의 디자인을 모아 볼 수 있어요." },
  { title: "마음에 드는 사진이 있나요?", text: "사진을 누르고 ‘예약 가능한 빈자리 보기’에서 원하는 시간을 확인해 보세요." },
  { title: "이 자리에 광고를 원하시나요?", text: "샥 피드 광고 문의는 아래 이메일로 보내 주세요.", email: "contact@themuselab.kr" },
  { title: "이 샵의 다른 디자인도 볼까요?", text: "사진을 누른 뒤 아래로 내려 보세요. 같은 샵의 다른 디자인도 볼 수 있어요." },
  { title: "예약 전 마지막 확인", text: "샵 상세에서 네이버 예약으로 이동해 시술 가격과 시간을 확인해 보세요." },
];

export function shuffleGuides() {
  const deck = [...guides];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export type Guide = (typeof guides)[number];
