import test from "node:test";
import assert from "node:assert/strict";
import type {Dataset} from "../explorer/model";
import {restoredLayers} from "./mapReturn";

test("restore only available public catalog layers and valid metrics after sign-in", () => {
  const source = (key: string, accessRights: string, available = true) =>
    ({key, available, accessRights, metrics: [{key: "count"}]}) as Dataset;
  const catalog = [source("public","public"), source("private","restricted"), source("missing","public",false)];
  const saved = {at:Date.now(), view:{bounds:[7,51,8,52] as [number, number, number, number], zoom:12},
    layers:["public","private","unknown","missing","public"].map(id => ({id,metric:"count",date:"2026-11"}))};
  assert.deepEqual(restoredLayers(saved,catalog), [saved.layers[0]]);
  assert.deepEqual(restoredLayers({...saved, layers:[{...saved.layers[0], metric:"removed"}]},catalog), []);
});

