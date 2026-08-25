import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { VisualizationSelect } from "./VisualizationSelect";

Object.assign(globalThis, { React });

function renderControl(value: Parameters<typeof VisualizationSelect>[0]["value"]): string {
  return renderToStaticMarkup(
    <VisualizationSelect value={value} onChange={() => undefined} />
  );
}

test("omits Value for the combined Movement visualization", () => {
  const markup = renderControl("bicycleCount");

  assert.match(markup, />Movement</);
  assert.doesNotMatch(markup, />Value</);
  assert.doesNotMatch(markup, /district-visualization-metric/);
});

test("keeps Value for sensor types with selectable metrics", () => {
  const markup = renderControl("airTemperature");

  assert.match(markup, />Value</);
  assert.match(markup, /district-visualization-metric/);
});
