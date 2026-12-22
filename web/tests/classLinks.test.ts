import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";

import { CLASS_LINKS, classLink, satelliteOf } from "../lib/classLinks.ts";

test("every link points to an existing Phase 1 page", () => {
  for (const [cls, link] of Object.entries(CLASS_LINKS)) {
    assert.ok(existsSync(new URL(`../app/[lang]${link.path}/page.tsx`, import.meta.url)), `${cls} → ${link.path}`);
    assert.ok(link.vi && link.en);
  }
});

test("deposits go to the savings table, equities to funds, gold has none", () => {
  assert.equal(classLink("cash_vnd")?.path, "/lai-suat-tiet-kiem");
  assert.equal(classLink("eq_large")?.path, "/quy-dau-tu");
  assert.equal(classLink("gold"), null);
  assert.equal(classLink("real_estate"), null);
});

test("satelliteOf matches by portfolio id", () => {
  const core = { id: "balanced", weights: [] };
  const sat = { portfolios: [{ id: "growth", weights: [] }, { id: "balanced", weights: [{ asset_class: "gold", percent: 9 }] }] };
  assert.equal(satelliteOf(core, sat)?.weights[0]?.percent, 9);
  assert.equal(satelliteOf(core, null), null);
  assert.equal(satelliteOf({ id: "x", weights: [] }, sat), null);
});
