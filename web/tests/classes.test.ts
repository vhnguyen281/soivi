import assert from "node:assert/strict";
import { test } from "node:test";

import { CLASS_FULL_EN, CLASS_NAMES, className } from "../lib/classes.ts";

test("every VNCMA class has an English name", () => {
  const ids = ["cash_vnd", "gov_bond", "corp_bond", "eq_large", "eq_midsmall", "gold", "usd", "eq_global", "real_estate"];
  for (const id of ids) assert.ok(CLASS_FULL_EN[id], id);
  for (const id of Object.keys(CLASS_NAMES)) assert.ok(CLASS_FULL_EN[id], id);
});

test("Vietnamese keeps the payload name; English translates by id", () => {
  assert.equal(className("gold", "Vàng (giá thế giới, quy VND)", "vi"), "Vàng (giá thế giới, quy VND)");
  assert.equal(className("gold", "Vàng (giá thế giới, quy VND)", "en"), "Gold (world price in VND)");
  assert.equal(className("new_class", "Lớp mới", "en"), "Lớp mới"); // unknown id: falls back
});
