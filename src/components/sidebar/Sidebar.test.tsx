import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import Sidebar from "./Sidebar";
import type {SourceFile} from "../../services/catalogSources/types";
import type {VisualizationMetric} from "../map/visualization";

// The repository's application tsconfig owns the automatic JSX runtime, while
// the lightweight `tsx --test` runner resolves the referenced root config.
// Expose React for that runner without changing production compilation.
Object.assign(globalThis, { React });

function renderSidebar(embedded: boolean): string {
  return renderToStaticMarkup(
    <Sidebar
      weatherReport={null}
      lastUpdated={null}
      localError={null}
      weatherLastMeasured={null}
      bicycleLastUpdated={null}
      embedded={embedded}
      visualizationMetric="airTemperature"
      onVisualizationChange={() => undefined}
    />
  );
}

test("leaves standalone language selection to the common app header", () => {
  const markup = renderSidebar(false);
  assert.doesNotMatch(markup, /aria-label="Language"/);
  assert.doesNotMatch(markup, />Environmental Monitoring</);
});

test("omits the language selector from the embedded sidebar", () => {
  const markup = renderSidebar(true);
  assert.doesNotMatch(markup, /aria-label="Language"/);
  assert.doesNotMatch(markup, /sidebar-header-card/);
});

test("does not show Wuppertal beside Current weather", () => {
  const markup = renderSidebar(false);
  assert.match(markup, />Current weather</);
  assert.doesNotMatch(markup, />Wuppertal</);
});

test("simulation actions are removed from both sidebar surfaces", () => {
  for (const embedded of [true, false]) assert.doesNotMatch(renderSidebar(embedded), /simulat|Create.*station|Remove.*station/i);
});


test("catalog dataset list replaces the previous status cards",()=>{const markup=renderSidebar(false);assert.match(markup,/Catalog datasets/);assert.match(markup,/Find dataset/);assert.doesNotMatch(markup,/Data status|Latest weather measurement|Latest soil sensor measurement|Latest bicycle sensor update/);});

test("catalog list follows the map type and water metric in both sidebar surfaces", () => {
  const kinds=['weather','water','soil','bicycle'] as const;
  const files:SourceFile[]=kinds.map(kind=>({id:kind,url:'https://pod.example/'+kind,status:'unavailable',source:{
    id:kind,catalogUrl:'https://pod.example/'+kind+'#dataset',recordUrl:'https://pod.example/'+kind,
    sourceUrl:'https://pod.example/'+kind,ownerWebId:'https://pod.example/profile/card#me',podName:'example',
    name:'Listed source '+kind,description:'',publisher:'',creator:'',issued:'',modified:'',themes:[],schemaUrls:[],
    mediaType:'application/json',adapter:'environmental-v1',parameters:{},containerUrl:null,available:false,files:[],
    stations:[{id:kind,name:kind,kind,lat:51.25,lon:7.15,provider:'City',locationAccuracy:'exact',locationSource:'catalog',maxAgeSeconds:3600,lastObservedAt:null}],
  }}));
  for(const embedded of [true,false])for(const [metric,kind] of [
    ['airTemperature','weather'],['humidity','weather'],['waterLevel','water'],['discharge','water'],
    ['waterTemperature','water'],['soilTemperature','soil'],['bicycleCount','bicycle'],
  ] as [VisualizationMetric,typeof kinds[number]][]){
    const markup=renderToStaticMarkup(<Sidebar weatherReport={null} localError={null} embedded={embedded}
      sourceFiles={files} visualizationMetric={metric} onVisualizationChange={()=>{}}/>);
    assert.match(markup,new RegExp('Listed source '+kind));
    for(const other of kinds.filter(k=>k!==kind))assert.doesNotMatch(markup,new RegExp('Listed source '+other));
  }
});
