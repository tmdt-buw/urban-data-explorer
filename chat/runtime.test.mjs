import test from 'node:test';
import assert from 'node:assert/strict';
import {access,mkdir,mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {MapRuntime} from './runtime.mjs';

test('resume the saved thread before reading or continuing; return only visible messages, in time order',async t=>{
  const base=await mkdtemp(join(tmpdir(),'map-history-test-'));
  t.after(()=>rm(base,{recursive:true,force:true}));
  const saved=join(base,'owner'),first=join(base,'runtime');
  await Promise.all([mkdir(first),mkdir(saved)]);
  await writeFile(join(saved,'thread-id'),'our-thread');
  const runtime=new MapRuntime(first,saved),methods=[];
  runtime.models=[{id:'example',efforts:[]}];
  runtime.call=async(method,params)=>{
    methods.push(method);
    assert.equal(params.threadId,'our-thread');
    if(method==='thread/resume')return {thread:{id:'our-thread'}};
    if(method==='turn/start')return {turn:{id:'new-turn'}};
    assert.equal(method,'thread/turns/list');
    assert.equal(params.cursor,'older');
    const turn=id=>({id,status:'completed',items:[
      {type:'userMessage',content:[{type:'text',text:'question '+id}]},
      {type:'agentMessage',phase:'commentary',text:'intermediate'},
      {type:'mcpToolCall',result:{actions:['set_layer']}},
      {type:'agentMessage',phase:'final_answer',text:'answer '+id}
    ]});
    return {data:[turn('b'),turn('a')],nextCursor:'more'};
  };
  const page=await runtime.history('older');
  assert.deepEqual(page,{lines:[
    {role:'user',text:'question a'},{role:'assistant',text:'answer a'},
    {role:'user',text:'question b'},{role:'assistant',text:'answer b'}
  ],nextCursor:'more',pending:null});
  await runtime.ask({text:'continue',model:'example',effort:'',layers:[]});
  assert.deepEqual(methods,['thread/resume','thread/turns/list','turn/start']);
  await runtime.close();
  await assert.rejects(access(first),{code:'ENOENT'});
  assert.equal(await readFile(join(saved,'thread-id'),'utf8'),'our-thread');
});

test('an unreadable saved thread is retried and never replaced with an empty conversation',async t=>{
  const base=await mkdtemp(join(tmpdir(),'map-history-test-'));
  t.after(()=>rm(base,{recursive:true,force:true}));
  await writeFile(join(base,'thread-id'),'existing-thread');
  const runtime=new MapRuntime(base,base);
  const methods=[];
  runtime.call=async method=>{methods.push(method);throw Error('temporarily unavailable');};
  await assert.rejects(runtime.history());
  await assert.rejects(runtime.history());
  assert.deepEqual(methods,['thread/resume','thread/resume']);
  assert.equal(await readFile(join(base,'thread-id'),'utf8'),'existing-thread');
});

test('live activity follows the native turn, separates progress from answers and restores on refresh',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'map-progress-test-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const runtime=new MapRuntime(dir,dir);
  runtime.thread='thread';runtime.remembered=true;runtime.models=[{id:'example',efforts:['high']}];
  const emit=(method,params)=>runtime.receive({method,params:{threadId:'thread',turnId:'native',...params}});
  const item=(method,value)=>emit('item/'+method,{item:value});
  runtime.call=async(method,params)=>{
    if(method==='thread/turns/list')return {data:[],nextCursor:null};
    assert.equal(method,'turn/start');assert.equal(params.summary,'auto');
    emit('turn/started',{turn:{id:'native'}});
    item('started',{type:'reasoning',id:'r',summary:[],content:['private sentinel']});
    return {turn:{id:'native'}};
  };
  t.after(()=>runtime.close());
  const id=await runtime.ask({text:'Find a map',effort:'high',model:'example',layers:[]});
  emit('item/reasoning/textDelta',{itemId:'r',delta:'private sentinel'});
  emit('item/reasoning/summaryTextDelta',{itemId:'r',summaryIndex:0,delta:'Checking the data.'});
  emit('item/reasoning/summaryTextDelta',{itemId:'r',summaryIndex:1,delta:'Comparing coverage.'});
  emit('item/reasoning/summaryTextDelta',{turnId:'previous',itemId:'r',summaryIndex:0,delta:'wrong turn'});
  assert.deepEqual(runtime.turn.steps[0].notes,['Checking the data.','Comparing coverage.']);
  item('completed',{id:'r',type:'reasoning',summary:['Final public summary'],content:['private sentinel']});
  item('started',{id:'progress',type:'agentMessage',phase:'commentary',text:''});
  emit('item/agentMessage/delta',{itemId:'progress',delta:'Looking up data'});
  assert.equal(runtime.turn.text,'');
  assert.deepEqual(runtime.turn.steps.at(-1).notes,['Looking up data']);
  item('completed',{id:'progress',type:'agentMessage',phase:'commentary',text:'Looking up data.'});
  item('started',{id:'web',type:'webSearch',query:'private sentinel'});
  item('started',{id:'tool',type:'mcpToolCall',server:'urban_map',tool:'inspect_web_data',arguments:{url:'private sentinel'}});
  item('completed',{id:'web',type:'webSearch',results:['private sentinel']});
  item('completed',{id:'tool',type:'mcpToolCall',server:'urban_map',tool:'inspect_web_data',status:'failed',error:{message:'private sentinel'}});
  item('started',{id:'ignored',type:'mcpToolCall',server:'another',tool:'private sentinel'});
  const {pending}=await runtime.history();
  assert.equal(pending.id,id);assert.ok(pending.startedAt>0);
  assert.deepEqual(pending.steps.map(s=>[s.kind,s.status]),[['thinking','done'],['update','done'],['web','done'],['inspect','failed']]);
  assert.ok(!JSON.stringify(pending).includes('private sentinel'));
  item('started',{id:'answer',type:'agentMessage',phase:'final_answer',text:''});
  emit('item/agentMessage/delta',{itemId:'answer',delta:'Here is the map'});
  assert.equal(runtime.turn.text,'Here is the map');
  item('completed',{id:'answer',type:'agentMessage',phase:'final_answer',text:'Here is the map.'});
  emit('turn/completed',{turn:{id:'previous',status:'completed'}});
  assert.equal(runtime.turn.phase,'running');
  emit('turn/completed',{turn:{id:'native',status:'completed'}});
  for(let i=0;runtime.turn.phase==='saving' && i<50;i++)await new Promise(resolve=>setTimeout(resolve,5));
  assert.equal(runtime.turn.phase,'done');assert.equal(runtime.turn.text,'Here is the map.');
  assert.equal((await runtime.history()).pending,null);
});

test('activity size stays bounded and an answer without reasoning still streams',()=>{
  const runtime=new MapRuntime('/unused','/unused');
  runtime.thread='t';runtime.turn={id:'local',nativeId:'n',phase:'running',text:'',steps:[]};
  const emit=(method,params)=>runtime.receive({method,params:{threadId:'t',turnId:'n',...params}});
  for(let i=0;i<40;i++)emit('item/completed',{item:{type:'reasoning',id:'r'+i,summary:Array(8).fill('X'.repeat(2000))}});
  assert.equal(runtime.turn.steps.length,20);
  assert.deepEqual(runtime.turn.steps.at(-1).notes.map(part=>part.length),[1200,1200,1200,1200]);
  emit('item/started',{item:{type:'agentMessage',phase:null,id:'a',text:''}});
  emit('item/agentMessage/delta',{itemId:'a',delta:'Plain answer'});
  assert.equal(runtime.turn.text,'Plain answer');
});
