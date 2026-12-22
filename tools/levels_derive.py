#!/usr/bin/env python3
"""Draft the L2-L7 units of each course from that course's own page (run again when course pages change).

  python3 -I tools/levels_derive.py --at 2026-12-22

Each course page teaches eight modules. The L1 unit of the groundwork covers module 1. This tool makes level N from
module N (N = 2..7): the module title becomes the reading focus, its opening lines the hook and idea, its worked example the
example, its activity the task, and its standard the evidence rule. The check question is the page's own quiz question for
that module where it has one, otherwise a question on the module's standard. The caution and the career connection are the
course's own, carried from its L1 unit. Nothing is invented: a course whose page lacks a module gets no unit for that level.

Writes data/levels/units-L2.json .. units-L7.json and adds one receipt per new or changed unit to ledger.jsonl.
The units are drafts (Made): rights stay 'pending' and no check, validation or approval is recorded, so nothing is served.
The level objectives for L3-L7 below are proposed here (the groundwork names only "L2: Compare concepts"); the owner confirms."""
import argparse, html, json, pathlib, re, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent))
import levels_core as L

SITE = L.ROOT / 'site'
AUTHOR = {'id': 'derived-from-course-modules-2026-12-22', 'kind': 'ai', 'lane': 'claude'}
LADDER = {  # level: (short name used in next_level, objective, reflection, assessment rule)
    'L2': ('Compare concepts', 'Compare related ideas and choose between them with a reason',
           'Which of the options here would you choose for your own case, and what evidence decided it?',
           'Pass this practice check only when the choice is stated, compared with one alternative and backed by evidence.'),
    'L3': ('Apply in a guided task', 'Apply the method to a realistic case with guidance',
           'Which step needed the most guidance, and what would let you do it alone next time?',
           'Pass this practice check only when the task is complete, each step is shown and the result meets the stated standard.'),
    'L4': ('Work independently and analyse', 'Carry out the work independently and analyse what the evidence shows',
           'What does your evidence show that you did not expect, and what does it not show?',
           'Pass this practice check only when the work was done unaided and the analysis separates what the evidence shows from what is assumed.'),
    'L5': ('Evaluate and improve', 'Evaluate results against a standard and improve the method',
           'Which part of your result falls short of the standard, and what one change would close the gap?',
           'Pass this practice check only when the result is judged against the standard and one improvement is made and re-tested.'),
    'L6': ('Design and guide others', 'Design the approach and guide another person through it',
           'What would another person get wrong when following your approach, and how would you prevent it?',
           'Pass this practice check only when another person can follow the approach and reach the standard with your guidance.'),
    'L7': ('Lead and set the standard', 'Set the standard, decide under uncertainty and lead the work',
           'Which decision here would you defend to a reviewer, and what would make you change it?',
           'Pass this practice check only when the decision, its evidence, its limits and the next action are recorded for a reviewer.'),
}
MODES = {'visual': 'Mark the focal detail in your exercise evidence.',
         'oral': 'Explain your answer and uncertainty to a peer in your own words.',
         'hands_on': 'Complete the activity and record what a reviewer can check.'}
BLOOM = 'Remember|Understand|Apply|Analyse|Analyze|Evaluate|Create'


def text(s):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', s))).strip()


def sentences(s):
    return [p.strip() for p in re.split(r'(?<=[.!?])\s+(?=[A-Z"\'\[(])', s) if p.strip()]


def cap(parts, limit):
    out = ''
    for p in parts:
        if out and len(out) + 1 + len(p) > limit:
            break
        out = (out + ' ' + p).strip()
    return out


def modules(course_id):
    """{n: dict(title, lead, example, activity, standard, quiz)} read from the course page; {} if the page has no modules."""
    f = SITE / f'{course_id}.html'
    if not f.exists():
        return {}
    x = text(f.read_text(encoding='utf-8'))
    quiz = {}
    for item in re.split(r'\bQ\d+\. ', x.split('Ten-question check')[-1])[1:]:  # one question at a time, so a tag never crosses questions
        m = re.match(r'(.*?) Model answer: (.*?) \(Covered in module (\d)', item)
        if m:
            quiz.setdefault(int(m.group(3)), (m.group(1).strip(), m.group(2).strip()))
    body = x.split('Ten-question check')[0]
    parts = re.split(r'\bModule (\d) ', body)
    out = {}
    for n, b in zip(parts[1::2], parts[2::2]):
        n = int(n)
        m = re.match(rf'(.*?) \d+(?:\.\d+)? h (?:{BLOOM}) (.*)', b)
        if n in out or not m:
            continue
        title, rest = m.groups()
        w = re.search(r'^(.*?) Worked example\. (.*?) Activity\. (.*?) Standard to meet\. (.*?)(?= How you are checked|$)', rest)
        if not w:
            continue
        lead, example, activity, standard = (g.strip() for g in w.groups())
        lead = re.sub(r'^L\d [A-Z][a-z]+ (?=[A-Z])', '', lead)  # some pages print a level label before the module text
        out[n] = dict(title=title.strip(), lead=lead, example=example, activity=activity, standard=standard, quiz=quiz.get(n))
    return out


def make_unit(l1, lvl, m):
    n = int(lvl[1])
    lead = sentences(m['lead'])
    if len(lead) < 2 or not m['example'] or not m['activity'] or not m['standard']:
        return None
    name, objective, reflection, rule = LADDER[lvl]
    q, a = m['quiz'] or (f'What must your work show to meet the standard for "{m["title"]}"?', m['standard'])
    nxt = L.next_level(lvl) if lvl != 'L7' else None
    body = dict(
        objective=objective, reading_focus=m['title'], prerequisite=f'Level {n - 1} of this course.',
        hook=lead[0], idea=cap(lead[1:], 420), example=cap(sentences(m['example']), 520), try_it=m['activity'],
        caution=l1['body']['caution'], reflection=reflection, check=q, answer=a, learning_modes=MODES,
        evidence_to_save=f'The completed activity, meeting this standard: {m["standard"]}',
        assessment_rule=rule + ' This is not certification.',
        next_level=(f'{nxt}: {LADDER[nxt][0]}' if nxt else 'This is the highest level of this course.'),
        career_connection=l1['body']['career_connection'])
    u = dict(unit_id=L.unit_id(l1['course_id'], lvl), course_id=l1['course_id'], title=l1['title'], lesson_title=m['title'],
             collection=l1['collection'], learner_level=lvl, level_label_source=None, legacy_level=None, stack_layer=None,
             audience=['learner'], surface='web', phase=None, delivery_permission='digital_preview', rights_status='pending',
             author=AUTHOR, draft_label_source=f'derived from module {n} of the course page', price_source=l1.get('price_source'),
             source=dict(l1['source'], module=n), body=body)
    u['content_version'] = L.content_version(u)
    return L.validate_unit(u)


def main(argv):
    ap = argparse.ArgumentParser()
    ap.add_argument('--at', required=True)
    a = ap.parse_args(argv)
    l1 = L.load('units-L1.json')
    ledger = L.load_jsonl('ledger.jsonl')
    known = {(r['target'], r.get('note', '')) for r in ledger}
    new_receipts, report = [], {}
    cache = {u['course_id']: modules(u['course_id']) for u in l1['units']}
    for lvl in L.LEARNER_LEVELS[1:]:
        units = []
        for u1 in l1['units']:
            m = cache[u1['course_id']].get(int(lvl[1]))
            u = make_unit(u1, lvl, m) if m else None
            if not u:
                report.setdefault(lvl, []).append(u1['course_id'])
                continue
            units.append(u)
            note = f'derived from course page module {lvl[1]}; draft only; version {u["content_version"]}'
            if (u['unit_id'], note) not in known:
                new_receipts.append(L.receipt(u['unit_id'], 'not_drafted', 'draft', AUTHOR, a.at, f'units-{lvl}.json#{u["unit_id"]}',
                                              l1['source_sha'], note))
        doc = dict(schema_version=L.SCHEMA_VERSION, source_sha=l1['source_sha'],
                   _note=f'{lvl} drafts made by tools/levels_derive.py from module {lvl[1]} of each course page. Drafts only: rights '
                         'pending, no check or approval. The level objective is proposed and awaits the owner.',
                   units=units)
        (L.DATA / f'units-{lvl}.json').write_text(json.dumps(doc, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
        print(f'{lvl}: {len(units)} units, {len(report.get(lvl, []))} courses without module {lvl[1]}')
    if new_receipts:
        with (L.DATA / 'ledger.jsonl').open('a', encoding='utf-8') as f:
            for r in new_receipts:
                f.write(json.dumps(r, ensure_ascii=False, sort_keys=True) + '\n')
    (L.DATA / 'levels_derive_report.json').write_text(json.dumps(dict(at=a.at, not_derived=report), indent=1) + '\n', encoding='utf-8')
    print(f'{len(new_receipts)} receipts added')


if __name__ == '__main__':
    main(sys.argv[1:])
