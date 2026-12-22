#!/usr/bin/env python3
"""Tests for the course levels data layer (tools/levels_core.py, tools/build_levels.py, tools/levels_ingest.py).

Run from the repo root:  python3 -m unittest tests/test_levels.py -v
Each test names the acceptance test it covers from the historical automation register (INT, LMS, EMS, OPS ids).
Standard library only; no network; nothing is written outside a temporary folder."""
import copy, json, pathlib, sys, tempfile, unittest
ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools'))
import levels_core as L  # noqa: E402

UNITS = json.loads((ROOT / 'data/levels/units-L1.json').read_text(encoding='utf-8'))['units']
PRICES = json.loads((ROOT / 'data/levels/sector_prices_snapshot.json').read_text(encoding='utf-8'))
APPROVERS = {'reviewers': [{'id': 'reviewer-a', 'kind': 'human'}], 'validators': [{'id': 'validator-c', 'kind': 'human'}],
             'approvers': [{'id': 'approver-b', 'kind': 'human'}]}


def unit(**kw):
    u = copy.deepcopy(UNITS[0])
    u.update(kw)
    u['content_version'] = L.content_version(u)
    return u


def check(u, who='reviewer-a', kind='human', **kw):
    r = dict(target=u['unit_id'], tenant='hfl', content_version=u['content_version'], checker={'id': who, 'kind': kind})
    r.update(kw)
    return r


def validation(u, who='validator-c', kind='human', **kw):
    r = dict(target=u['unit_id'], tenant='hfl', content_version=u['content_version'], validator={'id': who, 'kind': kind})
    r.update(kw)
    return r


def full(u):
    """check, approval, approvers, validation records for a fully passed item"""
    return [check(u)], [approval(u)], APPROVERS, [validation(u)]


def approval(u, who='approver-b', kind='human', **kw):
    r = dict(target=u['unit_id'], tenant='hfl', content_version=u['content_version'], approver={'id': who, 'kind': kind})
    r.update(kw)
    return r


class ImportedData(unittest.TestCase):
    def test_637_l1_units_validate(self):
        self.assertEqual(len(UNITS), 637)
        for u in UNITS:
            L.validate_unit(u)
        self.assertEqual(len({u['unit_id'] for u in UNITS}), 637)

    def test_nothing_is_checked_or_approved_without_records(self):
        """Gate status: a saved draft counts as Made; nothing is Checked or Approved without a record."""
        for u in UNITS:
            self.assertEqual(L.derive_status(u, [], [], APPROVERS), 'draft')
        status = json.loads((ROOT / 'data/levels/status.json').read_text())
        self.assertEqual(status['counts']['L1'], {'not_drafted': 0, 'draft': 637, 'checked': 0, 'validated': 0, 'approved': 0})
        # L2-L7 drafts are derived from the course pages (tools/levels_derive.py); a course without that module stays not drafted
        report = json.loads((ROOT / 'data/levels/levels_derive_report.json').read_text())['not_derived']
        for lvl in L.LEARNER_LEVELS[1:]:
            missing = len(report.get(lvl, []))
            self.assertEqual(status['counts'][lvl], {'not_drafted': missing, 'draft': 637 - missing, 'checked': 0, 'validated': 0, 'approved': 0})

    def test_derived_levels_are_drafts_that_cannot_be_served(self):
        """L2-L7 units made from the course pages validate, keep rights pending and are never publishable without records."""
        seen = 0
        for lvl in L.LEARNER_LEVELS[1:]:
            for u in json.loads((ROOT / f'data/levels/units-{lvl}.json').read_text())['units']:
                L.validate_unit(u)
                self.assertEqual((u['learner_level'], u['rights_status'], u['author']['kind']), (lvl, 'pending', 'ai'))
                self.assertEqual(u['source']['module'], int(lvl[1]))
                self.assertTrue(all(u['body'][k] for k in ('reading_focus', 'hook', 'idea', 'example', 'try_it', 'check', 'answer')))
                status = L.derive_status(u, [], [], APPROVERS)
                self.assertEqual(status, 'draft')
                self.assertFalse(L.can_publish(u, status))
                seen += 1
        self.assertEqual(seen, 3805)

    def test_imported_rights_are_pending(self):
        """INT-01: imported drafts carry no rights decision yet, so none can be served."""
        self.assertTrue(all(u['rights_status'] == 'pending' for u in UNITS))

    def test_status_text_approved_in_a_source_file_is_not_importable(self):
        """INT-04 / OPS-11: a source table cannot make anything approved; only a record can."""
        import levels_ingest
        with tempfile.TemporaryDirectory() as d:
            p = pathlib.Path(d) / 's.html'
            p.write_text('<table><tr data-course><td>X</td><td>Global</td>' + '<td>Approved</td>' * 7 + '</tr></table>')
            with self.assertRaises(SystemExit):
                levels_ingest.read_status(p)


class LevelNames(unittest.TestCase):
    def test_names_are_swappable_labels_keyed_on_numbers(self):
        cfg = json.loads((ROOT / 'data/levels/level_names.json').read_text(encoding='utf-8'))
        for name in cfg['sets']:
            names = L.level_names(dict(cfg, active=name))
            self.assertEqual(list(names), L.LEARNER_LEVELS)
        self.assertEqual(L.level_names(dict(cfg, active='mandate_2026_12_14'))['L3'][0], 'Earner')
        self.assertEqual(L.level_names(dict(cfg, active='gemini_2026_12_14'))['L2'][0], 'Viveka')
        self.assertEqual(len(cfg['sets']), 3)
        for u in UNITS[:5]:
            self.assertEqual(u['learner_level'], 'L1')

    def test_no_guarantee_wording_on_pages(self):
        import re
        for fn in ('course-levels.html', 'course-levels-browse.html'):
            t = (ROOT / 'site' / fn).read_text(encoding='utf-8').lower()
            for bad in ('guaranteed job', 'guaranteed income', 'job guarantee', 'accredited', 'world-class', 'best in'):
                self.assertNotIn(bad, t, fn)


class WavesAndSlots(unittest.TestCase):
    def test_proposed_waves_split_91_242_304(self):
        import collections
        waves = json.loads((ROOT / 'data/levels/waves.json').read_text())
        courses = json.loads((ROOT / 'data/levels/courses.json').read_text())['courses']
        n = collections.Counter(L.wave_of(c['collection'], waves) for c in courses)
        self.assertEqual(dict(n), {'A': 91, 'B': 242, 'C': 304})
        self.assertEqual(waves['status'], 'proposed')

    def test_status_csv_has_mcva_wave_and_eleven_slot_columns(self):
        import csv
        rows = list(csv.DictReader((ROOT / 'data/levels/status.csv').open(encoding='utf-8')))
        self.assertEqual(len(rows), 637 * 7)
        self.assertEqual(len([k for k in rows[0] if k.startswith('slot_')]), 11)
        self.assertEqual({r['mcva'] for r in rows if r['learner_level'] == 'L1'}, {'M'})
        self.assertTrue(all(r['slot_nblm_quiz'] == 'empty' for r in rows))

    def test_media_needs_transcript_and_infographic_needs_table(self):
        """LMS-06: text alternatives travel with media."""
        cs = {UNITS[0]['course_id']}
        a = drop(slot='nblm_audio_overview', producer={'id': 'n', 'kind': 'ai', 'lane': 'gemini_notebooklm'})
        with self.assertRaises(L.LevelError):
            L.validate_drop(a, cs)
        L.validate_drop(dict(a, transcript='full text'), cs)
        with self.assertRaises(L.LevelError):
            L.validate_drop(drop(slot='nblm_infographic'), cs)

    def test_flashcards_need_front_back_and_source(self):
        cs = {UNITS[0]['course_id']}
        bad = drop(slot='nblm_flashcards', asset={'kind': 'text', 'value': json.dumps([{'front': 'a', 'back': 'b'}])})
        with self.assertRaises(L.LevelError):
            L.validate_drop(bad, cs)
        ok = drop(slot='nblm_flashcards', asset={'kind': 'text', 'value': json.dumps([{'front': 'a', 'back': 'b', 'source_ref': 'L1#idea'}])})
        L.validate_drop(ok, cs)


class PublicFeedsLMS01(unittest.TestCase):
    """LMS-01: anonymous browse returns approved previews only and no private record."""
    feed = json.loads((ROOT / 'site/assets/levels/catalogue.json').read_text(encoding='utf-8'))

    def test_feed_has_no_draft_body(self):
        served = '\n'.join(p.read_text(encoding='utf-8', errors='replace') for p in
                           [ROOT / 'site/assets/levels/catalogue.json', ROOT / 'site/assets/levels/content-slots.json',
                            ROOT / 'site/course-levels.html', ROOT / 'site/course-levels-browse.html'])
        for u in UNITS[:60]:
            for k in ('hook', 'try_it', 'answer'):
                self.assertNotIn(u['body'][k], served, f'draft text of {u["unit_id"]} leaked into a served file')
        for key in ('"body"', '"author"', '"evidence_to_save"', 'openai-groundwork'):
            self.assertNotIn(key, served)

    def test_no_level_marked_public(self):
        for c in self.feed['courses']:
            for lv in c['levels'].values():
                self.assertNotIn('public_body', lv)

    def test_every_course_has_pathway_and_floors(self):
        """EMS-01: one route per course, with marketplace and workplace floors; a route, not a job or an order."""
        for c in self.feed['courses']:
            pw = c['pathway']
            self.assertIsNotNone(pw, c['course_id'])
            self.assertTrue(pw['marketplace'].startswith('https://hfl-phygital-markets.com/d-'))
            self.assertTrue(pw['workplace'].endswith('-workplace.html'))
            self.assertIn(pw['match'], ('keyword', 'override'))


class RightsINT01(unittest.TestCase):
    def test_unknown_rights_fixture_is_quarantined(self):
        """INT-01: a test fixture with no rights status is quarantined and never retrieved."""
        items = [dict(unit_id='a', rights_status='owned'), dict(unit_id='b'), dict(unit_id='c', rights_status='unknown'),
                 dict(unit_id='d', rights_status='pending')]
        ok, q = L.partition_by_rights(items)
        self.assertEqual([i['unit_id'] for i in ok], ['a'])
        self.assertEqual([i['unit_id'] for i in q], ['b', 'c', 'd'])

    def test_approved_but_unknown_rights_never_published(self):
        u = unit(rights_status='unknown')
        st = L.derive_status(u, *full(u))
        self.assertEqual(st, 'approved')
        self.assertFalse(L.can_publish(u, st))

    def test_fully_cleared_unit_can_publish(self):
        u = unit(rights_status='owned')
        st = L.derive_status(u, *full(u))
        self.assertTrue(L.can_publish(u, st))


class NoSelfApprovalINT04(unittest.TestCase):
    def test_author_cannot_approve_own_change(self):
        """INT-04: an author attempts to approve their own change: deny; no public record appears."""
        u = unit(author={'id': 'approver-b', 'kind': 'human'}, rights_status='owned')
        with self.assertRaises(L.LevelError):
            L.validate_approval(approval(u), u, APPROVERS, [check(u)], [validation(u)])
        st = L.derive_status(u, [check(u)], [approval(u)], APPROVERS, [validation(u)])
        self.assertEqual(st, 'validated')
        self.assertFalse(L.can_publish(u, st))

    def test_author_cannot_check_own_work(self):
        u = unit(author={'id': 'reviewer-a', 'kind': 'human'})
        with self.assertRaises(L.LevelError):
            L.validate_check(check(u), u, APPROVERS)
        self.assertEqual(L.derive_status(u, [check(u)], [], APPROVERS), 'draft')

    def test_approval_needs_a_check_first(self):
        u = unit()
        self.assertEqual(L.derive_status(u, [], [approval(u)], APPROVERS), 'draft')


class AuthorisedActionsOPS11(unittest.TestCase):
    def test_stale_approval_never_reaches_approved(self):
        """OPS-11: a stale approval (made for an older version) never reaches an action stage."""
        u = unit()
        stale = approval(u, content_version='0' * 16)
        self.assertNotEqual(L.derive_status(u, [check(u)], [stale], APPROVERS, [validation(u)]), 'approved')

    def test_wrong_tenant_approval_never_reaches_approved(self):
        u = unit()
        self.assertNotEqual(L.derive_status(u, [check(u)], [approval(u, tenant='other')], APPROVERS, [validation(u)]), 'approved')

    def test_ai_cannot_check_or_approve(self):
        u = unit()
        ai = {'reviewers': [{'id': 'bot', 'kind': 'ai'}], 'approvers': [{'id': 'bot', 'kind': 'ai'}]}
        self.assertEqual(L.derive_status(u, [check(u, 'bot', 'ai')], [approval(u, 'bot', 'ai')], ai), 'draft')

    def test_unlisted_approver_rejected(self):
        u = unit()
        self.assertEqual(L.derive_status(u, [check(u)], [approval(u, 'someone-else')], APPROVERS, [validation(u)]), 'validated')

    def test_editing_content_drops_old_approval(self):
        u = unit()
        recs = full(u)
        self.assertEqual(L.derive_status(u, *recs), 'approved')
        edited = copy.deepcopy(u)
        edited['body']['hook'] = 'changed'
        edited['content_version'] = L.content_version(edited)
        self.assertEqual(L.derive_status(edited, *recs), 'draft')

    def test_approval_without_validation_stops_at_checked(self):
        """MCVA: Approve needs Validate, which needs Check."""
        u = unit()
        self.assertEqual(L.derive_status(u, [check(u)], [approval(u)], APPROVERS, []), 'checked')

    def test_validator_must_differ_from_checker(self):
        u = unit()
        same = {'reviewers': [], 'validators': [{'id': 'p', 'kind': 'human'}], 'approvers': [{'id': 'approver-b', 'kind': 'human'}]}
        self.assertEqual(L.derive_status(u, [check(u, 'p')], [approval(u)], same, [validation(u, 'p')]), 'checked')

    def test_ai_validator_rejected(self):
        u = unit()
        self.assertEqual(L.derive_status(u, [check(u)], [], APPROVERS, [validation(u, 'validator-c', 'ai')]), 'checked')

    def test_unit_cannot_carry_its_own_status(self):
        with self.assertRaises(L.LevelError):
            L.validate_unit(dict(unit(), status='approved'))


class NamespacesOPS10(unittest.TestCase):
    def test_learner_level_in_stack_field_rejected(self):
        """OPS-10: schema rejects mixing learner level ids with infrastructure stages."""
        with self.assertRaises(L.LevelError):
            L.check_namespace('stack_layer', 'L3')
        with self.assertRaises(L.LevelError):
            L.check_namespace('learner_level', 'STK-INGEST')
        with self.assertRaises(L.LevelError):
            L.check_namespace('learner_level', 'OLD-L2')
        with self.assertRaises(L.LevelError):
            L.check_namespace('legacy_level', 'L2')

    def test_unit_with_mixed_ids_fails_validation(self):
        for bad in (dict(stack_layer='L1'), dict(legacy_level='STK-STORE'), dict(learner_level='L8')):
            u = unit(**bad)
            with self.assertRaises(L.LevelError, msg=str(bad)):
                L.validate_unit(u)

    def test_separate_fields_accept_their_own_ids(self):
        L.validate_unit(unit(legacy_level='OLD-L2', stack_layer='STK-ANALYSE'))

    def test_drop_with_stack_id_as_level_rejected(self):
        d = drop(learner_level='STK-ENGINE')
        with self.assertRaises(L.LevelError):
            L.validate_drop(d, {UNITS[0]['course_id']})


class PricesEMS02(unittest.TestCase):
    cid = UNITS[0]['course_id']

    def test_marker_and_empty_map_give_quote(self):
        """EMS-02: a missing fee is shown as quote, never a guessed number."""
        self.assertEqual(UNITS[0]['price_source'], '[price]')
        self.assertEqual(L.resolve_price(self.cid, 'L1', {'by_level': {}, 'map': {}}, PRICES)['mode'], 'quote')
        self.assertEqual(L.resolve_price(self.cid, 'L1', None, PRICES)['mode'], 'quote')

    def test_unknown_format_or_switched_off_gives_quote(self):
        self.assertEqual(L.resolve_price(self.cid, 'L1', {'by_level': {'L1': 'gold course'}}, PRICES)['mode'], 'quote')
        off = dict(PRICES, apply=False)
        self.assertEqual(L.resolve_price(self.cid, 'L1', {'by_level': {'L1': 'foundation course'}}, off)['mode'], 'quote')

    def test_explicit_mapping_uses_the_approved_figure_only(self):
        p = L.resolve_price(self.cid, 'L1', {'map': {f'{self.cid}--L1': 'foundation course'}}, PRICES)
        self.assertEqual((p['mode'], p['aed'], p['inr']), ('list', PRICES['formats']['foundation course']['aed'], PRICES['formats']['foundation course']['inr']))
        self.assertEqual(L.resolve_price(self.cid, 'L2', {'map': {f'{self.cid}--L1': 'foundation course'}}, PRICES)['mode'], 'quote')

    def test_no_price_in_served_feed(self):
        feed = json.loads((ROOT / 'site/assets/levels/catalogue.json').read_text(encoding='utf-8'))
        self.assertTrue(all(lv['price'] == 'quote' for c in feed['courses'] for lv in c['levels'].values()))


class AdvancementLMS03(unittest.TestCase):
    def test_quiz_only_cannot_advance(self):
        """LMS-03: a user with only a quiz completion cannot advance through a practical evidence gate."""
        ev = [dict(learner_id='p1', learner_level='L1', kind='quiz', score=100)]
        self.assertFalse(L.can_advance('p1', 'L1', ev)[0])

    def test_self_checked_artefact_cannot_advance(self):
        ev = [dict(learner_id='p1', learner_level='L1', kind='artefact', checked_by={'id': 'p1', 'kind': 'human'})]
        self.assertFalse(L.can_advance('p1', 'L1', ev)[0])

    def test_ai_checked_artefact_cannot_advance(self):
        ev = [dict(learner_id='p1', learner_level='L1', kind='artefact', checked_by={'id': 'bot', 'kind': 'ai'})]
        self.assertFalse(L.can_advance('p1', 'L1', ev)[0])

    def test_artefact_checked_by_another_person_advances(self):
        """LMS-04: assessment contains an observable artefact."""
        ev = [dict(learner_id='p1', learner_level='L1', kind='quiz'),
              dict(learner_id='p1', learner_level='L1', kind='artefact', checked_by={'id': 'mentor-9', 'kind': 'human'})]
        self.assertTrue(L.can_advance('p1', 'L1', ev)[0])
        self.assertEqual(L.next_level('L1'), 'L2')
        self.assertIsNone(L.next_level('L7'))

    def test_evidence_for_another_level_does_not_count(self):
        ev = [dict(learner_id='p1', learner_level='L2', kind='artefact', checked_by={'id': 'mentor-9', 'kind': 'human'})]
        self.assertFalse(L.can_advance('p1', 'L1', ev)[0])


class ReportingLMS05(unittest.TestCase):
    def test_duplicate_completion_events_do_not_inflate(self):
        """LMS-05: duplicate completion events do not inflate MIS."""
        ev = [dict(event_id='e1'), dict(event_id='e2'), dict(event_id='e1')]
        self.assertEqual(len(L.dedupe_events(ev)), 2)

    def test_receipts_are_stable_and_unique(self):
        """OPS-05: every status change has a receipt id Copilot can book against."""
        a = L.receipt('x--L1', 'not_drafted', 'draft', {'id': 'p', 'kind': 'ai'}, '2026-12-13', 'ref', 'sha')
        b = L.receipt('x--L1', 'not_drafted', 'draft', {'id': 'p', 'kind': 'ai'}, '2026-12-13', 'ref', 'sha')
        c = L.receipt('y--L1', 'not_drafted', 'draft', {'id': 'p', 'kind': 'ai'}, '2026-12-13', 'ref', 'sha')
        self.assertEqual(a['receipt_id'], b['receipt_id'])
        self.assertNotEqual(a['receipt_id'], c['receipt_id'])
        ledger = [json.loads(l) for l in (ROOT / 'data/levels/ledger.jsonl').read_text().splitlines()]
        self.assertEqual(len(ledger), 637 + 3805)  # 637 L1 imports and one receipt per derived L2-L7 draft
        self.assertEqual(len({r['receipt_id'] for r in ledger}), 637 + 3805)


def drop(**kw):
    d = dict(course_id=UNITS[0]['course_id'], learner_level='L1', slot='nblm_mind_map', created_at='2026-12-14',
             producer={'id': 'notebooklm-run-1', 'kind': 'ai', 'lane': 'gemini_notebooklm'}, rights_status='unknown',
             asset={'kind': 'url', 'value': 'https://example.invalid/mind-map.png'})
    d.update(kw)
    return d


class ContentDrops(unittest.TestCase):
    def test_slots_cover_lesson_text_eight_notebooklm_outputs_image_and_video(self):
        self.assertEqual(len([s for s in L.SLOTS if s.startswith('nblm_')]), 8)
        for s in ('lesson_text', 'image', 'short_video'):
            self.assertIn(s, L.SLOTS)

    def test_wrong_lane_rejected(self):
        with self.assertRaises(L.LevelError):
            L.validate_drop(drop(producer={'id': 'x', 'kind': 'ai', 'lane': 'openai'}), {UNITS[0]['course_id']})

    def test_unknown_course_rejected(self):
        with self.assertRaises(L.LevelError):
            L.validate_drop(drop(course_id='no-such-course'), {UNITS[0]['course_id']})

    def test_build_quarantines_unknown_rights_and_hides_asset(self):
        """INT-01 end to end: a dropped item with unknown rights shows as quarantined and its asset is not served."""
        import build_levels as BL
        with tempfile.TemporaryDirectory() as tmp:
            old = L.DATA
            try:
                L.DATA = pathlib.Path(tmp)
                p = L.DATA / 'content' / UNITS[0]['course_id'] / 'L1' / 'nblm_mind_map.json'
                p.parent.mkdir(parents=True)
                p.write_text(json.dumps(drop()))
                bad = L.DATA / 'content' / UNITS[0]['course_id'] / 'L1' / 'image.json'
                bad.write_text(json.dumps(drop(slot='image')))  # wrong lane for image
                drops, q = BL.load_drops({UNITS[0]['course_id']})
            finally:
                L.DATA = old
        self.assertEqual(len(drops), 1)
        self.assertEqual(len(q), 2)
        it = drops[0][1]
        self.assertFalse(L.can_publish(it, L.derive_status(it, [], [], APPROVERS)))


if __name__ == '__main__':
    unittest.main()
