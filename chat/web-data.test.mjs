import test from 'node:test';
import assert from 'node:assert/strict';
import {WebData,publicUrl} from './web-data.mjs';

test('GovData lookup preserves resource provenance and the inspected input is reused',async()=>{
  const url='https://public.example/stations.csv';
  const body='latitude,longitude,name\n51.23,7.1,Station';
  let reads=0;
  const read=async href=>{
    if(href.startsWith('https://ckan.govdata.de/')){
      assert.equal(new URL(href).searchParams.get('q'),'Stationen Wuppertal');
      return {body:JSON.stringify({success:true,result:{results:[{name:'stations',title:'Stations',extras:[{key:'publisher_name',value:'City'}],resources:[{name:'Station map',format:'CSV',url,license:'CC BY'}]}]}})};
    }
    assert.equal(href,url);reads++;return {url,body};
  };
  const transform=async(action,payload)=>{
    assert.equal(payload.text,body);
    if(action==='inspect')return {geojson:false,records:[],delimiter:',',decimal:'.',fields:[],suggestions:{latitude:'["latitude"]',longitude:'["longitude"]'},rows:1};
    assert.equal(payload.options.latitude,'["latitude"]');assert.equal(payload.options.longitude,'["longitude"]');
    return {program:{sha256:'canonical-plan'}};
  };
  const web=new WebData(read,transform);
  const [found]=await web.search('Stationen Wuppertal');
  const info=await web.inspect(found.url);
  const imported=await web.generate({sourceId:info.sourceId,name:'Stations'});
  assert.equal(reads,1);assert.equal(imported.source.license,'CC BY');assert.equal(imported.source.publisher,'City');
  assert.match(imported.id,/^web-[0-9a-f]{24}$/);
});
test('unsupported files, projected geometries and tables without coordinates are rejected',async()=>{
  const url='https://public.example/data';
  for(const body of ['<html></html>',JSON.stringify({type:'FeatureCollection',crs:{properties:{name:'EPSG:25832'}}}),JSON.stringify({exceededTransferLimit:true})]){
    const web=new WebData(async()=>({url,body}),()=>assert.fail('invalid source reached synthesis'));
    await assert.rejects(web.inspect(url));
  }
  const web=new WebData(async()=>({url,body:'name,number\nLibrary,12'}),async()=>({geojson:false,rows:1,fields:[],suggestions:{}}));
  await assert.rejects(web.generate({sourceId:(await web.inspect(url)).sourceId,name:'Places'}),/coordinates/);
  assert.throws(()=>publicUrl('http://public.example/a.csv'));assert.throws(()=>publicUrl('https://user:password@public.example/a.csv'));
});

