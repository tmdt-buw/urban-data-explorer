import test from "node:test";
import assert from "node:assert/strict";
import {initialState,reducer} from "../explorer/model";
test("a repeated chat instruction keeps a layer on and preserves its date",()=>{
  const on = {type:"show" as const,id:"bike",defaultMetric:"count"};
  const first=reducer(initialState,on);
  assert.deepEqual(reducer(first,on),first);
  const configured=reducer(first,{type:"configure",selection:{id:"bike",metric:"count",date:"2026-11-19"}});
  assert.deepEqual(reducer(configured,{...on,metric:"right"}).active,[{id:"bike",metric:"right",date:"2026-11-19"}]);
});
