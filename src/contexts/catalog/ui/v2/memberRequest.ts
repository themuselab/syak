import { authRequest } from '../../../../shared/auth/session';
import type { MemberRequest } from './useMemberData';
export const memberRequest:MemberRequest=<T>(path:string,body?:object)=>authRequest<T>(path,{
  method:body?'PATCH':'GET',headers:body?{'Content-Type':'application/json'}:undefined,body:body?JSON.stringify(body):undefined,
});
