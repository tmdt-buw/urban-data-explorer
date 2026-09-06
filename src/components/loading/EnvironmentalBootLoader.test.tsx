import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import EnvironmentalBootLoader from "./EnvironmentalBootLoader";
import { translateText } from "../../i18n";
import { faTemperatureHigh } from "@fortawesome/free-solid-svg-icons";

Object.assign(globalThis, { React });

test("exposes a translated, accessible map loading status", () => {
  const markup = renderToStaticMarkup(<EnvironmentalBootLoader embedded={false} />);

  assert.match(markup, /environmental-loader--standalone/);
  assert.match(markup, /aria-live="polite"/);
  assert.match(markup, /aria-busy="true"/);
  assert.doesNotMatch(markup, /Solid Dataspace/);
  assert.match(markup, />Environmental Monitoring<\/h1>/);
  assert.match(markup, />Loading your personal environmental view …</);
  assert.equal(markup.match(/<p\b/g)?.length, 1);
  assert.match(markup, /role="status"/);
  assert.match(markup, /role="progressbar"/);
  assert.match(markup, /aria-label="Loading your personal environmental view …"/);
  assert.match(markup, /aria-hidden="true"/);
  assert.match(markup, /data-icon="temperature-high"/);
  assert.ok(markup.includes(`d="${faTemperatureHigh.icon[4]}"`));

  assert.equal(
    translateText("Loading your personal environmental view …", "de"),
    "Deine persönliche Umweltansicht wird geladen …"
  );
  assert.equal(
    translateText("Environmental Monitoring", "de"),
    "Umweltmonitoring"
  );

  const embeddedMarkup = renderToStaticMarkup(
    <EnvironmentalBootLoader embedded />
  );
  assert.match(embeddedMarkup, /environmental-loader--embedded/);
  assert.ok(embeddedMarkup.includes(`d="${faTemperatureHigh.icon[4]}"`));
});
