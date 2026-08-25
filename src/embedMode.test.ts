import assert from "node:assert/strict";
import test from "node:test";

import { isDataspaceManagerEmbed } from "./embedMode";

type MockWindow = {
  parent: MockWindow;
  location: { origin: string };
  __SOLID_DATASPACE_AUTH__?: {
    source?: string;
    isReady?: boolean;
  };
};

function topLevelWindow(): MockWindow {
  const value = {
    location: { origin: "https://dataspace.example" },
  } as MockWindow;
  value.parent = value;
  return value;
}

function embeddedWindow(
  bridge: MockWindow["__SOLID_DATASPACE_AUTH__"]
): MockWindow {
  const parent = topLevelWindow();
  parent.__SOLID_DATASPACE_AUTH__ = bridge;
  return {
    parent,
    location: { origin: parent.location.origin },
  } as MockWindow;
}

test("does not classify the standalone application as embedded", () => {
  assert.equal(isDataspaceManagerEmbed(topLevelWindow() as unknown as Window), false);
});

test("recognizes the Dataspace Manager host bridge", () => {
  const currentWindow = embeddedWindow({
    source: "solid-dataspace-manager",
    isReady: true,
  });

  assert.equal(isDataspaceManagerEmbed(currentWindow as unknown as Window), true);
});

test("does not accept an unrelated or unready host bridge", () => {
  assert.equal(
    isDataspaceManagerEmbed(
      embeddedWindow({ source: "another-host", isReady: true }) as unknown as Window
    ),
    false
  );
  assert.equal(
    isDataspaceManagerEmbed(
      embeddedWindow({ source: "solid-dataspace-manager", isReady: false }) as unknown as Window
    ),
    false
  );
});
