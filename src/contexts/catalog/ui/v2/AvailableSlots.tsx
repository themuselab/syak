import { useShopAvailability } from '../hooks/useShopAvailability';
import './available-slots.css';

export function AvailableSlots({ shopId }: { shopId:string }){
  const {slots,loading,failed}=useShopAvailability(shopId);
  if(loading||failed||!slots[0].length)return null;
  return <small className="v2-primary-text">오늘 빈자리 {slots[0].length}개</small>;
}
