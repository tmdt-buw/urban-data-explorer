import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import Sidebar from "./Sidebar";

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

test("keeps the language selector in the standalone sidebar", () => {
  const markup = renderSidebar(false);
  assert.match(markup, /aria-label="Language"/);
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


test("catalog file list replaces the previous status cards",()=>{const markup=renderSidebar(false);assert.match(markup,/Catalog files/);assert.match(markup,/Find file/);assert.doesNotMatch(markup,/Data status|Latest weather measurement|Latest soil sensor measurement|Latest bicycle sensor update/);});
