import React from "react";
Object.assign(globalThis, {React});
import {test} from "node:test";
import assert from "node:assert/strict";
import {renderToStaticMarkup} from "react-dom/server";
import AccessBadge from "./AccessBadge";
import {importedDataset} from "./localImport";
import type {Generated} from "./localImport";
import type {Dataset} from "./model";
const generated: Generated = {
  name:"My measurements",theme:"weather",inputSha256:"input",
  metric:{key:"value",de:"Temperature",en:"Temperature",unit:"°C",limits:[0,5,10,15,20]},
  data:{type:"FeatureCollection",features:[],warnings:[],datasetId:"",metric:{key:"value",de:"",en:"",unit:"",limits:null},sourceFiles:[],program:"",generatedAt:"",provenance:{aggregation:"source"},report:{rows:3,mapped:2,skipped:1,missingValues:0,invalidValues:0,invalidTimes:0,missingTimes:0,examples:[]}},
  program:{language:"Python",entrypoint:"synthesized.transform",sha256:"program",sources:[{name:"synthesized.py",code:"def transform(data): return data"}],parameters:{},contract:{}}
};
test("an imported file has no catalog URL, retains provenance and reports omitted records",()=>{
  const d=importedDataset(generated,"<my-file>.csv","local-one");
  assert.equal(d.theme,"own");assert.equal(d.accessRights,"local");assert.equal(d.recordUrl,"");assert.equal(d.dataset,"");assert.deepEqual(d.files,["<my-file>.csv"]);
  assert.equal(d.local?.program.sha256,"program");assert.equal(d.local?.data.datasetId,"local-one");assert.equal(d.local?.inputSha256,"input");
  assert.deepEqual(d.local?.data.warnings,["local-invalid-rows"]);assert.equal(generated.data.datasetId,"");
});
test("access symbols use metadata, never load success or failure",()=>{
  for(const available of [true,false]){
    const publicHtml=renderToStaticMarkup(<AccessBadge de={false} dataset={{available,accessRights:"public"} as Dataset}/>);
    const restrictedHtml=renderToStaticMarkup(<AccessBadge de={false} dataset={{available,accessRights:"restricted"} as Dataset}/>);
    assert.match(publicHtml,/aria-label="Public"/);assert.match(publicHtml,/data-icon="globe"/);
    assert.match(restrictedHtml,/aria-label="Restricted"/);assert.match(restrictedHtml,/data-icon="lock"/);
  }
  assert.match(renderToStaticMarkup(<AccessBadge de={false} dataset={{available:true} as Dataset}/>),/Access rights unknown/);
});
test("own file is clearly distinguished from a public catalog resource",()=>{
  const html=renderToStaticMarkup(<AccessBadge de={true} dataset={importedDataset(generated,"local.csv","local-one")}/>);
  assert.match(html,/Eigene Datei, nicht veröffentlicht/);assert.doesNotMatch(html,/aria-label="Public"/);
});

test("imported files always use the own-source category, regardless of returned theme",()=>{
  for (const theme of ["map","weather","air","nature","own"] as const) {
    assert.equal(importedDataset({...generated,theme},"source.json","local-one").theme,"own");
  }
});
