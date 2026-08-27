import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

const css = readFileSync(resolve(process.cwd(), "src/index.css"), "utf8");

test("uses the dynamic viewport with a vh fallback without scaling the app", () => {
  assert.match(css, /--environmental-viewport-height:\s*100vh/);
  assert.match(
    css,
    /@supports\s*\(height:\s*100dvh\)\s*\{[\s\S]*--environmental-viewport-height:\s*100dvh/
  );
  assert.match(
    css,
    /\.app-root\s*\{[^}]*height:\s*var\(--environmental-viewport-height\)/s
  );
  assert.doesNotMatch(css, /\.app-root\s*\{[^}]*(?:zoom\s*:|transform:\s*scale\()/s);
});

test("allows the iframe flex layout and Leaflet map to shrink safely", () => {
  assert.match(
    css,
    /\.app-layout\s*\{[^}]*min-width:\s*0[^}]*min-height:\s*0[^}]*overflow:\s*hidden/s
  );
  assert.match(
    css,
    /\.app-map-container\s*\{[^}]*min-width:\s*0[^}]*min-height:\s*0[^}]*flex:\s*1 1 0%[^}]*overflow:\s*hidden/s
  );
  assert.match(
    css,
    /\.app-map-container\s*>\s*\.leaflet-container\s*\{[^}]*width:\s*100%[^}]*height:\s*100%[^}]*min-width:\s*0[^}]*min-height:\s*0/s
  );
});
