// Run with: npm test
import assert from "node:assert/strict";
import { test } from "node:test";

import v2 from "../lib/questionnaires/risk-v2.json" with { type: "json" };
import {
  AXES,
  complete,
  KNOWLEDGE_CAP,
  profile,
  QUESTIONS,
  validate,
  VERSION,
  type Answers,
} from "../lib/riskProfile.ts";

function all(score: number, overrides: Answers = {}): Answers {
  return { ...Object.fromEntries(QUESTIONS.map((q) => [q.id, score])), ...overrides };
}

const clone = (): Record<string, unknown> => JSON.parse(JSON.stringify(v2)) as Record<string, unknown>;

test("questionnaire v2: three weighted axes, five options per question", () => {
  assert.equal(VERSION, "2");
  assert.equal(QUESTIONS.length, 13);
  for (const q of QUESTIONS) assert.equal(q.options.length, 5, q.id);
  for (const axis of AXES) assert.ok(QUESTIONS.some((q) => q.axis === axis && q.weight > 0), axis);
  // Behavioural-only questions never move a score.
  assert.deepEqual(
    QUESTIONS.filter((q) => q.weight === 0).map((q) => q.id),
    ["pockets", "recent"],
  );
});

test("score bounds: all 1s and all 5s", () => {
  const low = profile(all(1));
  assert.deepEqual([low.ability, low.willingness, low.knowledge, low.level], [1, 1, 1, 1]);
  const high = profile(all(5));
  assert.deepEqual([high.ability, high.willingness, high.knowledge, high.level], [5, 5, 5, 5]);
  assert.equal(high.version, "2");
});

test("weight-0 questions do not move any score", () => {
  const a = profile(all(4, { recent: 1, pockets: 1 }));
  const b = profile(all(4, { recent: 5, pockets: 5 }));
  assert.deepEqual([a.ability, a.willingness, a.knowledge, a.level], [b.ability, b.willingness, b.knowledge, b.level]);
});

test("the lower of ability and willingness decides", () => {
  const keen = profile(all(5, { emergency: 1, income: 1, share: 1, debt: 2 }));
  assert.ok(keen.ability < keen.willingness);
  assert.equal(keen.level, keen.ability);
  assert.ok(keen.notes.includes("capacity_limits"));
});

test("low ability with high willingness: capped by ability, never raised", () => {
  const p = profile(all(5, { horizon: 3, emergency: 1, income: 1, share: 1, debt: 1 }));
  assert.equal(p.ability, 1);
  assert.equal(p.willingness, 5);
  assert.equal(p.level, 1);
});

test("a short horizon caps the level", () => {
  const p = profile(all(5, { horizon: 1 }));
  assert.equal(p.level, 1);
  assert.ok(p.notes.includes("short_horizon"));
  assert.equal(profile(all(5, { horizon: 2 })).level, 2);
});

test("little knowledge caps the level at 3, and knowledge never raises it", () => {
  const novice = profile(all(5, { experience: 1, products: 2, understanding: 2 }));
  assert.ok(novice.knowledge <= 2);
  assert.equal(novice.level, KNOWLEDGE_CAP);
  assert.ok(novice.notes.includes("knowledge_limits"));

  // An expert with a cautious profile stays cautious.
  const expert = profile(all(2, { experience: 5, products: 5, understanding: 5 }));
  assert.equal(expert.knowledge, 5);
  assert.equal(expert.level, 2);
  assert.ok(!expert.notes.includes("knowledge_limits"));

  // The cap is only noted when it binds.
  const modest = profile(all(2, { experience: 1, products: 1, understanding: 1 }));
  assert.equal(modest.level, 2);
  assert.ok(!modest.notes.includes("knowledge_limits"));
});

test("behavioural notes", () => {
  assert.ok(profile(all(4, { fall: 1, choice: 5 })).notes.includes("loss_aversion"));
  assert.ok(profile(all(3, { experience: 1, self: 5 })).notes.includes("overconfidence"));
  assert.ok(profile(all(3, { recent: 1 })).notes.includes("recency"));
  assert.ok(profile(all(3, { recent: 2 })).notes.includes("recency"));
  assert.ok(!profile(all(3, { recent: 3 })).notes.includes("recency"));
  assert.ok(profile(all(3, { pockets: 1 })).notes.includes("mental_accounting"));
  assert.ok(!profile(all(3, { pockets: 2 })).notes.includes("mental_accounting"));
  assert.deepEqual(profile(all(3)).notes, []);
});

test("incomplete or out-of-range answers are detected and refused", () => {
  const half: Answers = { horizon: 3 };
  assert.equal(complete(half), false);
  assert.throws(() => profile(half));
  // A weight-0 question still has to be answered.
  const noRecent = all(3);
  delete noRecent.recent;
  assert.equal(complete(noRecent), false);
  assert.throws(() => profile(noRecent));
  assert.equal(complete(all(3, { fall: 6 })), false);
  assert.equal(complete(all(3, { fall: 2.5 })), false);
  assert.equal(complete(all(2)), true);
});

test("answers for another questionnaire version are refused", () => {
  assert.throws(() => profile(all(3), "1"), /v1/);
  assert.doesNotThrow(() => profile(all(3), "2"));
});

test("validate refuses malformed questionnaires", () => {
  assert.doesNotThrow(() => validate(clone()));
  const cases: [string, (q: Record<string, unknown>) => void][] = [
    ["missing version", (q) => delete q.version],
    ["bad date", (q) => (q.published = "22/12/2026")],
    ["no questions", (q) => (q.questions = [])],
  ];
  const edit = (fn: (first: Record<string, unknown>, all: Record<string, unknown>[]) => void) => (q: Record<string, unknown>) =>
    fn((q.questions as Record<string, unknown>[])[0], q.questions as Record<string, unknown>[]);
  cases.push(
    ["unknown axis", edit((f) => (f.axis = "luck"))],
    ["negative weight", edit((f) => (f.weight = -1))],
    ["unknown bias", edit((f) => (f.bias = "herding"))],
    ["four options", edit((f) => (f.options as unknown[]).pop())],
    ["empty option text", edit((f) => ((f.options as Record<string, string>[])[0].vi = " "))],
    ["duplicate id", edit((f, qs) => (f.id = qs[1].id))],
    ["rule question missing", edit((_f, qs) => qs.splice(qs.findIndex((x) => x.id === "recent"), 1))],
    ["axis without weight", edit((_f, qs) => qs.forEach((x) => x.axis === "knowledge" && (x.weight = 0)))],
  );
  for (const [name, mutate] of cases) {
    const q = clone();
    mutate(q);
    assert.throws(() => validate(q), undefined, name);
  }
});
