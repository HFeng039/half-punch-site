import assert from "node:assert/strict";
import { test } from "node:test";
import { fullTitle } from "../../src/lib/seo.mjs";

const site = { shortName: "Half Punch" };

test("fullTitle appends a missing site brand", () => {
  assert.equal(fullTitle("How to Climb Walls", site), "How to Climb Walls | Half Punch");
});

test("fullTitle does not repeat a brand already present", () => {
  assert.equal(
    fullTitle("Half Punch (Roblox) Guide: Controls & Codes", site),
    "Half Punch (Roblox) Guide: Controls & Codes",
  );
});

test("fullTitle treats only whole brand phrases as present", () => {
  assert.equal(fullTitle("Half Puncher training guide", site), "Half Puncher training guide | Half Punch");
});
