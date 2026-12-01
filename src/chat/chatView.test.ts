import {strict as assert} from 'node:assert';
import test from 'node:test';
import {contain,readChatView,saveChatView} from './chatView';

test('a moved chat stays inside the map when the viewport shrinks',()=>{
  assert.deepEqual(contain({x:700,y:-30},800,600,760,500),{x:40,y:0});
  assert.deepEqual(contain({x:70,y:50},340,320,360,330),{x:0,y:0});
});

test('refresh restores only the view settings for the same WebID',t=>{
  const storage=new Map<string,string>();
  const previous=Object.getOwnPropertyDescriptor(globalThis,'sessionStorage');
  Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:{
    getItem:(key:string)=>storage.get(key)??null,
    setItem:(key:string,value:string)=>storage.set(key,value),
  }});
  t.after(()=>{
    if(previous)Object.defineProperty(globalThis,'sessionStorage',previous);
    else Reflect.deleteProperty(globalThis,'sessionStorage');
  });
  saveChatView('alice',{open:true,model:'example',effort:'high',position:{x:96,y:48}});
  saveChatView('bob',{open:false});
  assert.deepEqual(readChatView('alice'),{open:true,model:'example',effort:'high',position:{x:96,y:48}});
  assert.equal(readChatView('bob').position,null);
  saveChatView('alice',{open:false});
  assert.equal(readChatView('alice').model,'example');
  storage.set('urban-map-chat:view:alice','invalid');
  assert.deepEqual(readChatView('alice'),{});
});
