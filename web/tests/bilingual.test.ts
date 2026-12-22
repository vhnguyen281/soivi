import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { oneLanguage } from "../lib/bilingual.ts";

const head = [
  "# Phương pháp xếp hạng · Ranking methodology",
  "",
  "**Phiên bản / Version: 1.2.0** (`METHODOLOGY_VERSION` in `x.py`). Mỗi phản hồi API đều ghi phiên bản này. / Every API response carries this version.",
].join("\n");
const log = [
  "## Nhật ký thay đổi · Changelog",
  "| Phiên bản / Version | Ngày / Date | Thay đổi / Change |",
  "|---|---|---|",
  "| 1.0.0 | 2026-10-29 | Phiên bản đầu tiên. / First version. |",
].join("\n");

test("English keeps the English side of every bilingual line", () => {
  assert.equal(
    oneLanguage(head, "en"),
    "# Ranking methodology\n\n**Version: 1.2.0** (`METHODOLOGY_VERSION` in `x.py`). Every API response carries this version.",
  );
  assert.equal(oneLanguage(log, "en"), "## Changelog\n| Version | Date | Change |\n|---|---|---|\n| 1.0.0 | 2026-10-29 | First version. |");
});

test("Vietnamese keeps the Vietnamese side", () => {
  assert.match(oneLanguage(head, "vi"), /^# Phương pháp xếp hạng\n\n\*\*Phiên bản: 1\.2\.0\*\*.*Mỗi phản hồi API đều ghi phiên bản này\.$/);
  assert.match(oneLanguage(log, "vi"), /\| Phiên bản \| Ngày \| Thay đổi \|[\s\S]*\| Phiên bản đầu tiên\. \|$/);
});

test("the real changelog has no Vietnamese left in English", () => {
  const text = readFileSync(new URL("../../docs/methodology.md", import.meta.url), "utf8");
  const en = oneLanguage(text.slice(text.indexOf("## Nhật ký thay đổi")), "en");
  assert.doesNotMatch(en, /[ăâđêôơưạảấầẩậắằẳặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i);
});
