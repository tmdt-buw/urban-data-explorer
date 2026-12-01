import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {createChatServer} from './server.mjs';

test('every request requires the owner and the private session stays bound to its login',async()=>{
  const owner='https://pod.example/alice#me';
  const verify=async(req,url)=>{
    assert.equal(new URL(url).origin,'https://map.example');
    if(req.headers.dpop!=='valid-test-proof')throw Error();
    return req.headers['test-verified-user'];
  };
  const visits=[];
  const createRuntime=async actor=>{
    visits.push(['start',actor]);
    return {account:async()=>({connected:false,models:[]}),disconnect:async()=>{visits.push(['disconnect',actor]);},
      history:async cursor=>({lines:[{role:'user',text:cursor??'recent'}],nextCursor:null,pending:null}),
      close:async()=>{await new Promise(r=>setTimeout(r,8));visits.push(['closed',actor]);}};
  };
  const server=createChatServer({origin:'https://map.example',allowed:new Set([owner]),verify,createRuntime});
  server.listen(0,'127.0.0.1');await once(server,'listening');
  async function call(action,user=owner,thumb='first',body={},proof='valid-test-proof'){
    return fetch('http://127.0.0.1:'+server.address().port+'/urban-data-explorer/api/chat/'+action,{method:'POST',
      headers:{'content-type':'application/json','x-map-chat-authority':'map.example','test-verified-user':user,dpop:proof,
        authorization:'DPoP header.'+Buffer.from(JSON.stringify({cnf:{jkt:thumb}})).toString('base64url')+'.sig'},body:JSON.stringify(body)});
  }
  try{
    assert.equal((await call('access',owner,'first',{},'')).status,403);
    assert.equal((await call('start','https://pod.example/bob#me')).status,403);
    const start=await call('start');assert.equal(start.status,200);const {session}=await start.json();
    assert.equal((await (await call('start')).json()).session,session);
    assert.equal((await call('history','https://pod.example/bob#me','first',{session})).status,403);
    assert.equal((await call('history',owner,'second',{session})).status,410);
    assert.equal((await call('history',owner,'first',{session,cursor:123})).status,400);
    assert.equal((await (await call('history',owner,'first',{session,cursor:'older'})).json()).lines[0].text,'older');
    assert.equal((await call('poll',owner,'second',{session})).status,410);
    assert.equal((await call('poll','bob','first',{session})).status,403);
    assert.equal((await call('account',owner,'first',{session})).status,200);
    const next=(await (await call('start',owner,'second')).json()).session;
    assert.ok(next && next!==session);
    assert.deepEqual(visits,[['start',owner],['closed',owner],['start',owner]]);
    assert.equal((await call('history',owner,'first',{session:next})).status,410);
    assert.equal((await call('history',owner,'second',{session:next})).status,200);
    assert.equal((await call('end',owner,'second',{session:next})).status,200);
    assert.deepEqual(visits.slice(-2),[['disconnect',owner],['closed',owner]]);
    assert.equal((await call('account',owner,'first',{session})).status,410);
  }finally{await new Promise(resolve=>server.close(resolve));}
});


test('both configured hosts use their own public URL for login verification',async()=>{
  const origin='https://map.example',alias='https://www.map.example',actor='https://pod.example/alice#me';
  const seen=[];
  const verify=async(req,url)=>{seen.push(url);return actor;};
  const server=createChatServer({origin,aliases:[alias],allowed:new Set([actor]),verify});
  server.listen(0,'127.0.0.1');await once(server,'listening');
  const path='/urban-data-explorer/api/chat/access';
  async function access(host,browserOrigin){
    const headers={'content-type':'application/json','x-map-chat-authority':host};
    if(browserOrigin)headers.origin=browserOrigin;
    return (await fetch('http://127.0.0.1:'+server.address().port+path,{method:'POST',headers,body:'{}'})).status;
  }
  try{
    assert.equal(await access('map.example',origin),200);
    assert.equal(await access('www.map.example',alias),200);
    assert.equal(await access('www.map.example',undefined),200);
    assert.equal(await access('map.example',alias),403);
    assert.equal(await access('other.example',origin),403);
    assert.deepEqual(seen,[origin+path,alias+path,alias+path]);
  }finally{await new Promise(resolve=>server.close(resolve));}
});
