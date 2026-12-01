import {authenticatedFetch} from "../standalone/solidSession";

export async function call<T>(route:string,body:object={}):Promise<T>{
  const request=authenticatedFetch();
  const res=await request(new URL("/urban-data-explorer/api/chat/"+route,location.origin).href,{
    method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),signal:AbortSignal.timeout(24000)
  });
  if(!res.ok)throw new ChatError(res.status);return res.json();
}
export class ChatError extends Error{status:number;constructor(status:number){super("Map chat "+status);this.status=status;}}
