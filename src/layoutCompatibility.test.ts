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

test("styles the application's real internal scroll owners", () => {
  assert.match(
    css,
    /\.app-sidebar\s*\{[^}]*overflow-y:\s*auto[^}]*scrollbar-color:[^}]*scrollbar-width:\s*thin/s
  );
  assert.match(
    css,
    /\.info\.legend\s*\{[^}]*overflow-y:\s*auto[^}]*scrollbar-color:[^}]*scrollbar-width:\s*thin/s
  );
  assert.match(
    css,
    /\.district-hover\s*\{[^}]*overflow-y:\s*auto[^}]*scrollbar-color:[^}]*scrollbar-width:\s*thin/s
  );
  assert.doesNotMatch(css, /scrollbar-width:\s*none/);
});

test("stops the indeterminate loader animation when reduced motion is requested", () => {
  assert.match(
    css,
    /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[\s\S]*\.environmental-loader__rail\s*>\s*span\s*\{[^}]*animation:\s*none/s
  );
});

test("tour tooltips share the district value styles and fit narrow screens", () => {
  assert.match(css, /\.district-hover-value span,\s*\.district-hover-value dt\s*\{/);
  assert.match(css, /\.district-hover-value strong,\s*\.district-hover-value dd\s*\{/);
  assert.match(css, /\.tour-track-hover\s*\{[^}]*width:\s*100%/s);
  assert.match(css, /\.tour-track-hover dt\s*\{[^}]*min-width:\s*0[^}]*overflow-wrap:\s*anywhere/s);
  assert.doesNotMatch(css, /tour-track-hover__notice/);
});

test("matches the shared full-app loader geometry in standalone and embed", () => {
  assert.match(
    css,
    /\.environmental-loader,\s*\.environmental-loader \*,[\s\S]*box-sizing:\s*border-box/s
  );
  assert.match(
    css,
    /\.environmental-loader--standalone\s*\{[^}]*height:\s*100dvh[^}]*min-height:\s*100dvh/s
  );
  assert.match(
    css,
    /\.environmental-loader--embedded\s*\{[^}]*height:\s*100%[^}]*min-height:\s*0[^}]*flex:\s*1 1 auto/s
  );
  assert.match(
    css,
    /\.environmental-loader__mark\s*\{[^}]*width:\s*5rem[^}]*height:\s*5rem/s
  );
  assert.match(css, /\.environmental-loader__rail\s*\{[^}]*width:\s*min\(18rem, 70vw\)/s);
  assert.match(
    css,
    /@keyframes\s+environmental-load\s*\{[^}]*translateX\(-105%\)[\s\S]*translateX\(243%\)/s
  );
});
