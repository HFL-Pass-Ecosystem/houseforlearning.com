#!/usr/bin/env python3
"""Skill courses: practical courses that serve every sector (test and job entry skills, electronics workshop skills),
plus the hub page skill-courses.html.  Text: tools/skill_courses.json.
The final-check questions are NOT here and must never be added to this repository (docs/assessment-key-incident.md).
Also keeps one marked card on courses-hub.html and marked links on the electronics sector course.
Idempotent.  Run from the repo root, after build_sector_courses.py:  python3 tools/build_skill_courses.py"""
import html, json, re
import build_full_courses as B
import build_sector_courses as C

S, e, BASE = B.S, html.escape, C.BASE
HUB = 'skill-courses.html'
COURSES = json.load(open(B.R / 'tools/skill_courses.json', encoding='utf-8'))
GROUPS = list(dict.fromkeys(c['group'] for c in COURSES))
ABOUT = {
    'Tests and job entry': 'Skills shared by most entrance, public service, bank and employer tests, and by the interview that follows.',
    'Electronics workshop': 'For people who design, buy, store or assemble circuit boards.',
}
NOTES = {
    'Tests and job entry': 'Test bodies change their subjects, marking and dates. Always check the current official notice. '
                           'This course is independent: it is not approved by any test body and does not promise a score, a place or a job.',
    'Electronics workshop': 'Limits differ by board maker, product and industry standard. Follow the current data sheet and your employer\'s procedure before you act.',
}
ELECTRONICS = 'learn-sector-17-electronics-and-semiconductor-manufacturing.html'


def ladder(c):
    t = [C.low(m['title']) for m in c['modules']]
    steps = [f'Explain {t[0]} in everyday words', f'Recognise good and poor practice in {t[1]}',
             f'Do the activities on {t[2]} and {t[3]} with a mentor checking',
             'Finish all eight modules, meet the course standard and pass the final check. This course takes you here',
             f'Repeat the course task in three different settings and guide another learner through {t[5]}',
             f'Set the standard for {t[6]} in a team and review the work of others',
             'Improve the method itself, publish what you learned and train the people who assess']
    return '<ul class="blm">' + ''.join(f'<li><span class="bz">{e(a)}</span> {e(b)}.</li>' for a, b in zip(C.LEVELS, steps)) + '</ul>'


def cards(rows):
    return '<ul class="cgrid">' + ''.join(f'<li class="cc"><a href="{c["file"]}"><h3>{e(c["name"])}</h3><p>{e(c["desc"])}</p></a></li>' for c in rows) + '</ul>'


def course_page(c):
    hours = sum(m['hours'] for m in c['modules'])
    about = B.sec('', 'ab', 'about this course', 'What you will be able to do',
        f'<div class="cb-facts"><span class="pill lv">Up to L4 Practitioner</span><span class="pill">8 modules, {hours} hours</span>'
        '<span class="pill">Self-paced with peer circle</span><span class="pill">No earlier course needed</span></div>'
        + '<ul class="blm">' + ''.join(f'<li><span class="bz">{e(m["verb"])}</span> {e(m["title"])}: {e(C.low(m["standard"]))}</li>' for m in c['modules']) + '</ul>'
        + '<h3 class="ws-h3">Your final task</h3><div class="tcs">'
        + f'<div><h4>Task</h4><p>{e(c["task"])}.</p></div><div><h4>Condition</h4><p>{e(c["condition"])}.</p></div><div><h4>Standard</h4><p>{e(c["standard"])}.</p></div></div>'
        + f'<p><strong>Who it is for:</strong> {e(c["who"])}.</p>')
    lessons = B.sec('alt', 'md', 'lesson by lesson', '8 modules with worked examples',
        '<p>People, firms and figures in the worked examples are invented for practice.</p>' + ''.join(C.module_html(i, m) for i, m in enumerate(c['modules'], 1)))
    check = B.sec('', 'as', 'assessment', 'How you are checked',
        '<p>Two peers and one mentor mark your final task with this rubric. You pass when no line stays at "Not yet".</p>' + C.rubric(c)
        + '<h3 class="ws-h3">Ten-question final check</h3><p>After the modules, answer ten questions in your member account. You need 70 percent and may try again. '
        + f'<a href="quiz.html?course={c["file"]}">Open the final check</a>.</p>')
    grow = B.sec('alt', 'lad', 'levels L1 to L7', 'Your ladder in this skill', ladder(c)
        + '<h3 class="ws-h3">Use it at work</h3>'
        + f'<p>Keep the finished work as proof of skill: "{e(c["task"])}". Show it on your <a href="workplace.html">Workplace</a> page, and see which careers use it in the <a href="pathways-atlas.html">pathway atlas</a>.</p>'
        + f'<p class="ws-note">General education, version 1, December 2026. {e(NOTES[c["group"]])}</p>')
    rest = [o for o in COURSES if o['group'] == c['group'] and o is not c]
    extra = f'<p><a href="{ELECTRONICS}">Take the full electronics and semiconductor course</a></p>' if c['group'] == 'Electronics workshop' else ''
    more = B.sec('', 'nx', 'next', 'More in ' + C.low(c['group']), cards(rest) + extra + f'<p><a class="btn" href="{HUB}">All skill courses</a></p>')
    B.page(c['file'], c['name'], c['desc'], c['name'], e(c['desc']), about + lessons + check + grow + more,
           B.crumb(('Courses', 'courses-hub.html'), ('Skill courses', HUB), (c['name'], None)), kicker='skill course')
    url = BASE + c['file']
    C.set_head(c['file'], C.page_title(c['name']), c['desc'], [
        {'@type': 'Course', '@id': url + '#course', 'url': url, 'name': c['name'], 'description': c['desc'], 'inLanguage': 'en',
         'provider': {'@type': 'Organization', 'name': 'House for Learning', 'url': BASE},
         'educationalLevel': 'Beginner to practitioner', 'about': c['name'], 'teaches': [m['title'] for m in c['modules']],
         'audience': {'@type': 'EducationalAudience', 'audienceType': c['who']},
         'hasCourseInstance': {'@type': 'CourseInstance', 'courseMode': 'Online', 'courseWorkload': f'PT{hours}H'},
         'isAccessibleForFree': False, 'hasPart': {'@type': 'WebPageElement', 'isAccessibleForFree': False, 'cssSelector': '.mod'}},
        C.crumbs_ld([('Home', ''), ('Skill courses', HUB), (c['name'], c['file'])])])


def hub_page():
    title = 'Skill courses: tests, interviews and electronics | HFL'
    desc = 'Practical skill courses for test takers, job seekers and electronics workshops: number skills, reasoning, data, English, interviews and circuit boards.'
    body = ''.join(B.sec('alt' if i % 2 else '', f'g{i + 1}', 'skill courses', g, f'<p>{e(ABOUT[g])}</p>' + cards([c for c in COURSES if c['group'] == g]))
                   for i, g in enumerate(GROUPS))
    body += B.sec('', 'sx', 'next', 'Choose a sector as well', f'<p>Skills open the door and sector knowledge keeps it open. <a href="{C.HUB}">See the 70 sector courses</a>.</p>')
    B.page(HUB, 'Skill courses', desc, 'Skills that serve every sector',
           'Each course has eight modules with worked examples, a practical final task and a ten-question final check.',
           body, B.crumb(('Courses', 'courses-hub.html'), ('Skill courses', None)), kicker='skill courses')
    C.set_head(HUB, title, desc, [
        {'@type': 'ItemList', 'name': 'Skill courses', 'numberOfItems': len(COURSES), 'itemListElement': [
            {'@type': 'ListItem', 'position': i, 'url': BASE + c['file'], 'name': c['name']} for i, c in enumerate(COURSES, 1)]},
        C.crumbs_ld([('Home', ''), ('Skill courses', HUB)])])


def link_pages():
    hub = S / 'courses-hub.html'
    h = re.sub(r'<li class="cc" data-skill-courses>.*?</li>', '', hub.read_text(encoding='utf-8'), flags=re.S)
    card = f'<li class="cc" data-skill-courses><a href="{HUB}"><h3>Skill courses</h3><p>Tests, interviews, English, data and circuit boards</p></a></li>'
    hub.write_text(h.replace('<ul class="cgrid">', '<ul class="cgrid">' + card, 1), encoding='utf-8')
    f = S / ELECTRONICS
    t = re.sub(r'<p data-skill-courses>.*?</p>', '', f.read_text(encoding='utf-8'), flags=re.S)
    links = ' and '.join(f'<a href="{c["file"]}">{e(c["name"])}</a>' for c in COURSES if c['group'] == 'Electronics workshop')
    old = f'<p><a class="btn" href="{C.HUB}">All 70 sector courses</a></p>'
    assert t.count(old) == 1, 'the electronics course page has changed'
    f.write_text(t.replace(old, f'<p data-skill-courses><strong>Go deeper:</strong> {links}.</p>' + old), encoding='utf-8')


def main():
    for c in COURSES:
        assert len(c['modules']) == 8, c['name']
        assert not {'quiz', 'answers', 'answer_key'} & set(c), 'final-check content must stay out of the repository'
        course_page(c)
    hub_page()
    link_pages()
    print(len(COURSES), 'skill courses and', HUB)


if __name__ == '__main__':
    main()
