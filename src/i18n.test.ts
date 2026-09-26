import test from "node:test";
import assert from "node:assert/strict";
import { translateText } from "./i18n";

test("localizes sensor labels while keeping identifiers and unknown data unchanged", () => {
  assert.equal(translateText("Weather station", "de"), "Wetterstation");
  assert.equal(translateText("Street:", "de"), "Straße:");
  assert.equal(translateText("Movement count (bikes)", "de"), "Gezählte Fahrräder");
  for (const language of ["de", "en"] as const) {
    for (const value of ["constructor", "__proto__", "toString", "Pod Root", "WebID", "REAL", "GPX", "station-42"]) {
      assert.equal(translateText(value, language), value);
    }
  }
});
