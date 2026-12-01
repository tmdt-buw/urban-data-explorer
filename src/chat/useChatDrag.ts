import {useLayoutEffect,useRef,useState} from 'react';
import type {CSSProperties,KeyboardEvent,PointerEvent,RefObject} from 'react';
import {contain,readChatView,saveChatView} from './chatView';
import type {Point} from './chatView';

export function useChatDrag(ref:RefObject<HTMLElement|null>,owner:string|null,open:boolean) {
  const [position,setPosition]=useState<Point|null>(null);
  const gesture=useRef<{id:number;x:number;y:number;left:number;top:number;end:Point}|null>(null);

  useLayoutEffect(()=>{
    const panel=ref.current, map=panel?.offsetParent;
    if(!open || !owner || !panel || !(map instanceof HTMLElement))return;
    const clamp=(p:Point)=>contain(p,map.clientWidth,map.clientHeight,panel.offsetWidth,panel.offsetHeight);
    const saved=readChatView(owner).position;
    setPosition(saved?clamp(saved):null);
    const observer=new ResizeObserver(()=>setPosition(p=>{
      if(!p)return null;
      const next=clamp(p);
      return next.x===p.x && next.y===p.y?p:next;
    }));
    observer.observe(map);observer.observe(panel);
    return ()=>{observer.disconnect();gesture.current=null;};
  },[open,owner,ref]);

  function pointerDown(e:PointerEvent<HTMLButtonElement>){
    const panel=ref.current;
    if(!panel || !e.isPrimary || e.button!==0)return;
    const {offsetLeft:left,offsetTop:top}=panel;
    gesture.current={id:e.pointerId,x:e.clientX,y:e.clientY,left,top,end:{x:left,y:top}};
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function pointerMove(e:PointerEvent<HTMLButtonElement>){
    const g=gesture.current,panel=ref.current,map=panel?.offsetParent;
    if(!g || g.id!==e.pointerId || !panel || !(map instanceof HTMLElement))return;
    const bounds=map.getBoundingClientRect();
    const point=contain({x:g.left+(e.clientX-g.x)*map.offsetWidth/bounds.width,
      y:g.top+(e.clientY-g.y)*map.offsetHeight/bounds.height},
      map.clientWidth,map.clientHeight,panel.offsetWidth,panel.offsetHeight);
    g.end=point;setPosition(point);
  }
  function pointerEnd(e:PointerEvent<HTMLButtonElement>){
    const g=gesture.current;
    if(!g || g.id!==e.pointerId)return;
    gesture.current=null;
    if(g.end.x!==g.left || g.end.y!==g.top)saveChatView(owner,{position:g.end});
  }
  function keyDown(e:KeyboardEvent<HTMLButtonElement>){
    const panel=ref.current,map=panel?.offsetParent;
    if(!panel || !(map instanceof HTMLElement))return;
    const increments:Record<string,Point>={ArrowLeft:{x:-1,y:0},ArrowRight:{x:1,y:0},ArrowUp:{x:0,y:-1},ArrowDown:{x:0,y:1}};
    if(e.key!=='Home' && !increments[e.key])return;
    e.preventDefault();e.stopPropagation();
    const step=e.shiftKey?48:16,delta=increments[e.key];
    const next=e.key==='Home'?null:contain({x:panel.offsetLeft+delta.x*step,y:panel.offsetTop+delta.y*step},
      map.clientWidth,map.clientHeight,panel.offsetWidth,panel.offsetHeight);
    setPosition(next);saveChatView(owner,{position:next});
  }
  const style:CSSProperties|undefined=position?{left:position.x,top:position.y,right:'auto',bottom:'auto'}:undefined;
  return {style,handle:{onPointerDown:pointerDown,onPointerMove:pointerMove,onPointerUp:pointerEnd,
    onPointerCancel:pointerEnd,onLostPointerCapture:pointerEnd,onKeyDown:keyDown}};
}
