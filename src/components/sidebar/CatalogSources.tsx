import {useEffect,useMemo,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {icon} from '@fortawesome/fontawesome-svg-core';
import {faDatabase,faMagnifyingGlass,faFolder,faChevronRight,faFileCode,faCode,faArrowRight,faArrowUpRightFromSquare,faCircleCheck,faTriangleExclamation,faClock,faLayerGroup,faXmark} from '@fortawesome/free-solid-svg-icons';
import type {SourceFile} from '../../services/catalogSources/types';
import {groupCatalogDatasets,isCurrentFile,sourceFileUrl} from '../../services/catalogSources/catalogDatasets';
import type {CatalogDataset,CatalogDatasetStatus} from '../../services/catalogSources/catalogDatasets';
import {transformations} from '../../services/catalogSources/programs';
import {useI18n} from '../../i18n';
const glyphs={dataset:faDatabase,search:faMagnifyingGlass,pod:faFolder,chevron:faChevronRight,file:faFileCode,code:faCode,arrow:faArrowRight,external:faArrowUpRightFromSquare,check:faCircleCheck,warning:faTriangleExclamation,clock:faClock,layers:faLayerGroup,close:faXmark};
const glyphHtml=Object.fromEntries(Object.entries(glyphs).map(([name,definition])=>[name,icon(definition).html.join('')]));
function Glyph({name}:{name:keyof typeof glyphs}){return <span className="catalog-glyph" aria-hidden="true" dangerouslySetInnerHTML={{__html:glyphHtml[name]}}/>;}
function StatusBadge({status}:{status:CatalogDatasetStatus}){const {t}=useI18n();return <span className={'catalog-state '+status}><Glyph name={status==='loaded'?'check':status==='loading'||status==='archive'?'clock':'warning'}/>{t(statusLabel[status])}</span>;}
const filename=(url:string)=>{try{return decodeURIComponent(new URL(url).pathname.split('/').at(-1)||url);}catch{return url;}};
const safeLink=(url:string)=>{try{const u=new URL(url);return ['https:','http:'].includes(u.protocol)&&!u.username&&!u.password?url:undefined;}catch{return undefined;}};
const statusLabel={loaded:'Loaded',loading:'Loading',archive:'Archive file',unavailable:'Unavailable',invalid:'Cannot transform',partial:'Partially available'};
export default function CatalogSources({files,error}:{files:SourceFile[];error?:string|null}){
 const {t,language}=useI18n();const [selected,setSelected]=useState<string|null>(null);const [filter,setFilter]=useState('');
 const datasets=useMemo(()=>groupCatalogDatasets(files),[files]);
 const visible=datasets.filter(({file:{source}})=>`${source.name} ${source.description} ${source.podName}`.toLowerCase().includes(filter.trim().toLowerCase()));
 const ordered=[...visible].sort((a,b)=>a.file.source.name.localeCompare(b.file.source.name)||a.id.localeCompare(b.id));
 const current=datasets.find(dataset=>dataset.id===selected);
 return <section className="catalog-sources" aria-label={t('Catalog datasets')}>
  <div className="catalog-sources-heading"><h2 className="sidebar-card-title">{t('Catalog datasets')}</h2><span>{datasets.length}</span></div>
  <label className="catalog-search-field"><Glyph name="search"/><input type="search" className="catalog-source-search" aria-label={t('Find dataset')} placeholder={t('Find dataset')} value={filter} onChange={e=>setFilter(e.target.value)}/></label>
  {error&&<p role="status" className="catalog-source-error">{t('Registry catalog is currently unavailable.')}</p>}
  <ul className="catalog-source-list" aria-label={t('Datasets included from the catalog')}>
   {ordered.map(dataset=><li key={dataset.id}><button className="catalog-source-button catalog-dataset-card" aria-haspopup="dialog" onClick={()=>setSelected(dataset.id)}>
    <span className="catalog-symbol"><Glyph name="dataset"/></span>
    <span className="catalog-card-main"><strong translate="no" title={dataset.file.source.name}>{dataset.file.source.name}</strong><span className="catalog-card-description" translate="no">{dataset.file.source.description||t('No description provided.')}</span></span>
    <span className="catalog-card-chevron"><Glyph name="chevron"/></span>
    <span className="catalog-card-meta"><StatusBadge status={dataset.status}/><span className="catalog-pod-label"><Glyph name="pod"/><span translate="no">{dataset.file.source.podName}</span></span></span>
    <span className="catalog-card-formats"><span translate="no">{dataset.file.source.mediaType||'—'}</span><span>{t('Files')}: {dataset.files.length.toLocaleString(language==='de'?'de-DE':'en-GB')}</span></span>
   </button></li>)}
  </ul>
  {!ordered.length&&<p className="catalog-source-empty">{t(datasets.length?'No matching datasets.':'No catalog datasets for this map view.')}</p>}
  {current&&<SourceDialog key={current.id} dataset={current} onClose={()=>setSelected(null)}/>}
 </section>;
}
function SourceDialog({dataset,onClose}:{dataset:CatalogDataset;onClose:()=>void}){
 const {t,language}=useI18n();const dialog=useRef<HTMLDialogElement>(null);
 const [fileId,setFileId]=useState(dataset.file.id);const [filesOpen,setFilesOpen]=useState(false);const [fileQuery,setFileQuery]=useState('');const [fileLimit,setFileLimit]=useState(50);
 const file=dataset.files.find(entry=>entry.id===fileId)||dataset.file;const source=file.source;const program=transformations[source.adapter];
 const matchingFiles=dataset.files.filter(entry=>`${sourceFileUrl(entry)} ${entry.source.mediaType}`.toLowerCase().includes(fileQuery.trim().toLowerCase()));
 const [tab,setTab]=useState<'dataset'|'program'>('dataset');const [programText,setProgramText]=useState<{code:string;dependencies:{name:string;code:string}[]}|null>(null);
 const [fingerprint,setFingerprint]=useState('');
 useEffect(()=>{const previous=document.activeElement as HTMLElement|null;dialog.current?.showModal();return()=>{dialog.current?.close();previous?.focus();};},[]);
 useEffect(()=>{let mounted=true;setProgramText(null);setFingerprint('');void import('../../services/catalogSources/programText').then(async({programTexts})=>{
   const text=programTexts[source.adapter];if(!mounted||!text)return;setProgramText(text);
   const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text.code));if(mounted)setFingerprint([...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,'0')).join(''));
  });return()=>{mounted=false;};},[source.adapter]);
 const link=(url:string,label?:string)=>safeLink(url)?<a href={url} target="_blank" rel="noreferrer">{label||url}<Glyph name="external"/></a>:<span>{label||url||'—'}</span>;
 return createPortal(<dialog ref={dialog} className="catalog-source-dialog" aria-labelledby="catalog-source-title" onCancel={e=>{e.preventDefault();onClose();}} onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();onClose();}}} onClick={e=>{if(e.target===e.currentTarget)onClose();}}>
  <div className="catalog-dialog-surface">
   <header><span className="catalog-symbol catalog-dialog-symbol"><Glyph name="dataset"/></span><div className="catalog-dialog-heading"><small>{t('Catalog dataset')}</small><h2 translate="no" id="catalog-source-title">{source.name}</h2><div className="catalog-dialog-meta"><StatusBadge status={dataset.status}/><span className="catalog-pod-label"><Glyph name="pod"/><span translate="no">{source.podName}</span></span><span>{t('Files')}: {dataset.files.length.toLocaleString(language==='de'?'de-DE':'en-GB')}</span></div></div><button autoFocus className="catalog-dialog-close" aria-label={t('Close')} onClick={onClose}><Glyph name="close"/></button></header>
   <nav className="catalog-dialog-tabs" aria-label={t('Dataset information')}>
    <button aria-pressed={tab==='dataset'} onClick={()=>setTab('dataset')}><Glyph name="dataset"/>{t('Dataset')}</button>
    <button aria-pressed={tab==='program'} onClick={()=>setTab('program')}><Glyph name="code"/>{t('Transformation')}</button>
   </nav>
   <div className="catalog-dialog-body">
    {tab==='dataset'?<>
     <section className="catalog-detail-section"><h3>{t('Description')}</h3><p translate="no" className="catalog-dataset-description">{source.description||t('No description provided.')}</p></section>
     <section className="catalog-selected-file"><span className="catalog-symbol"><Glyph name="file"/></span><div><h3>{t('Selected file')}</h3><div translate="no">{link(sourceFileUrl(file),filename(sourceFileUrl(file)))}</div><div className="catalog-file-meta"><span translate="no">{source.mediaType||'—'}</span><StatusBadge status={file.status}/></div></div></section>
     <details className="catalog-dataset-files" open={filesOpen} onToggle={event=>setFilesOpen(event.currentTarget.open)}>
      <summary><Glyph name="layers"/>{t('Files and history')} <span>{dataset.files.length.toLocaleString(language==='de'?'de-DE':'en-GB')}</span><Glyph name="chevron"/></summary>
      {filesOpen&&<div className="catalog-files-body">
       <p>{t('Select a file to view its details and transformation.')}</p>
       <label className="catalog-search-field"><Glyph name="search"/><input type="search" className="catalog-source-search" aria-label={t('Find file')} placeholder={t('Find file')} value={fileQuery} onChange={event=>{setFileQuery(event.target.value);setFileLimit(50);}}/></label>
       <ul className="catalog-dataset-file-list" aria-label={t('Files of this dataset')}>
        {matchingFiles.slice(0,fileLimit).map(entry=><li key={entry.id}><button className="catalog-source-button catalog-file-button" aria-pressed={file.id===entry.id} onClick={()=>setFileId(entry.id)}>
         <span className="catalog-symbol"><Glyph name="file"/></span>
         <span className="catalog-source-label"><strong translate="no" title={sourceFileUrl(entry)}>{filename(sourceFileUrl(entry))}</strong><small>{isCurrentFile(entry)?t('Current file'):t('Archive file')}</small></span><StatusBadge status={entry.status}/>
        </button></li>)}
       </ul>
       {!matchingFiles.length&&<p>{t('No matching files.')}</p>}
       {matchingFiles.length>fileLimit&&<button className="catalog-files-more" onClick={()=>setFileLimit(limit=>limit+50)}>{t('Show more files')}</button>}
      </div>}
     </details>
     <section className="catalog-detail-section"><h3>{t('Dataset information')}</h3><dl className="catalog-source-details">
      <div><dt>{t('Pod')}</dt><dd translate="no">{source.podName}</dd></div><div><dt>{t('Publisher')}</dt><dd translate="no">{source.publisher||'—'}</dd></div>
      <div><dt>{t('Format')}</dt><dd translate="no">{source.mediaType||'—'}</dd></div><div><dt>{t('Updated')}</dt><dd translate="no">{source.modified||'—'}</dd></div>
      {file.count!==undefined&&<div><dt>{t('Observations')}</dt><dd>{file.count.toLocaleString(language==='de'?'de-DE':'en-GB')}</dd></div>}
     </dl></section>
     {!!source.stations?.length&&<section className="catalog-detail-section"><h3>{t('Catalog stations')}</h3><div className="catalog-station-list">{source.stations.map(station=><div key={station.id} translate="no"><strong>{station.name}</strong><span>{station.lat}, {station.lon}</span></div>)}</div></section>}
     <section className="catalog-detail-section catalog-references"><h3>{t('Catalog record')}</h3><div translate="no">{link(source.recordUrl)}</div><h3>{t('Schema / model')}</h3>{source.schemaUrls.map(url=><div key={url} translate="no">{link(url)}</div>)}</section>
     {(file.status==='unavailable'||file.status==='invalid')&&<p role="status" className="catalog-source-error">{t(file.status==='unavailable'?'The source could not be read. Existing Pod data and permissions were not changed.':'The file could not be mapped to the target representation. Check its format and catalog parameters.')}</p>}
    </>:<>
     <p className="catalog-program-intro">{t('This is the transformation executed by this app. Parameters come from the catalog.')}</p>
     <div className="catalog-transform-flow">
      <div className="catalog-flow-step"><span className="catalog-symbol"><Glyph name="file"/></span><small>{t('Source file')}</small><strong translate="no">{filename(sourceFileUrl(file))}</strong><span translate="no">{source.mediaType||'—'}</span></div>
      <span className="catalog-flow-arrow"><Glyph name="arrow"/></span>
      <div className="catalog-flow-step catalog-flow-program"><span className="catalog-symbol"><Glyph name="code"/></span><small>{t('Transformation')}</small><strong translate="no">{program?.name||source.adapter}</strong><span translate="no">{source.adapter}</span></div>
      <span className="catalog-flow-arrow"><Glyph name="arrow"/></span>
      <div className="catalog-flow-step"><span className="catalog-symbol"><Glyph name="layers"/></span><small>{t('Target representation')}</small><strong translate="no">{program?.target||'—'}</strong></div>
     </div>
     <section className="catalog-code-panel"><header><h3><Glyph name="code"/>{t('Transformation program')}</h3><span>TypeScript</span></header><pre translate="no" className="catalog-program-code" tabIndex={0}><code>{programText?.code||t('Loading')}</code></pre></section>
     <section className="catalog-code-panel"><header><h3>{t('Catalog parameters')}</h3><span>JSON</span></header>{Object.keys(source.parameters).length?<pre translate="no" tabIndex={0}><code>{JSON.stringify(source.parameters,null,2)}</code></pre>:<p className="catalog-code-empty">{t('No catalog parameters.')}</p>}</section>
     {!!programText?.dependencies.length&&<section className="catalog-detail-section catalog-dependencies"><h3>{t('Supporting functions')}</h3>{programText.dependencies.map(dep=><details className="catalog-program-dependency" key={dep.name}><summary><Glyph name="file"/><span translate="no">{dep.name}</span><Glyph name="chevron"/></summary><pre translate="no" tabIndex={0}><code>{dep.code}</code></pre></details>)}</section>}
     {fingerprint&&<details className="catalog-program-details"><summary>{t('Program details')}</summary><p translate="no" className="catalog-program-hash">SHA-256: {fingerprint}</p></details>}
    </>}
   </div>
  </div>
 </dialog>,document.body);
}
