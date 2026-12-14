# Hand-off for Copilot: what to book-keep against (course levels L1-L7)

From the coding lane, 13 Dec 2026. Repository HFL-Pass-Ecosystem/houseforlearning.com, branch `claude/levels-l1-l7-data-layer` (draft PR).
Draft only: no course, level or content item is checked or approved; no price, payment, certificate or publication is recorded.

## 1. Keys

| Key | Form | Example | Count today |
|---|---|---|---|
| course_id | existing page name without .html | `learn-flagship-gl-01` | 637 |
| unit_id | `<course_id>--<L1..L7>` | `learn-flagship-gl-01--L1` | 4,459 (637 x 7) |
| content item id | `<course_id>--<level>--<slot>` | `learn-flagship-gl-01--L1--nblm_quiz` | 0 received |
| receipt_id | `RCPT-` + 20 hex | `RCPT-ef42b5e25f1dcac3c0ba` | 637 (import) |
| content_version | 16 hex, hash of the content | `e5904484c2ff8a1b` | one per unit |
| pathway code | `PT-...` | `PT-CH` | 49 in use |
| source_sha | first 16 hex of the groundwork file hash | `1db0dbbe276eb07e` | 1 |

Level ids are only L1..L7. Old learner levels are OLD-L1..OLD-L4, engineering stack layers are STK-INGEST, STK-STORE,
STK-ENGINE, STK-ANALYSE. Do not mix them in one column. Level names (Learner, Practitioner ...) are labels and may change.

## 2. Status fields

`data/levels/status.csv`, one row per course x level:
`unit_id, course_id, learner_level, status, mcva, content_version, rights_status, author, source_status, collection, wave, pilot,`
then 11 slot columns `slot_lesson_text, slot_nblm_audio_overview, slot_nblm_video_overview, slot_nblm_mind_map, slot_nblm_report,
slot_nblm_flashcards, slot_nblm_quiz, slot_nblm_infographic, slot_nblm_slide_deck, slot_image, slot_short_video`
(each: empty / draft / checked / validated / approved / quarantined).

* `status`: not_drafted / draft / checked / validated / approved, derived by the build from records; `mcva` is the letter M/C/V/A.
  Today: L1 637 Made; L2-L7 637 not drafted each; every slot empty.
* `wave`: A (91: Global, Career foundations, Enterprise software), B (242: India, UAE, Canada, Singapore, Netherlands, Europe,
  Australia, Brazil), C (304: Hong Kong, Cayman Islands, Mexico, Georgia and Israel). Proposed, not confirmed. `pilot`: yes for
  learn-flagship-gl-01 and learn-flagship-in-16-bookkeeping-and-accounting (proposed).
* `source_status`: what the groundwork file said (kept for reconciliation; it never sets `status`).
* `rights_status`: owned / licensed / pending / unknown. All 637 are `pending` until a person records the rights decision.

Counts per level and status: `data/levels/status.json` (`counts`). Public summary: `site/assets/levels/catalogue.json`.

## 3. Audit and receipt fields

Each line of `data/levels/ledger.jsonl` is one receipt:
`receipt_id, schema_version, tenant, target, from_status, to_status, actor {id, kind human|ai|system, lane}, at, evidence_ref, source_sha, note`.

Check, validation and approval records (`data/levels/checks.json`, `validations.json`, `approvals.json`):
`target, tenant, content_version, checker|validator|approver {id, kind}, at, evidence_ref`. The validator differs from the checker. A record counts only if the person is on
`data/levels/approvers.json`, is human, is not the author, is for tenant `hfl`, and matches the current `content_version`.

Held items: `data/levels/quarantine.json` (`file, target, reason`). Input pins: `data/levels/source_manifest.json` (sha256 per input file).

## 4. Controls Copilot can test against (register ids)

| Register | Control in code | Test |
|---|---|---|
| INT-01 | unknown/pending rights quarantined, never served | `RightsINT01`, `ContentDrops` |
| INT-04 | no self-check, no self-approval; Made -> Checked -> Validated -> Approved, validator not the checker | `NoSelfApprovalINT04`, `AuthorisedActionsOPS11` |
| LMS-06 | transcripts with audio/video, data table with infographic, alt text with images | `WavesAndSlots` |
| OPS-11 | human, named, same tenant, same version; AI never approves | `AuthorisedActionsOPS11` |
| OPS-10 | separate level, old-level and stack namespaces | `NamespacesOPS10` |
| EMS-02 | price only from approved snapshot via explicit map, else quote | `PricesEMS02` |
| LMS-03/04 | advancement needs a practical artefact checked by another person | `AdvancementLMS03` |
| LMS-05/OPS-05 | duplicate events counted once; stable receipt ids | `ReportingLMS05` |
| LMS-01 | public feeds carry no draft body, author or evidence | `PublicFeedsLMS01` |

Not covered in code yet (need systems that do not exist here): INT-02 tenant isolation at sign-in, INT-03 adapters, OPS-02
enquiry desk, OPS-03 failed-run retention, OPS-04 health probes, OPS-07 rollback, OPS-08 benchmarks, OPS-09 campus release.

## 5. What Copilot needs from people before anything moves

1. Names for `approvers.json` (reviewers, validators and approvers, each a person, not an AI).
2. A rights decision per source (the 637 OpenAI-drafted L1 units are `pending`).
3. Which of the three level-name sets is active (`level_names.json`).
5. Confirm the waves and pilot courses in `waves.json`.
4. Any list price mapping in `price_map.json`, only from formats already approved in `sector_prices_snapshot.json`.

## Learner portal and LX drafts (added 14 Dec 2026)
- Files to load into the SharePoint Learning Exchange, as drafts: `data/portal/lx-export/*.csv`. Column names match `data/portal/lx_lists.json`.
  Upsert on `IdempotencyKey`. Load nothing whose action is in `approval_actions` until its LX Approvals row is Approved by a person.
- Pathway 1 list ids 1-85 are not our course ids: join on `course_id` using `lx-pathway1-map.csv`. Ids 86-88 are duplicates of 78, 27 and 12.
- Rows carry member codes only (L-/A-/T-/U- plus four digits). Do not add names, emails or phone numbers.
- Decided Approvals rows come back into `data/portal/approvals_lx.json`; grants into `data/portal/grants.json`. The build refuses any grant
  that is not backed by an Approved row decided by someone else.
