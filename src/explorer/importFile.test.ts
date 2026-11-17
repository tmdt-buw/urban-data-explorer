import { test } from "node:test";
import assert from "node:assert/strict";
import { gzipSync } from "node:zlib";
import { importBody, importLayerName, readImportFile } from "./importFile";

function file(name: string, bytes: Uint8Array | string) {
  return new File([typeof bytes === "string" ? bytes : Uint8Array.from(bytes)], name);
}

test("large uploads retain the native File without reading or encoding it", async () => {
  for (const name of ["large.csv", "large.json", "large.geojson", "large.JSON.GZ"]) {
    const f = file(name, "x".repeat(9 * 1024 * 1024));
    f.arrayBuffer = () => { throw new Error("must not allocate file copy"); };
    f.text = () => { throw new Error("must not decode in UI"); };
    assert.equal(await readImportFile(f), f);
  }
});

test("binary framing preserves gzip bytes and Unicode filenames and options", async () => {
  const bytes = gzipSync(Buffer.from("ä🌦".repeat(10000)), { level: 0 });
  const f = file("Wuppertal Wetter 🌦.JSON.GZ", bytes);
  const options = { name: "Wetter", coordinatesConfirmed: true, records: ["observations"] };
  const body = importBody(await readImportFile(f), options);
  assert.equal(body.type, "application/octet-stream");
  const all = Buffer.from(await body.arrayBuffer()), newline = all.indexOf(10);
  assert.deepEqual(JSON.parse(all.subarray(0,newline).toString()), { filename: f.name, options });
  assert.deepEqual(all.subarray(newline+1), bytes);
});

test("empty or unsupported files are rejected before transmission", async () => {
  await assert.rejects(readImportFile(file("empty.json", "")), /file-empty/);
  for (const name of ["x.gz", "x.csv.gz", "x.zip", "x.json.gz.exe"]) {
    await assert.rejects(readImportFile(file(name, "some data")), /file-format/);
  }
});

test("plain upload framing retains CSV and JSON bytes exactly", async () => {
  for (const name of ["x.csv", "x.json", "x.geojson"]) {
    const text = "\uFEFFä🌦\r\n";
    const body = Buffer.from(await importBody(await readImportFile(file(name,text)), {}).arrayBuffer());
    assert.deepEqual(body.subarray(body.indexOf(10)+1), Buffer.from(text));
  }
});

test("layer names strip the compound extension without losing dotted names", () => {
  assert.equal(importLayerName("Wuppertal.weather.JSON.GZ"), "Wuppertal.weather");
  assert.equal(importLayerName("Wuppertal.weather.json"), "Wuppertal.weather");
  assert.equal(importLayerName("readings.csv"), "readings");
});
