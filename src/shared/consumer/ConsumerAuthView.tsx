import { ServiceFooter } from './ServiceFooter';
import { consumerProviders, type ConsumerProvider } from './authNavigation';
import './consumer.css';
type Props={splash?:boolean;apple:boolean;busy?:boolean;error?:string;onProvider?:(p:ConsumerProvider)=>void;onBrowse?:()=>void;onClose?:()=>void};
export function ConsumerAuthView({splash=false,apple,busy,error,onProvider,onBrowse,onClose}: Props) {
  return <section className={`consumer-auth ${splash?'is-splash':''}`} aria-label={splash?'샥 시작 화면':'로그인'}>
    {onClose&&<button className="consumer-auth-close" onClick={onClose} aria-label="로그인 닫기">×</button>}
    <div className="consumer-auth-content">
      <div className="consumer-auth-brand">
        <img className="consumer-auth-symbol" src="/v2/auth-symbol.png" alt=""/>
        <img className="consumer-auth-wordmark" src="/v2/auth-wordmark.png" alt="syak"/>
        <p>{splash ? <>마음에 드는 디자인,<br/>원하는 시간에</> : <>예약하려면 로그인이 필요해요<br/>로그인 후 이 샵에서 예약을 이어갈 수 있어요</>}</p>
      </div>
      {!splash&&<div className="consumer-auth-actions">
        {consumerProviders.filter(p=>p.id!=='apple'||apple).map(p=><button key={p.id} className="consumer-social" disabled={busy} onClick={()=>onProvider?.(p.id)}>
          <img src={p.icon} alt=""/>{p.label}
        </button>)}
        {error&&<p role="alert" className="consumer-auth-error">{error}</p>}
        <button className="consumer-browse" onClick={onBrowse} disabled={busy}>비회원으로 둘러보기</button>
        <ServiceFooter compact />
      </div>}
    </div>
  </section>;
}
