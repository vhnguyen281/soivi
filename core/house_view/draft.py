"""Quarterly SoiVí view (Phase 2, F3; DECISIONS 2026-12-22): the draft the owner writes.

A draft is a YAML file, `data/house_view/<version>.yaml` (e.g. `2027Q1.yaml`), written by the
owner. No LLM. The system only checks it and shows it next to the data it should rest on (the
latest VNCMA release and market indicators). Publication is the approval in the review app, which
copies the checked draft into `house_view_release` and `house_view_value`.

A 6–12-month view at asset-class level, separate from VNCMA's 10-year assumptions and from
`cma_adjustment`. It never names a stock or a fund.
"""

import datetime as dt
import re
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import yaml

ROOT = Path(__file__).resolve().parents[2]
DRAFT_DIR = ROOT / "data" / "house_view"
VERSION = re.compile(r"^(?P<year>20\d\d)Q(?P<q>[1-4])$")
TILTS = (-1, 0, 1)
SCENARIOS = 3

DISCLAIMER_VI = (
    "Góc nhìn 6–12 tháng của SoiVí ở cấp lớp tài sản, do người viết có tên chịu trách nhiệm. "
    "Không phải dự báo chắc chắn, không gợi ý mã cổ phiếu hay quỹ cụ thể, và không phải lời "
    "khuyên đầu tư cho cá nhân bạn."
)
DISCLAIMER_EN = (
    "SoiVí's 6–12-month view at asset-class level, signed by its author. Not a certain forecast, "
    "never a pick of a stock or fund, and not personal investment advice."
)


class HouseViewError(ValueError):
    """A draft that cannot be published, or an approval that cannot go ahead."""


@dataclass(frozen=True)
class Tilt:
    asset_class: str
    tilt: int
    reason: str
    reason_en: str = ""


@dataclass(frozen=True)
class Scenario:
    name: str
    probability: int
    text: str
    name_en: str = ""
    text_en: str = ""


@dataclass(frozen=True)
class Draft:
    version: str
    author: str
    title: str
    summary: str
    tilts: tuple[Tilt, ...]
    scenarios: tuple[Scenario, ...]
    title_en: str = ""
    summary_en: str = ""


def quarter_label(version: str, lang: str = "vi") -> str:
    m = VERSION.match(version)
    if not m:
        raise HouseViewError(f"version {version!r}: must look like 2027Q1")
    return f"Quý {m['q']}/{m['year']}" if lang == "vi" else f"Q{m['q']} {m['year']}"


def next_version(after: str | None, today: dt.date) -> str:
    """The quarter after `after`, or the next calendar quarter after today."""
    if after:
        m = VERSION.match(after)
        if not m:
            raise HouseViewError(f"version {after!r}: must look like 2027Q1")
        year, q = int(m["year"]), int(m["q"])
    else:
        year, q = today.year, (today.month - 1) // 3 + 1
    return f"{year + 1}Q1" if q == 4 else f"{year}Q{q + 1}"


def _text(raw: Any, where: str, required: bool = True) -> str:
    if raw is None or (isinstance(raw, str) and not raw.strip()):
        if required:
            raise HouseViewError(f"{where}: cần nội dung")
        return ""
    if not isinstance(raw, str):
        raise HouseViewError(f"{where}: phải là chữ")
    return raw.strip()


def parse(doc: Mapping[str, Any], classes: Iterable[str]) -> Draft:
    """Check a draft against the asset classes of the VNCMA release it rests on. Error messages
    are in Vietnamese: the owner reads them in the review app."""
    version = _text(str(doc.get("version", "")) or None, "version")
    if not VERSION.match(version):
        raise HouseViewError(f"version {version!r}: phải có dạng 2027Q1")
    author = _text(doc.get("author"), "author")
    title = _text(doc.get("title"), "title")
    summary = _text(doc.get("summary"), "summary")
    wanted = list(classes)
    raw_tilts = doc.get("tilts")
    if not isinstance(raw_tilts, Mapping):
        raise HouseViewError("tilts: cần một mục cho mỗi lớp tài sản")
    unknown = sorted(set(map(str, raw_tilts)) - set(wanted))
    if unknown:
        raise HouseViewError(f"tilts: lớp tài sản không có trong VNCMA: {', '.join(unknown)}")
    tilts = []
    for cls in wanted:
        item = raw_tilts.get(cls)
        if not isinstance(item, Mapping):
            raise HouseViewError(f"tilts.{cls}: chưa có (cần tilt và reason)")
        tilt = item.get("tilt")
        if isinstance(tilt, bool) or tilt not in TILTS:
            raise HouseViewError(f"tilts.{cls}.tilt: phải là -1, 0 hoặc 1")
        reason = _text(item.get("reason"), f"tilts.{cls}.reason", required=tilt != 0)
        tilts.append(Tilt(cls, int(tilt), reason, _text(item.get("reason_en"), "", required=False)))
    raw_scen = doc.get("scenarios")
    if not isinstance(raw_scen, list) or len(raw_scen) != SCENARIOS:
        raise HouseViewError(f"scenarios: cần đúng {SCENARIOS} kịch bản")
    scenarios = []
    for i, s in enumerate(raw_scen, start=1):
        if not isinstance(s, Mapping):
            raise HouseViewError(f"scenarios[{i}]: cần name, probability, text")
        p = s.get("probability")
        if isinstance(p, bool) or not isinstance(p, int) or not 0 < p < 100:
            raise HouseViewError(f"scenarios[{i}].probability: số nguyên từ 1 đến 99 (%)")
        scenarios.append(
            Scenario(
                name=_text(s.get("name"), f"scenarios[{i}].name"),
                probability=p,
                text=_text(s.get("text"), f"scenarios[{i}].text"),
                name_en=_text(s.get("name_en"), "", required=False),
                text_en=_text(s.get("text_en"), "", required=False),
            )
        )
    total = sum(s.probability for s in scenarios)
    if total != 100:
        raise HouseViewError(f"scenarios: tổng xác suất là {total}%, phải là 100%")
    return Draft(
        version=version,
        author=author,
        title=title,
        summary=summary,
        tilts=tuple(tilts),
        scenarios=tuple(scenarios),
        title_en=_text(doc.get("title_en"), "", required=False),
        summary_en=_text(doc.get("summary_en"), "", required=False),
    )


def path_for(version: str, folder: Path = DRAFT_DIR) -> Path:
    if not VERSION.match(version):
        raise HouseViewError(f"version {version!r}: phải có dạng 2027Q1")
    return folder / f"{version}.yaml"


def drafts(folder: Path = DRAFT_DIR) -> list[str]:
    """Versions with a draft file, newest first."""
    if not folder.exists():
        return []
    return sorted((p.stem for p in folder.glob("*.yaml") if VERSION.match(p.stem)), reverse=True)


def read(version: str, folder: Path = DRAFT_DIR) -> tuple[dict[str, Any], str]:
    """(parsed YAML, raw text) of a draft file."""
    path = path_for(version, folder)
    if not path.exists():
        raise HouseViewError(f"chưa có file nháp {path.name}")
    text = path.read_text("utf-8")
    try:
        doc = yaml.safe_load(text) or {}
    except yaml.YAMLError as exc:
        raise HouseViewError(f"{path.name}: YAML lỗi: {exc}") from exc
    if not isinstance(doc, dict):
        raise HouseViewError(f"{path.name}: phải là một bảng khoá/giá trị")
    if str(doc.get("version")) != version:
        raise HouseViewError(f"{path.name}: version trong file phải là {version}")
    return doc, text


def skeleton(version: str, classes: Iterable[tuple[str, str]], author: str = "") -> str:
    """A new draft file: every class at 0, three empty scenarios. Comments explain each field."""
    lines = [
        f"# Góc nhìn SoiVí {quarter_label(version)}: bản nháp do chủ dự án viết (không dùng LLM).",
        "# Xem trước và duyệt tại review app: /house-view.",
        "# Sau khi duyệt, file này không còn được đọc.",
        "# Chỉ nói ở cấp lớp tài sản; không nêu tên cổ phiếu hay quỹ cụ thể.",
        "# Các trường *_en là tuỳ chọn; trang tiếng Anh sẽ ghi chú nếu thiếu.",
        f'version: "{version}"',
        f'author: "{author}"',
        'title: ""',
        "summary: |",
        "  ",
        "",
        "# Hướng nghiêng 6–12 tháng so với giả định dài hạn của VNCMA:",
        "#   -1 = nghiêng giảm, 0 = trung lập, 1 = nghiêng tăng. Cần reason khi khác 0.",
        "tilts:",
    ]
    for cls, name in classes:
        lines += [f"  {cls}: # {name}", "    tilt: 0", '    reason: ""']
    lines += [
        "",
        "# Ba kịch bản 6–12 tháng; tổng probability phải bằng 100.",
        "scenarios:",
    ]
    for name, p in (("Cơ sở", 60), ("Tích cực", 20), ("Tiêu cực", 20)):
        lines += [f'  - name: "{name}"', f"    probability: {p}", '    text: ""']
    return "\n".join(lines) + "\n"
