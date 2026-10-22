import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import type {SourceFile} from '../../services/catalogSources/types';
import {transformations} from '../../services/catalogSources/programs';
import {useI18n} from '../../i18n';
const filename=(url:string)=>{try{return decodeURIComponent(new URL(url).pathname.split('/').at(-1)||url);}catch{return url;}};
const safeLink=(url:string)=>{try{const u=new URL(url);return ['https:','http:'].includes(u.protocol)&&!u.username&&!u.password?url:undefined;}catch{return undefined;}};
const statusLabel={loaded:'Loaded',loading:'Loading',archive:'Archive file',unavailable:'Unavailable',invalid:'Cannot transform'};
export default function CatalogSources({files,error}:{files:SourceFile[];error?:string|null}){
 const {t}=useI18n();const [selected,setSelected]=useState<SourceFile|null>(null);const [filter,setFilter]=useState('');
 const visible=files.filter(f=>`${f.source.name} ${f.url} ${f.source.podName}`.toLowerCase().includes(filter.toLowerCase()));
 const ordered=[...visible].sort((a,b)=>(a.status==='archive'?1:0)-(b.status==='archive'?1:0)||a.source.name.localeCompare(b.source.name)||b.url.localeCompare(a.url));
 const current=selected?files.find(f=>f.id===selected.id)??selected:null;
 return <section className="catalog-sources" aria-label={t('Catalog files')}>
  <div className="catalog-sources-heading"><h2 className="sidebar-card-title">{t('Catalog files')}</h2><span>{files.length}</span></div>
  <input type="search" className="catalog-source-search" aria-label={t('Find file')} placeholder={t('Find file')} value={filter} onChange={e=>setFilter(e.target.value)}/>
  {error&&<p role="status" className="catalog-source-error">{t('Registry catalog is currently unavailable.')}</p>}
  <ul className="catalog-source-list" aria-label={t('Files included from the catalog')}>
   {ordered.map(file=><li key={file.id}><button className="catalog-source-button" onClick={()=>setSelected(file)}>
    <span className={'catalog-source-dot '+file.status} aria-hidden="true"/>
    <span className="catalog-source-label"><strong title={filename(file.source.downloadUrl&&file.url===file.source.sourceUrl?file.source.downloadUrl:file.url)}>{filename(file.source.downloadUrl&&file.url===file.source.sourceUrl?file.source.downloadUrl:file.url)}</strong>
    <span title={file.source.name}>{file.source.name}</span><small>{file.source.podName} / {t(statusLabel[file.status])}</small></span>
    <span aria-hidden="true">›</span>
   </button></li>)}
  </ul>
  {!ordered.length&&<p className="catalog-source-empty">{t(files.length?'No matching files.':'No supported sources in this registry catalog.')}</p>}
  {current&&<SourceDialog file={current} onClose={()=>setSelected(null)}/>}
 </section>;
}
function SourceDialog({file,onClose}:{file:SourceFile;onClose:()=>void}){
 const {t}=useI18n();const dialog=useRef<HTMLDialogElement>(null);const source=file.source;const program=transformations[source.adapter];
 const [tab,setTab]=useState<'dataset'|'program'>('dataset');const [programText,setProgramText]=useState<{code:string;dependencies:{name:string;code:string}[]}|null>(null);
 const [fingerprint,setFingerprint]=useState('');
 useEffect(()=>{const previous=document.activeElement as HTMLElement|null;dialog.current?.showModal();return()=>{dialog.current?.close();previous?.focus();};},[]);
 useEffect(()=>{let mounted=true;void import('../../services/catalogSources/programText').then(async({programTexts})=>{
   const text=programTexts[source.adapter];if(!mounted||!text)return;setProgramText(text);
   const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text.code));if(mounted)setFingerprint([...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,'0')).join(''));
  });return()=>{mounted=false;};},[source.adapter]);
 const link=(url:string,label?:string)=>safeLink(url)?<a href={url} target="_blank" rel="noreferrer">{label||url}</a>:<span>{label||url||'—'}</span>;
 return createPortal(<dialog ref={dialog} className="catalog-source-dialog" aria-labelledby="catalog-source-title" onCancel={e=>{e.preventDefault();onClose();}} onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();onClose();}}} onClick={e=>{if(e.target===e.currentTarget)onClose();}}>
  <div className="catalog-dialog-surface">
   <header><div><small>{t('Catalog dataset')}</small><h2 translate="no" id="catalog-source-title">{source.name}</h2></div><button autoFocus className="catalog-dialog-close" aria-label={t('Close')} onClick={onClose}>×</button></header>
   <nav className="catalog-dialog-tabs" aria-label={t('Dataset information')}>
    <button aria-pressed={tab==='dataset'} onClick={()=>setTab('dataset')}>{t('Dataset')}</button>
    <button aria-pressed={tab==='program'} onClick={()=>setTab('program')}>{t('Transformation')}</button>
   </nav>
   <div className="catalog-dialog-body">
    {tab==='dataset'?<>
     <p translate="no" className="catalog-dataset-description">{source.description||t('No description provided.')}</p>
     <dl className="catalog-source-details">
      <dt>{t('File')}</dt><dd>{link(file.url===source.sourceUrl?source.downloadUrl||file.url:file.url,filename(file.url===source.sourceUrl?source.downloadUrl||file.url:file.url))}</dd>
      <dt>{t('Status')}</dt><dd>{t(statusLabel[file.status])}</dd>
      <dt>{t('Pod')}</dt><dd>{source.podName}</dd>
      <dt>{t('Publisher')}</dt><dd>{source.publisher||'—'}</dd>
      <dt>{t('Format')}</dt><dd>{source.mediaType||'—'}</dd>
      <dt>{t('Updated')}</dt><dd>{source.modified||'—'}</dd>
      {file.count!==undefined&&<><dt>{t('Observations')}</dt><dd>{file.count.toLocaleString()}</dd></>}
      {!!source.stations?.length&&<><dt>{t('Catalog stations')}</dt><dd>{source.stations.map(station=><div key={station.id} translate="no">{station.name}: {station.lat}, {station.lon}</div>)}</dd></>}
      <dt>{t('Catalog record')}</dt><dd>{link(source.recordUrl)}</dd>
      <dt>{t('Schema / model')}</dt><dd>{source.schemaUrls.map(url=><div key={url}>{link(url)}</div>)}</dd>
     </dl>
     {(file.status==='unavailable'||file.status==='invalid')&&<p role="status" className="catalog-source-error">{t(file.status==='unavailable'?'The source could not be read. Existing Pod data and permissions were not changed.':'The file could not be mapped to the target representation. Check its format and catalog parameters.')}</p>}
    </>:<>
     <p>{t('This is the transformation executed by this app. Parameters come from the catalog.')}</p>
     <dl className="catalog-source-details"><dt>{t('Program')}</dt><dd>{source.adapter}</dd><dt>{t('Target representation')}</dt><dd>{program?.target}</dd></dl>
     <h3>{t('Catalog parameters')}</h3><pre translate="no" tabIndex={0}><code>{JSON.stringify(source.parameters,null,2)}</code></pre>
     <h3>{t('Transformation program')}</h3><pre translate="no" className="catalog-program-code" tabIndex={0}><code>{programText?.code||t('Loading')}</code></pre>
     {fingerprint&&<p className="catalog-program-hash">SHA-256: {fingerprint}</p>}
     {programText?.dependencies.map(dep=><details className="catalog-program-dependency" key={dep.name}><summary>{dep.name}</summary><pre translate="no" tabIndex={0}><code>{dep.code}</code></pre></details>)}
    </>}
   </div>
  </div>
 </dialog>,document.body);
}
