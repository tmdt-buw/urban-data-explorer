import test from "node:test";
import assert from "node:assert/strict";
import { hexToHsv, hsvToHex, normalizeHex } from "./colorPickerModel";

test("color editing preserves RGB values, including grayscale and hue boundaries", () => {
  for (const color of ["#000000", "#ffffff", "#808080", "#ff0000", "#00ff00", "#0000ff", "#ffff00", "#00ffff", "#ff00ff", "#327ab5", "#ad617f"]) {
    assert.equal(hsvToHex(hexToHsv(color)), color);
  }
  assert.equal(hsvToHex({h: 120, s: 100, v: 100}), "#00ff00");
  assert.equal(hsvToHex({h: 360, s: 100, v: 100}), "#ff0000");
});

test("hex input accepts complete colors only", () => {
  assert.equal(normalizeHex(" Ab12EF "), "#ab12ef");
  assert.equal(normalizeHex("#FFFFFF"), "#ffffff");
  for (const invalid of ["", "#12", "#abcdef00", "blue", "#zzffff"]) assert.equal(normalizeHex(invalid), null);
});
