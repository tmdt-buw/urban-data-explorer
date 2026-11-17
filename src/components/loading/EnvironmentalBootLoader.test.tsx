import assert from "node:assert/strict";
import test from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import EnvironmentalBootLoader from "./EnvironmentalBootLoader";
import { translateText } from "../../i18n";
import { faMapLocationDot } from "@fortawesome/free-solid-svg-icons";

Object.assign(globalThis, { React });

test("exposes a translated, accessible map loading status", () => {
  const markup = renderToStaticMarkup(<EnvironmentalBootLoader embedded={false} />);

  assert.match(markup, /environmental-loader--standalone/);
  assert.match(markup, /aria-live="polite"/);
  assert.match(markup, /aria-busy="true"/);
  assert.doesNotMatch(markup, /Solid Dataspace/);
  assert.match(markup, />Urban Data Explorer<\/h1>/);
  assert.match(markup, />Loading urban data …</);
  assert.equal(markup.match(/<p\b/g)?.length, 1);
  assert.match(markup, /role="status"/);
  assert.match(markup, /role="progressbar"/);
  assert.match(markup, /aria-label="Loading urban data …"/);
  assert.match(markup, /aria-hidden="true"/);
  assert.match(markup, /data-icon="map-location-dot"/);
  assert.ok(markup.includes(`d="${faMapLocationDot.icon[4]}"`));

  assert.equal(
    translateText("Loading urban data …", "de"),
    "Stadtdaten werden geladen …"
  );
  assert.equal(
    translateText("Urban Data Explorer", "de"),
    "Urban Data Explorer"
  );

  const embeddedMarkup = renderToStaticMarkup(
    <EnvironmentalBootLoader embedded />
  );
  assert.match(embeddedMarkup, /environmental-loader--embedded/);
  assert.ok(embeddedMarkup.includes(`d="${faMapLocationDot.icon[4]}"`));
});
