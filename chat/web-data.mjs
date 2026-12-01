import https from 'node:https';
import {isIP} from 'node:net';
import {createHash,randomUUID} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {addresses} from '../auth/preflight.mjs';

const sourceLimit = 3 * 1024 * 1024;
export const importBudget = 3 * 1024 * 1024;
const synthesisBase = 'http://environmental-monitoring:5173/urban-data-explorer/api/synthesis/';
const text = (v, max = 200) => typeof v === 'string' ? v.trim().slice(0,max) : '';

export function publicUrl(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.port || url.hash ||
      !url.hostname.includes('.') || isIP(url.hostname) || url.hostname.startsWith('[') ||
      [...url.searchParams.keys()].some(k => /^(?:access_token|token|api[_-]?key|signature|x-amz-.+)$/i.test(k)))
    throw Error('Use a public HTTPS download URL without credentials.');
  return url;
}

export async function readDownload(address) {
  let url = publicUrl(address);
  const signal = AbortSignal.timeout(15000);
  for (let hop=0; hop<=3; hop++) {
    const records = await addresses(url.hostname);
    const ip = records.find(r=>r.family===4) ?? records[0];
    const response = await new Promise((resolve,reject)=>{
      const request = https.get(url, {
        agent:false,signal,
        headers:{Accept:'application/geo+json, application/json, text/csv, */*;q=0.3','Accept-Encoding':'identity','User-Agent':'UrbanDataExplorer/1.0 (public geodata search)'},
        lookup:(_host,opts,cb)=>opts.all?cb(null,[ip]):cb(null,ip.address,ip.family)
      },resolve);
      request.on('error',reject);
    });
    if ([301,302,303,307,308].includes(response.statusCode) && response.headers.location) {
      response.destroy(); url=publicUrl(new URL(response.headers.location,url).href); continue;
    }
    if (response.statusCode!==200) { response.destroy(); throw Error('Download unavailable (HTTP '+response.statusCode+').'); }
    if (Number(response.headers['content-length'])>sourceLimit) {response.destroy();throw Error('Source exceeds the web import budget. Try a geographic or thematic subset.');}
    const chunks=[];let length=0;
    for await(const chunk of response) {
      length+=chunk.length;
      if(length>sourceLimit) {response.destroy();throw Error('Source exceeds the web import budget. Try a smaller subset.');}
      chunks.push(chunk);
    }
    let bytes=Buffer.concat(chunks);
    if(bytes[0]===31 && bytes[1]===139)bytes=gunzipSync(bytes,{maxOutputLength:sourceLimit});
    const body=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
    return {body,url:url.href,type:text(response.headers['content-type'])};
  }
  throw Error('Too many download redirects.');
}

async function synthesize(action,payload) {
  const res=await fetch(synthesisBase+action,{method:'POST',redirect:'error',signal:AbortSignal.timeout(16000),
    headers:{'content-type':'application/json','x-urban-import':'1'},body:JSON.stringify(payload)});
  const chunks=[];let size=0;
  for await(const chunk of res.body){
    size+=chunk.length;
    if(size>importBudget) throw Error('Transformed layer exceeds the map budget. Use a smaller subset.');
    chunks.push(chunk);
  }
  const result=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if(!res.ok)throw Error('Python transformation: '+String(result.error||res.status).slice(0,120));
  return result;
}

function dataFormat(source){
  const prefix=source.body.trimStart();
  if(/^[\[{]/.test(prefix)){
    const data=JSON.parse(prefix);
    if(data?.error || data?.exceededTransferLimit || data?.properties?.exceededTransferLimit)
      throw Error('The data service reports an error or a truncated result. Narrow the query.');
    if(data?.crs && !/(?:CRS84|(?:EPSG[^\w]*|\/)(?:0\/)?4326)$/i.test(String(data.crs.properties?.name)))
      throw Error('Choose an export in WGS84 / EPSG:4326.');
    return 'source.json';
  }
  if(!prefix || prefix.startsWith('<') || !/[,;\t|]/.test(prefix.split(/\r?\n/,1)[0]))
    throw Error('Expected a CSV, JSON or GeoJSON data file. Find the direct download link.');
  return 'source.csv';
}

export class WebData {
  constructor(read=readDownload,transform=synthesize){
    this.read=read;this.transform=transform;this.sources=new Map();this.results=new Map();
  }
  async search(query){
    const url=new URL('https://ckan.govdata.de/api/3/action/package_search');
    url.searchParams.set('q',query);url.searchParams.set('rows','8');
    const data=JSON.parse((await this.read(url.href)).body);
    if(!data.success)throw Error('Public catalog search unavailable.');
    const found=new Map();
    for(const record of data.result.results){
      const publisher=record.extras?.find(x=>x.key==='publisher_name')?.value ?? record.organization?.title;
      for(const r of record.resources){
        const address=r.download_url || r.url;
        if(typeof address!=='string' || !/csv|(?:geo)?json/i.test([r.format,r.name,address].join(' ')))continue;
        let url;try{url=publicUrl(address).href;}catch{continue;}
        if(found.has(url))continue;
        const item={title:text(record.title),resource:text(r.name),format:text(r.format,90),url,
          publisher:text(publisher),license:text(r.license||record.license_title||record.license_id),
          metadata:'https://ckan.govdata.de/dataset/'+encodeURIComponent(record.name)};
        found.set(url,item);this.results.set(url,item);
      }
    }
    while(this.results.size>96)this.results.delete(this.results.keys().next().value);
    return [...found.values()].slice(0,24);
  }
  async inspect(url,records) {
    const original=publicUrl(url).href;
    const source=await this.read(original);
    const payload={filename:dataFormat(source),text:source.body,options:records?{records}:{}};
    const info=await this.transform('inspect',payload);
    const id=randomUUID();
    if(this.sources.size>=3)this.sources.delete(this.sources.keys().next().value);
    const meta=this.results.get(original);
    this.sources.set(id,{payload,info,source:{url:source.url,publisher:meta?.publisher||'',license:meta?.license||'',metadata:meta?.metadata||''}});
    return {sourceId:id,rows:info.rows,geojson:info.geojson,records:info.records,recordChoices:info.recordChoices,
      fields:info.fields.map(f=>({key:f.key,label:f.label})),suggestions:info.suggestions,ambiguous:info.ambiguous};
  }
  async generate({sourceId,name,latitude,longitude,label,value,metricLabel,unit}) {
    const cached=this.sources.get(sourceId);
    if(!cached)throw Error('Inspect the download again before mapping it.');
    const {info,payload,source}=cached;
    const options={name,records:info.records,delimiter:info.delimiter,decimal:info.decimal,coordinatesConfirmed:true,
      latitude:latitude??info.suggestions.latitude,longitude:longitude??info.suggestions.longitude,
      label:label??info.suggestions.label,value:value??'',unit:unit??'',metricLabel:metricLabel??''};
    if(!info.geojson && (!options.latitude || !options.longitude))
      throw Error('No unambiguous WGS84 coordinates. Choose documented latitude and longitude fields or another source.');
    const generated=await this.transform('generate',{...payload,options});
    const id='web-'+createHash('sha256').update(JSON.stringify([source.url,generated.program.sha256])).digest('hex').slice(0,24);
    return {id,source,generated};
  }
}

