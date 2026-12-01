export type Point = {x:number;y:number};
type ChatView = {open?:boolean;model?:string;effort?:string;position?:Point|null};
const key = (owner:string) => 'urban-map-chat:view:'+owner;

export function readChatView(owner:string): ChatView {
  try {
    const v = JSON.parse(sessionStorage.getItem(key(owner)) || '{}');
    return {
      open:v.open===true,
      model:typeof v.model==='string'?v.model:undefined,
      effort:typeof v.effort==='string'?v.effort:undefined,
      position:Number.isFinite(v.position?.x) && Number.isFinite(v.position?.y)?v.position:null,
    };
  } catch { return {}; }
}

export function saveChatView(owner:string|null, changes:ChatView) {
  if(!owner)return;
  try { sessionStorage.setItem(key(owner),JSON.stringify({...readChatView(owner),...changes})); }
  catch { /* Chat also works when the browser disables tab storage. */ }
}

export function contain(point:Point, width:number, height:number, panelWidth:number, panelHeight:number): Point {
  const clamp = (value:number,space:number) => Math.max(0,Math.min(value,space));
  return {x:clamp(point.x,width-panelWidth),y:clamp(point.y,height-panelHeight)};
}
