import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {InMemoryTransport} from '@modelcontextprotocol/sdk/inMemory.js';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {mapTools} from './tools.mjs';
test('a map conversation searches its supplied catalog and validates layer styling',async()=>{
  const dir=await mkdtemp('/tmp/urban-map-tools-');
  const file=dir+'/view.json';
  await writeFile(file,JSON.stringify({layers:[{id:'cycleways',label:'Radwege',theme:'map',metrics:[{key:'geometry',label:'Route'}],show:false}],actions:[]}));
  const server=mapTools(dir),client=new Client({name:'test',version:'1'});
  const [a,b]=InMemoryTransport.createLinkedPair();
  try{
    await Promise.all([server.connect(a),client.connect(b)]);
    const call=(name,args)=>client.callTool({name,arguments:args});
    const search=await call('list_layers',{query:'Radweg'});
    assert.equal(JSON.parse(search.content[0].text)[0].id,'cycleways');
    for(const args of [{id:'other'},{id:'cycleways',metric:'rain'},{id:'cycleways',visibility:-5}]){
      assert.equal((await call('set_layer',args)).isError,true);
    }
    await call('set_layer',{id:'cycleways',show:true,color:'#1188cc',visibility:35});
    assert.deepEqual(JSON.parse(await readFile(file)).actions,[{id:'cycleways',show:true,color:'#1188cc',visibility:35}]);
  }finally{await client.close();await server.close();await rm(dir,{recursive:true,force:true});}
});
