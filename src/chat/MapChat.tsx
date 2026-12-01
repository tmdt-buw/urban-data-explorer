import {useCallback,useEffect,useId,useLayoutEffect,useRef,useState} from "react";
import type {Account,ActivityStep,ChatLayer,LayerChange,Turn,WebLayerImport} from "./types";
import {call,ChatError} from "./session";
import {bridge,identity,signOutEvent} from "../standalone/solidSession";
import {readChatView,saveChatView} from "./chatView";
import {useChatDrag} from "./useChatDrag";
import Thinking from "./Thinking";
import Icon from "../explorer/Icon";
import "./chat.css";

type Props={de:boolean;layers:ChatLayer[];onChange:(a:LayerChange[],imports?:WebLayerImport[])=>void};
type Line={role:"user"|"assistant";text:string};
type PendingReply={id:string;question:string;text:string;startedAt:number;steps:ActivityStep[]};
type HistoryPage={lines:Line[];nextCursor:string|null;pending:({id:string;question:string}&Partial<PendingReply>)|null};
type ChatSession=Account & {session:string};
const empty:Account={connected:false,models:[]};
export default function MapChat({de,layers,onChange}:Props){
  const t=(g:string,e:string)=>de?g:e;
  const title=t("Datenassistent","Data assistant"),dialogId=useId();
  const [owner,setOwner]=useState<string|null>(null);
  const [open,setOpen]=useState(false),[session,setSession]=useState(""),[account,setAccount]=useState<Account>(empty);
  const [challenge,setChallenge]=useState<{url:string;code:string}|null>(null);
  const [model,setModel]=useState(""),[effort,setEffort]=useState(""),[draft,setDraft]=useState("");
  const [lines,setLines]=useState<Line[]>([]),[reply,setReply]=useState<PendingReply|null>(null);
  const turn=reply?.id??"", question=reply?.question??"";
  const [cursor,setCursor]=useState<string|null>(null),[retry,setRetry]=useState(0);
  const [historyReady,setHistoryReady]=useState(false),[historyError,setHistoryError]=useState(false);
  const [busy,setBusy]=useState(false),[error,setError]=useState("");
  const version=useRef(0),lastIdentity=useRef<string|null>(null),apply=useRef(onChange),panel=useRef<HTMLElement>(null),toggle=useRef<HTMLButtonElement>(null);
  const history=useRef<HTMLDivElement>(null),lastTurn=useRef("");
  const starting=useRef<Promise<ChatSession>|null>(null),ownTurn=useRef("");
  const olderPosition=useRef<{height:number;top:number}|null>(null);
  const followEnd=useRef(true);
  const drag=useChatDrag(panel,owner,open);
  const closePanel=useCallback(()=>{
    saveChatView(owner,{open:false});setOpen(false);toggle.current?.focus();
  },[owner]);
  apply.current=onChange;
  const clear=useCallback(()=>{
    ++version.current;lastTurn.current="";ownTurn.current="";starting.current=null;olderPosition.current=null;
    setSession("");setAccount(empty);setChallenge(null);setCursor(null);setHistoryReady(false);setHistoryError(false);
    followEnd.current=true;setLines([]);setReply(null);setDraft("");setBusy(false);setError("");setModel("");setEffort("");
  },[]);
  const problem=useCallback((e:unknown)=>{
    if(e instanceof ChatError && [401,403,410].includes(e.status)){
      clear();
      if(e.status===403){setOwner(null);setOpen(false);}
      if(e.status===401){lastIdentity.current=null;setOwner(null);setOpen(false);}
      setError(e.status===410?"expired":"auth");return;
    }
    setError(e instanceof ChatError && [409,429].includes(e.status)?"busy":"failed");
  },[clear]);
  useEffect(()=>{
    let alive=true,authGeneration=0;
    async function observe(id:string|null){
      const generation=++authGeneration;
      if(lastIdentity.current!==id){clear();setOpen(false);lastIdentity.current=id;setOwner(null);}
      if(!id)return;
      try{
        await call("access");
        if(alive && generation===authGeneration){setOwner(id);if(readChatView(id).open)setOpen(true);}
      }catch(e){if(alive && generation===authGeneration)problem(e);}
    }
    const reset=()=>{void observe(null);};
    window.addEventListener(signOutEvent,reset);
    let off:(()=>void)|undefined;
    fetch("/urban-data-explorer/api/chat/config").then(r=>r.json()).then(async c=>{
      if(!alive||!c.enabled)return;
      off=bridge()?.subscribe(s=>{if(alive)void observe(s.isLoggedIn?s.webId:null);});
      const id=await identity();if(alive)void observe(id);
    }).catch(()=>{});
    return ()=>{alive=false;off?.();window.removeEventListener(signOutEvent,reset);};
  },[clear,problem]);
  useEffect(()=>{
    if(!open)return;
    panel.current?.focus();
    const esc=(e:KeyboardEvent)=>{if(e.key==="Escape")closePanel();};
    window.addEventListener("keydown",esc);return()=>window.removeEventListener("keydown",esc);
  },[open,closePanel]);
  useLayoutEffect(()=>{
    const area=history.current;
    if(!area)return;
    const old=olderPosition.current;
    if(old)area.scrollTop=old.top+area.scrollHeight-old.height;
    else if(followEnd.current)area.scrollTop=area.scrollHeight;
    olderPosition.current=null;
  },[lines,reply,open]);
  const acceptAccount=useCallback((a:Account)=>{
    setAccount(a);
    if(a.connected){
      setChallenge(null);
      const saved=owner?readChatView(owner):{};
      const selected=a.models.find(m=>m.id===saved.model)??a.models.find(m=>m.default)??a.models[0];
      setModel(selected?.id??"");
      setEffort(saved.effort && selected?.efforts.includes(saved.effort)?saved.effort:selected?.effort??"");
    }else if(a.challenge){
      setChallenge(old=>old?.code===a.challenge?.code && old?.url===a.challenge?.url?old:a.challenge??null);
    }
  },[owner]);
  useEffect(()=>{
    if(!open || !owner || session)return;
    let alive=true;
    const generation=version.current,valid=()=>alive && version.current===generation;
    const request=starting.current ??= call<ChatSession>("start");
    setBusy(true);setError("");
    request.then(a=>{if(valid()){setBusy(false);acceptAccount(a);setSession(a.session);}})
      .catch(e=>{if(valid()){setBusy(false);problem(e);}})
      .finally(()=>{if(starting.current===request)starting.current=null;});
    return ()=>{alive=false;};
  },[open,owner,session,retry,acceptAccount,problem]);
  useEffect(()=>{
    if(!open || !session || historyReady)return;
    let alive=true;
    const generation=version.current;
    setHistoryError(false);
    call<HistoryPage>("history",{session}).then(page=>{
      if(!alive || version.current!==generation)return;
      const pending=page.pending;
      setLines(page.lines);
      setCursor(page.nextCursor);setHistoryReady(true);
      if(pending)setReply({id:pending.id,question:pending.question,startedAt:pending.startedAt??Date.now(),
        text:pending.text??"",steps:pending.steps??[]});
    }).catch(e=>{
      if(alive && version.current===generation){setHistoryError(true);problem(e);}
    });
    return ()=>{alive=false;};
  },[open,session,historyReady,account.connected,retry,problem]);
  useEffect(()=>{
    if(!session || (!challenge && !turn))return;
    let stopped=false;let timer:ReturnType<typeof setTimeout>;
    async function poll(){
      try{
        if(challenge){const a=await call<Account>("account",{session});if(stopped)return;acceptAccount(a);
          if(a.loginFailed){setChallenge(null);setError("login");return;}}
        else{
          const r=await call<{turn:Turn|null}>("poll",{session});if(stopped)return;
          const v=r.turn;
          if(v?.id===turn){
            setError(previous=>previous==="failed" || previous==="busy"?"":previous);
            if(v.phase==="done" && lastTurn.current!==turn){lastTurn.current=turn;
              if(ownTurn.current===turn)apply.current(v.actions,v.imports);
              setLines(l=>[...l,{role:"user",text:question},{role:"assistant",text:v.text}]);setReply(null);return;}
            if(v.phase==="error"){setLines(l=>[...l,{role:"user",text:question}]);setError("turn");setReply(null);return;}
            setReply(previous=>previous?.id===turn?{...previous,text:v.text,startedAt:v.startedAt??previous.startedAt,
              steps:v.steps??previous.steps}:previous);
          }else{setReply(null);setHistoryReady(false);return;}
        }
      }catch(e){if(stopped)return;problem(e);if(e instanceof ChatError && [401,403,410].includes(e.status))return;}
      if(!stopped)timer=setTimeout(poll,challenge?2300:900);
    }
    void poll();return()=>{stopped=true;clearTimeout(timer);};
  },[session,challenge,turn,question,problem,acceptAccount]);
  // A bridge logout erases the UI immediately. Standalone expiry is also checked
  // before any further map action through the authenticated status route.
  useEffect(()=>{
    if(!owner)return;
    let live=true;
    const timer=setInterval(()=>{void call("access").catch(e=>{if(live)problem(e);});},30000);
    return()=>{live=false;clearInterval(timer);};
  },[open,owner,problem]);
  async function run(action:(valid:()=>boolean)=>Promise<void>){
    if(busy)return;const n=version.current;const valid=()=>n===version.current;setBusy(true);setError("");
    try{await action(valid);}catch(e){if(valid())problem(e);}finally{if(valid())setBusy(false);}
  }
  const connect=()=>run(async valid=>{
    if(!session){setRetry(n=>n+1);return;}
    const c=await call<{url:string;code:string}>("login",{session});if(valid())setChallenge(c);
  });
  const earlier=()=>run(async valid=>{
    if(!cursor)return;
    const page=await call<HistoryPage>("history",{session,cursor});
    if(!valid())return;
    const area=history.current;
    if(area)olderPosition.current={height:area.scrollHeight,top:area.scrollTop};
    setLines(current=>[...page.lines,...current]);setCursor(page.nextCursor);
  });
  const send=()=>run(async valid=>{
    const text=draft.trim();if(!text || reply)return;
    followEnd.current=true;setDraft("");
    setReply({id:"",question:text,text:"",startedAt:Date.now(),steps:[]});
    try{
      const r=await call<{turnId:string}>("turn",{session,text,model,effort,layers});
      if(valid()){ownTurn.current=r.turnId;setReply(previous=>previous?{...previous,id:r.turnId}:null);}
    }catch(e){
      if(valid()){setReply(null);setDraft(current=>current||text);}
      throw e;
    }
  });
  const disconnect=()=>run(async valid=>{
    if(session)await call("end",{session});
    if(valid()){closePanel();clear();}
  });
  if(!owner)return null;
  async function togglePanel(){
    if(open){closePanel();return;}
    if(owner){
      const generation=version.current;
      try{
        await call("access");
        if(session && !turn && !challenge && !busy){
          const current=await call<Account>("account",{session});
          if(generation!==version.current)return;
          acceptAccount(current);setHistoryReady(false);
        }
      }catch(e){
        if(generation!==version.current)return;
        problem(e);
        if(e instanceof ChatError && e.status===410){saveChatView(owner,{open:true});setOpen(true);}
        return;
      }
      if(generation!==version.current)return;
    }
    saveChatView(owner,{open:true});setOpen(true);
  }
  const selected=account.models.find(m=>m.id===model);
  const errors:Record<string,string>={expired:t("Die Chatsitzung ist abgelaufen. Bitte erneut verbinden.","Your chat session expired. Reconnect to continue."),
    failed:t("Der Chatdienst ist gerade nicht erreichbar. Bitte erneut versuchen.","The chat service is unavailable. Please try again."),
    busy:t("Es sind bereits Chats geöffnet. Bitte kurz warten.","There are active chats. Please try again shortly."),
    auth:t("Bitte melde dich mit Solid an.","Please sign in with Solid."),login:t("Die Anmeldung wurde nicht abgeschlossen.","Sign-in did not complete."),
    turn:t("Codex konnte die Anfrage nicht abschließen.","Codex could not finish the request.")};
  const sendDisabled = busy || !historyReady || !!reply || !draft.trim() || !model;
  const reconnecting=!!turn && (error==="failed" || error==="busy");
  const effortLabels: Record<string, string> = {
    minimal: t("Minimal", "Minimal"), low: t("Niedrig", "Low"), medium: t("Mittel", "Medium"),
    high: t("Hoch", "High"), xhigh: t("Sehr hoch", "Extra high"), max: t("Maximal", "Max"),
  };
  return <>
    <button ref={toggle} type="button" className="map-chat-toggle" aria-haspopup="dialog"
      aria-controls={open?dialogId:undefined} aria-expanded={open} onClick={() => void togglePanel()}>
      <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5 9.2 9.2 0 0 1-4-.9L3 21l1.8-5.3a8.5 8.5 0 1 1 16.2-4.2Z"/>
      </svg><span>{title}</span>
    </button>
    {open && <section id={dialogId} ref={panel} style={drag.style} tabIndex={-1} role="dialog" aria-label={title}
      className={account.connected ? "map-chat is-connected" : "map-chat"}>
      <header className="map-chat-heading">
        <button type="button" className="map-chat-drag" {...drag.handle}
          aria-label={t("Chatfenster verschieben","Move chat window")}
          title={t("Verschieben durch Ziehen oder mit den Pfeiltasten","Drag or use the arrow keys to move")}>
          <span className="map-chat-emblem"><Icon name="chat"/></span><strong>{title}</strong>
        </button>
        {account.connected && <button type="button" className="map-chat-signout" onClick={disconnect} disabled={busy || !!turn}>
          {t("Codex trennen","Disconnect Codex")}
        </button>}
        <button type="button" className="map-chat-close" aria-label={t("Schließen","Close")} onClick={closePanel}>
          <Icon name="close"/>
        </button>
      </header>
      <div className="map-chat-history" ref={history} role="log" aria-label={t("Chatverlauf","Chat history")} aria-live="polite"
        onScroll={event=>{const area=event.currentTarget;followEnd.current=area.scrollHeight-area.scrollTop-area.clientHeight<48;}}>
        {cursor && <button className="map-chat-earlier" type="button" onClick={earlier} disabled={busy}>
          {t("Frühere Nachrichten","Earlier messages")}
        </button>}
        {lines.map((line, i) => <p key={i} className={"map-chat-line " + line.role}>{line.text}</p>)}
        {reply && <>
          <p className="map-chat-line user">{reply.question}</p>
          <Thinking de={de} startedAt={reply.startedAt} steps={reply.steps} writing={!!reply.text}
            sending={!reply.id} reconnecting={reconnecting}/>
          {reply.text && <p className="map-chat-line assistant">{reply.text}</p>}
        </>}
        {!session ? <div className="map-chat-welcome">{error
          ? <button type="button" disabled={busy} onClick={()=>setRetry(n=>n+1)}>{t("Erneut versuchen","Retry")}</button>
          : <p role="status">{t("Chat wird geöffnet …","Opening chat…")}</p>}</div> : !account.connected ? <div className="map-chat-welcome">
          <p>{challenge
            ? t("Gib diesen Code auf der OpenAI-Anmeldeseite ein.","Enter this code on the OpenAI sign-in page.")
            : t("Verbinde dein ChatGPT-Konto für deinen privaten Kartenchat.","Connect your ChatGPT account for your private map chat.")}</p>
          {challenge ? <>
            <code>{challenge.code}</code>
            <a target="_blank" rel="noopener noreferrer" href={challenge.url}>{t("Bei OpenAI anmelden","Sign in with OpenAI")}</a>
          </> : <button type="button" disabled={busy} onClick={connect}>{t("Mit Codex verbinden","Connect to Codex")}</button>}
        </div> : historyReady && !lines.length && !reply && <p className="map-chat-hint">{t("Was möchtest du auf der Karte sehen?","What would you like to see on the map?")}</p>}
        {historyError && <p role="alert">{t("Der Verlauf konnte nicht geladen werden.","Could not load the conversation.")}{" "}
          <button type="button" onClick={()=>{setError("");setRetry(n=>n+1);}}>{t("Erneut versuchen","Retry")}</button></p>}
        {error && !historyError && !reconnecting && <p role="alert">{errors[error]}</p>}
      </div>
      {account.connected && <form className="map-chat-composer" onSubmit={event => {
        event.preventDefault();
        if (!sendDisabled) void send();
      }}>
        <textarea aria-label={t("Nachricht","Message")} placeholder={t("Nachricht an die Karte …","Message the map…")}
          maxLength={4000} rows={2} value={draft} onChange={event => setDraft(event.target.value)}
          onKeyDown={event => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              if (!sendDisabled) void send();
            }
          }}/>
        <div className="map-chat-toolbar">
          <div className="map-chat-pick model">
            <select aria-label={t("Modell","Model")} title={t("Modell","Model")} value={model} disabled={!!turn}
              onChange={event => {
                const next = event.target.value;
                const nextEffort=account.models.find(m=>m.id===next)?.effort??"";
                setModel(next);setEffort(nextEffort);saveChatView(owner,{model:next,effort:nextEffort});
              }}>
              {account.models.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
            </select>
          </div>
          {!!selected?.efforts.length && <div className="map-chat-pick effort">
            <select aria-label={t("Denkstufe","Reasoning")} title={t("Denkstufe","Reasoning")} value={effort} disabled={!!turn}
              onChange={event => {setEffort(event.target.value);saveChatView(owner,{effort:event.target.value});}}>
              {selected.efforts.map(level => <option key={level} value={level}>{effortLabels[level] ?? level}</option>)}
            </select>
          </div>}
          <button className="map-chat-send" type="submit" disabled={sendDisabled} aria-label={t("Senden","Send")} title={t("Senden","Send")}>
            <Icon name="send"/>
          </button>
        </div>
      </form>}
    </section>}
  </>;
}
