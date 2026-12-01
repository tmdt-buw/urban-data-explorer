import http from 'node:http';
import {pathToFileURL} from 'node:url';
import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import {createAuthenticator} from '../auth/auth.mjs';
import {MapRuntime} from './runtime.mjs';

const prefix='/urban-data-explorer/api/chat/';
const configuredOrigin=process.env.MAP_CHAT_ORIGIN;
const owner=process.env.MAP_CHAT_WEBID||'';
const issuer=process.env.MAP_CHAT_ISSUER||'https://solid-community-server.tmdt.info/';
const allow=new Set(owner?[owner]:[]);
const authenticate=createAuthenticator({identityHosts:[new URL(issuer).hostname,...(owner?[new URL(owner).hostname]:[])],issuers:[issuer]});
const text=z.string().min(1).max(160);
const layer=z.object({id:text,label:text,theme:text,metrics:z.array(z.object({key:text,label:text})).max(40),show:z.boolean(),
  metric:text.optional(),color:z.string().regex(/^#[0-9a-f]{6}$/i).optional(),visibility:z.number().int().min(0).max(100).optional()});
const message=z.object({text:z.string().trim().min(1).max(4000),model:text,effort:z.string().max(160),layers:z.array(layer).max(140)});
export function createChatServer({origin=new URL(configuredOrigin).origin, aliases=(process.env.MAP_CHAT_ORIGIN_ALIASES || "").split(",").map(value=>value.trim()).filter(Boolean), allowed=allow, verify=authenticate, createRuntime=actor=>MapRuntime.start(actor)}={}) {
const originsByHost=new Map();
for(const value of [origin,...aliases]){
  const url=new URL(value);
  if(value!==url.origin || !['http:','https:'].includes(url.protocol) || originsByHost.has(url.host))
    throw new Error('Invalid or duplicate map chat origin');
  originsByHost.set(url.host,url.origin);
}
const sessions=new Map();
const closing=new Map();
const activeRequests=new Set();
const routes=new Set(['access','start','account','login','history','turn','poll','end']);
function reply(res,status,value){res.writeHead(status,{'content-type':'application/json','cache-control':'no-store','x-content-type-options':'nosniff'});res.end(JSON.stringify(value));}
function retire(id){
  const s=sessions.get(id);
  if(!s)return;
  sessions.delete(id);
  const stopped=s.runtime.then(r=>r.close()).catch(()=>{});
  closing.set(s.actor,stopped);
  void stopped.then(()=>{if(closing.get(s.actor)===stopped)closing.delete(s.actor);});
  return stopped;
}
const sweep=setInterval(()=>{for(const [id,s] of sessions)if(Date.now()-s.last>15*60*1000)retire(id);},15000);
sweep.unref();

const server=http.createServer({requestTimeout:15000,headersTimeout:8000,maxHeaderSize:40000},async(req,res)=>{
  if(req.url==='/health' && req.method==='GET')return reply(res,200,{ok:true});
  const route=req.url?.startsWith(prefix)?req.url.slice(prefix.length):'';
  if(!routes.has(route)||req.method!=='POST')return reply(res,404,{error:'unavailable'});
  const requestOrigin=originsByHost.get(req.headers['x-map-chat-authority']);
  if(!allowed.size || !requestOrigin || (req.headers.origin && req.headers.origin!==requestOrigin))return reply(res,403,{error:'denied'});
  if(req.headers['content-type']?.split(';')[0]!=='application/json')return reply(res,415,{error:'format'});
  if(activeRequests.size>=12)return reply(res,429,{error:'busy'});
  activeRequests.add(req);
  try{
    let actor;
    try{actor=await verify(req,requestOrigin+prefix+route,allowed);if(!allowed.has(actor))throw Error('denied');}catch{return reply(res,req.headers.authorization?403:401,{error:'denied'});}
    let chunks=[],length=0;
    for await(const chunk of req){length+=chunk.length;if(length>98304)return reply(res,413,{error:'size'});chunks.push(chunk);}
    let body;try{body=JSON.parse(Buffer.concat(chunks).toString()||'{}');if(!body || Array.isArray(body)||typeof body!=='object')throw Error();}catch{return reply(res,400,{error:'format'});}
    if(route==='access')return reply(res,200,{allowed:true});
    // The authenticator has verified the token, proof and key binding. Bind the
    // private conversation to this Solid login as well as its random handle.
    const key=JSON.parse(Buffer.from(req.headers.authorization.split('.')[1],'base64url')).cnf.jkt;
    let id=body.session;
    if(route==='start'){
      const previous=[...sessions.entries()].find(([,s])=>s.actor===actor);
      if(previous && previous[1].key===key && !previous[1].instance?.dead){
        id=previous[0];
      }else{
        if(previous){
          const prior=previous[1];
          if(prior.locked || ['running','saving'].includes(prior.instance?.turn?.phase))return reply(res,409,{error:'busy'});
          retire(previous[0]);
        }
        if(sessions.size>=4)return reply(res,429,{error:'busy'});
        id=randomUUID();
        const s={actor,key,last:Date.now(),locked:false};
        // At most one Codex process may write an owner's history, including during a login change.
        s.runtime=Promise.resolve(closing.get(actor)).then(()=>createRuntime(actor)).then(runtime=>(s.instance=runtime));
        sessions.set(id,s);
      }
    }
    const s=sessions.get(id);
    if(!s || actor!==s.actor||key!==s.key)return reply(res,410,{error:'expired'});
    s.last=Date.now();
    if(s.locked)return reply(res,409,{error:'busy'});
    s.locked=true;
    try{
      let r;
      try{r=await s.runtime;}catch{retire(id);return reply(res,503,{error:'codex'});}
      if(r.dead){retire(id);return reply(res,410,{error:'expired'});}
      if(route==='end'){await r.disconnect();await retire(id);return reply(res,200,{ok:true});}
      if(route==='start')return reply(res,200,{session:id,...await r.account()});
      if(route==='account')return reply(res,200,await r.account());
      if(route==='login')return reply(res,200,await r.login());
      if(route==='history'){
        if(body.cursor!=null && (typeof body.cursor!=='string' || body.cursor.length>4096))return reply(res,400,{error:'format'});
        return reply(res,200,await r.history(body.cursor));
      }
      if(route==='poll'){
        if(!r.turn)return reply(res,200,{turn:null});
        const {id,nativeId,question,phase,text,actions,imports,startedAt,steps}=r.turn;
        return reply(res,200,{turn:{id,nativeId,question,phase,text,actions,imports,startedAt,steps}});
      }
      const parsed=message.safeParse(body);
      if(!parsed.success)return reply(res,400,{error:'format'});
      return reply(res,200,{turnId:await r.ask(parsed.data)});
    }finally{s.locked=false;}
  }catch(e){const code=['model','busy'].includes(e.message)?e.message:'codex';return reply(res,code==='busy'?409:code==='model'?400:502,{error:code});}
  finally{activeRequests.delete(req);}
});
server.on('close',()=>{clearInterval(sweep);for(const id of sessions.keys())retire(id);});
return server;
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href)createChatServer().listen(5182,'0.0.0.0');
