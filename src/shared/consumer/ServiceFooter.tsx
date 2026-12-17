import "./service-footer.css";

const site = "";

export function ServiceFooter({ compact = false }: { compact?: boolean }) {
  return (
    <footer className={compact ? "syak-legal is-compact" : "syak-legal"}>
      <div>
        <a href={`${site}/terms.html`} target="_blank" rel="noopener noreferrer">이용약관</a>
        <a href={`${site}/privacy.html`} target="_blank" rel="noopener noreferrer"><strong>개인정보처리방침</strong></a>
        {!compact && <a href={`${site}/delete-account.html`} target="_blank" rel="noopener noreferrer">계정 삭제 안내</a>}
      </div>
      {!compact && <div>뮤즈랩 · 샥 <a href="mailto:contact@themuselab.kr">contact@themuselab.kr</a></div>}
    </footer>
  );
}
