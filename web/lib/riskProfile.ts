/**
 * Risk profile questionnaire (goals-based planning, Phase C; three axes since Phase 2 P2-1). Runs in the browser;
 * nothing is sent or stored.
 *
 * The questions are versioned data in `questionnaires/risk-v<N>.json`. Three axes:
 * - ability to take risk (capacity): horizon, emergency fund, income stability, share of wealth, debt;
 * - willingness to take risk (tolerance): reaction to a fall, choice between return ranges, self-view;
 * - knowledge and experience: time in equities, assets held, understanding of return and risk.
 * Each answer scores 1..5. An axis is the weighted mean of its questions, rounded. Weight 0 questions are asked only
 * for a behavioural reminder and never move a score.
 *
 * Suggested level = min(ability, willingness), then capped:
 * - by the horizon: money needed within 2 years -> 1, within 2–4 years -> 2;
 * - by knowledge: little knowledge (axis ≤ 2) -> at most 3. Knowledge only ever lowers the level, never raises it
 *   (DECISIONS 2026-12-22 "Phase 2 plan agreed").
 * Levels 1..5 map to the five model portfolios in order of risk.
 *
 * Behavioural notes are flagged from answer patterns and shown as reminders, never as a judgement.
 */

import v2 from "./questionnaires/risk-v2.json" with { type: "json" };

export const AXES = ["ability", "willingness", "knowledge"] as const;
export type Axis = (typeof AXES)[number];

export const BIASES = ["loss_aversion", "overconfidence", "recency", "mental_accounting"] as const;
export type Bias = (typeof BIASES)[number];

export type Option = { vi: string; en: string };

export type Question = {
  id: string;
  axis: Axis;
  weight: number;
  bias?: Bias;
  vi: string;
  en: string;
  options: Option[]; // scored 1..5 in order
};

export type Questionnaire = { version: string; published: string; questions: Question[] };

// Ids the scoring rules below read. A questionnaire without them is refused.
const RULE_IDS = ["horizon", "fall", "choice", "self", "experience", "recent", "pockets"] as const;

const isText = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Checks a questionnaire file and returns it typed; throws on anything malformed. */
export function validate(raw: unknown): Questionnaire {
  if (!isRecord(raw)) throw new Error("questionnaire: not an object");
  const { version, published, questions } = raw;
  if (!isText(version)) throw new Error("questionnaire: missing version");
  if (!isText(published) || !/^\d{4}-\d{2}-\d{2}$/.test(published)) throw new Error("questionnaire: bad published date");
  if (!Array.isArray(questions) || questions.length === 0) throw new Error("questionnaire: no questions");

  const seen = new Set<string>();
  const out: Question[] = questions.map((q, i) => {
    if (!isRecord(q)) throw new Error(`question ${i}: not an object`);
    const { id, axis, weight, bias, vi, en, options } = q;
    if (!isText(id) || seen.has(id)) throw new Error(`question ${i}: missing or duplicate id`);
    seen.add(id);
    if (!AXES.includes(axis as Axis)) throw new Error(`question ${id}: unknown axis`);
    if (typeof weight !== "number" || !Number.isFinite(weight) || weight < 0) throw new Error(`question ${id}: bad weight`);
    if (bias !== undefined && !BIASES.includes(bias as Bias)) throw new Error(`question ${id}: unknown bias`);
    if (!isText(vi) || !isText(en)) throw new Error(`question ${id}: missing text`);
    if (!Array.isArray(options) || options.length !== 5) throw new Error(`question ${id}: needs five options`);
    for (const o of options) if (!isRecord(o) || !isText(o.vi) || !isText(o.en)) throw new Error(`question ${id}: bad option`);
    return {
      id,
      axis: axis as Axis,
      weight,
      ...(bias === undefined ? {} : { bias: bias as Bias }),
      vi,
      en,
      options: options as Option[],
    };
  });

  for (const axis of AXES) {
    const total = out.filter((q) => q.axis === axis).reduce((sum, q) => sum + q.weight, 0);
    if (total <= 0) throw new Error(`questionnaire: axis ${axis} has no weighted question`);
  }
  for (const id of RULE_IDS) if (!seen.has(id)) throw new Error(`questionnaire: rule question ${id} missing`);
  return { version, published, questions: out };
}

export const QUESTIONNAIRE: Questionnaire = validate(v2);
export const VERSION = QUESTIONNAIRE.version;
export const QUESTIONS: Question[] = QUESTIONNAIRE.questions;

export type Answers = Record<string, number>; // question id -> 1..5

export type Note =
  | "loss_aversion"
  | "overconfidence"
  | "recency"
  | "mental_accounting"
  | "capacity_limits"
  | "short_horizon"
  | "knowledge_limits";

export type Profile = {
  version: string; // questionnaire version the answers were scored against
  ability: number; // 1..5
  willingness: number; // 1..5
  knowledge: number; // 1..5
  level: number; // 1..5
  notes: Note[];
};

/** Highest level allowed when the knowledge axis is at or below KNOWLEDGE_FLOOR. */
export const KNOWLEDGE_CAP = 3;
export const KNOWLEDGE_FLOOR = 2;

const valid = (s: number | undefined): s is number => Number.isInteger(s) && (s as number) >= 1 && (s as number) <= 5;

function axisScore(answers: Answers, axis: Axis): number {
  const qs = QUESTIONS.filter((q) => q.axis === axis && q.weight > 0);
  let sum = 0;
  let weights = 0;
  for (const q of qs) {
    const s = answers[q.id];
    if (!valid(s)) throw new Error(`unanswered ${axis} question ${q.id}`);
    sum += q.weight * s;
    weights += q.weight;
  }
  return Math.min(5, Math.max(1, Math.round(sum / weights)));
}

export function complete(answers: Answers): boolean {
  return QUESTIONS.every((q) => valid(answers[q.id]));
}

/** Scores answers given to questionnaire `version`; refuses answers given to another version. */
export function profile(answers: Answers, version: string = VERSION): Profile {
  if (version !== VERSION) throw new Error(`answers are for questionnaire v${version}, scoring needs v${VERSION}`);
  if (!complete(answers)) throw new Error("unanswered question");
  const ability = axisScore(answers, "ability");
  const willingness = axisScore(answers, "willingness");
  const knowledge = axisScore(answers, "knowledge");

  const base = Math.min(ability, willingness);
  // A short horizon caps the level: money needed within 2 years belongs in the most cautious mix.
  const horizonCap = answers.horizon === 1 ? 1 : answers.horizon === 2 ? 2 : 5;
  const knowledgeCap = knowledge <= KNOWLEDGE_FLOOR ? KNOWLEDGE_CAP : 5;
  const level = Math.min(base, horizonCap, knowledgeCap);

  const notes: Note[] = [];
  if (answers.fall <= 2 && answers.choice >= 4) notes.push("loss_aversion");
  if (answers.experience <= 2 && answers.self >= 4) notes.push("overconfidence");
  if (answers.recent <= 2) notes.push("recency");
  if (answers.pockets === 1) notes.push("mental_accounting");
  if (willingness > ability) notes.push("capacity_limits");
  if (horizonCap < base) notes.push("short_horizon");
  if (knowledgeCap < Math.min(base, horizonCap)) notes.push("knowledge_limits");
  return { version: VERSION, ability, willingness, knowledge, level, notes };
}
