# Course levels L1-L7: data layer, pages and drop-in feeds

Built 13 Dec 2026 from the groundwork set (637 courses x 7 levels; only L1 drafted). Draft only: nothing here is checked,
approved, published as a credential, priced or paid.

## Files

| Path | What it is | Served? |
|---|---|---|
| `data/levels/units-L1.json` | 637 L1 units, one per course, with the draft body, source pin and `content_version` | no |
| `data/levels/units-L2.json` .. `units-L7.json` | later levels, same shape (not yet written) | no |
| `data/levels/courses.json` | 637 courses: id, title, collection, existing page, status as the source file reported it | no |
| `data/levels/level_names.json` | swappable level names; `active` picks the set. Records key on L1..L7 only | no |
| `data/levels/approvers.json` | named human reviewers, validators and approvers (empty until named) | no |
| `data/levels/checks.json`, `validations.json`, `approvals.json` | Check, Validate and Approve records (empty) | no |
| `data/levels/waves.json` | production waves A/B/C (+ D = L2-L7 depth) and pilot courses, **proposed** (Gemini reply, 14 Dec) | no |
| `data/levels/ledger.jsonl` | receipts, one per status change (637 import receipts) | no |
| `data/levels/status.json` + `status.csv` | derived status for every course x level (4,459 rows), made by the build | no |
| `data/levels/quarantine.json` | content drops held back, with the reason | no |
| `data/levels/price_map.json` | course/level to approved price format; empty, so everything is on quote | no |
| `data/levels/sector_prices_snapshot.json` | copy of the approved sector prices (pinned commit) | no |
| `data/levels/pathways_snapshot.json`, `pathway_rules.json` | career pathways (site-safe subset) and the title-keyword match | no |
| `data/levels/source_manifest.json` | sha256 of every input file | no |
| `site/course-levels.html`, `site/course-levels-browse.html` | status page and course browser | yes |
| `site/assets/levels/catalogue.json` | public feed: ids, titles, pathway, floors, status per level, price mode | yes |
| `site/assets/levels/content-slots.json` | which content items have arrived, their state, and the slot list | yes |

Code: `tools/levels_core.py` (rules), `tools/levels_ingest.py` (import), `tools/build_levels.py` (in `rebuild_all.py`),
tests in `tests/test_levels.py` (`python3 -m unittest tests/test_levels.py -v`), CI in `.github/workflows/levels-tests.yml`.

## Ids and fields (register OPS-10)

* `course_id`: the existing page name without `.html`, e.g. `learn-flagship-gl-01`.
* `unit_id`: `<course_id>--<level>`, e.g. `learn-flagship-gl-01--L1`. Content item id: `<course_id>--<level>--<slot>`.
* `learner_level` L1..L7 · `legacy_level` OLD-L1..OLD-L4 · `stack_layer` STK-INGEST / STK-STORE / STK-ENGINE / STK-ANALYSE ·
  `audience` · `surface` · `phase` · `delivery_permission`. Each has its own namespace; an id from one in another is rejected.
* Level names are labels in `level_names.json`. Three sets on file: the career-pathways ladder (active), the 14 Dec mandate list
  (Learner .. Team Leader) and the Gemini Sanskrit list (Avabodha, Viveka, Abhyasa, Prayoga, Kausala, Nayakatva, Paramya).

## Status: the MCVA gates (INT-04, OPS-11)

`not_drafted` -> `draft` (Made, M) -> `checked` (C) -> `validated` (V) -> `approved` (A), always **derived**, never stored on a unit:

* draft / Made: a unit or content item exists.
* checked: a record in `checks.json` by a listed human, not the author, same tenant `hfl`, same `content_version`.
* validated: a record in `validations.json` by a listed human validator or approver, not the author and not the checker, after a valid check.
* approved: a record in `approvals.json` by a listed approver, not the author, same tenant and version, after a valid validation.
* Editing the content changes `content_version`, so old checks and approvals stop counting.
* Text, media or a certificate step can be served only when approved **and** `rights_status` is `owned` or `licensed`.

Check record: `{"target": "<unit_id>", "tenant": "hfl", "content_version": "...", "checker": {"id": "...", "kind": "human"}, "at": "...", "evidence_ref": "..."}`.
Approval record: same with `"approver"`. Add a receipt to `ledger.jsonl` with `levels_core.receipt(...)` for each.

## Dropping content in (OpenAI, Gemini / NotebookLM)

One JSON file per item at `data/levels/content/<course_id>/<level>/<slot>.json`:

```json
{"course_id": "learn-flagship-gl-01", "learner_level": "L1", "slot": "nblm_mind_map",
 "producer": {"id": "notebooklm-run-0001", "kind": "ai", "lane": "gemini_notebooklm"},
 "created_at": "2026-12-14", "rights_status": "owned", "rights_note": "made from our own L1 unit",
 "asset": {"kind": "file", "value": "assets/levels/media/learn-flagship-gl-01/L1/mind-map.png", "sha256": "..."}}
```

Slots: `lesson_text`, `image`, `short_video` (lane `openai`); `nblm_audio_overview`, `nblm_video_overview`, `nblm_mind_map`,
`nblm_report`, `nblm_flashcards`, `nblm_quiz`, `nblm_infographic`, `nblm_slide_deck` (lane `gemini_notebooklm`; confirm the
eight against the account's NotebookLM features). Companions required (LMS-06): `transcript` for audio overview, video overview and
short video; `data_table` (HTML-ready table) for the infographic; `alt_text` for an image. Flashcards and quiz given as text must be
a JSON list with `front`, `back`, `source_ref` (flashcards) or `question`, `options`, `answer`, `source_ref` (quiz). A wrong lane, unknown course, mixed id or bad asset goes to `quarantine.json`;
unknown or pending rights are quarantined too. Nothing reaches a page until it is checked and approved.

## Prices (EMS-02)

`[price]` in the groundwork is kept as text and never read as a number. A figure shows only if `price_map.json` maps the
course/level (or a whole level) to a format in the approved snapshot and `apply` is true; otherwise "Price on quote".

## Learner advancement (LMS-03, LMS-04)

`levels_core.can_advance(learner_id, level, evidence)`: needs a practical artefact for that level checked by a human who is not
the learner. Quiz, attendance or self-report alone never opens the next level.

## Re-import

```
python3 -I tools/levels_ingest.py --browser "<course browser html>" --status "<levels status html>" \
  --pathways <pathways_data.json> --prices <sector_prices.json> --slugs <city.py> --hpm-commit <sha> --at <date>
python3 tools/rebuild_all.py
```
