"""The parts of a course page that opens: outline, free first lesson with check questions, and the next step.
Data: one JSON list per site, made from the course texts by export.py in the project folder. It holds the outline of every course and the
first lesson of those that need no specialist reader. The other lessons belong to the members' area and are never put in this repository."""
import html
import re

e = html.escape


def txt(s):
    """One line of text: `code`, **bold** and *italic*. A star that stands for "times" or for "any file" stays a star."""
    code = []
    s = re.sub(r'`([^`\n]+)`', lambda m: code.append(e(m.group(1), quote=False)) or '\0%d\0' % (len(code) - 1), s)
    s = re.sub(r'\*\*(.+?)\*\*', r'<b>\1</b>', e(s, quote=False))
    s = re.sub(r'(?<![\w*])\*(-?\w(?:[^*\n]*[^\s*])?)\*(?![\w*])', r'<i>\1</i>', s)
    return re.sub('\0(\\d+)\0', lambda m: '<code>%s</code>' % code[int(m.group(1))], s)


def rich(t, h='h3'):
    """Our small text format: ### heading, - list, 1. list, | table, and paragraphs that keep their line breaks."""
    out = []
    for i, part in enumerate(re.split(r'^```\w*\n(.*?)\n?^```[ \t]*$', t.strip(), flags=re.S | re.M)):
        if i % 2:
            out.append('<pre tabindex="0"><code>%s</code></pre>' % e(part, quote=False))
        else:
            out += [_block(rows, h) for p in re.split(r'\n\s*\n', part.strip()) for rows in _tables_apart(p) if p]
    return ''.join(out)


def _tables_apart(p):
    """The lines of a paragraph, with a table that follows a line of text as a block of its own."""
    blocks = []
    for r in p.split('\n'):
        if not blocks or blocks[-1][0].startswith('|') != r.startswith('|'):
            blocks.append([])
        blocks[-1].append(r)
    return blocks


def _block(rows, h):
    if rows[0].startswith('|'):
        cells = [[c.strip() for c in r.strip('|').split('|')] for r in rows if not re.fullmatch(r'[|\s:-]+', r)]
        return '<div class="oc-tab"><table><thead><tr>%s</tr></thead><tbody>%s</tbody></table></div>' % (
            ''.join('<th scope="col">%s</th>' % txt(c) for c in cells[0]), ''.join('<tr>%s</tr>' % ''.join('<td>%s</td>' % txt(c) for c in r) for r in cells[1:]))
    groups = []
    for r in rows:
        m = re.match(r'(###|-|\d+\.) +(.*)', r)
        k = {'###': h, '-': 'ul'}.get(m.group(1), 'ol') if m else 'p'
        if not groups or groups[-1][0] != k or k == h:
            groups.append((k, m.group(1)[:-1] if k == 'ol' else '', []))
        groups[-1][2].append(txt(m.group(2)) if m else re.sub('^ +', lambda s: '&nbsp;' * len(s.group()), txt(r)))
    return ''.join('<%s%s>%s</%s>' % (k, ' start="%s"' % start if start not in ('', '1') else '', '<br>'.join(rs) if k in ('p', h) else ''.join('<li>%s</li>' % x for x in rs), k) for k, start, rs in groups)


RAW = re.compile(r'```|\|\s*-{3,}|`[^`\n]{1,80}`|\*\*|(?<![\w*])\*-?[A-Za-z][^*\n]{0,60}[^\s*]\*(?![\w*])|(?:<p>|<br>)\s*\|[^<]*\|')

# Words that the site's quality gate takes for a fault of the page: an unfilled field, or a value that a program left out.
FAULT = re.compile(r'\[(?:price|name|date|amount|phone|email)\]|\bundefined\b|lorem ipsum', re.I)


def raw_marks(page):
    """Formatting marks that a reader would see. Code is left out, because a star or a stroke belongs there."""
    return RAW.findall(re.sub(r'<(code|script|style)\b.*?</\1>|="[^"]*"', ' ', page, flags=re.S)) + FAULT.findall(re.sub('<[^>]+>', ' ', page))


def picture(c):
    """The way through the course as a drawing: one stop for each lesson, the open one large and gold."""
    n = len(c['lessons'])
    at = [(60 + i * 520 / (n - 1), 88 if i % 2 else 138) for i in range(n)]
    way = 'M%g %g' % at[0] + ''.join('C%g %g %g %g %g %g' % ((a[0] + b[0]) / 2, a[1], (a[0] + b[0]) / 2, b[1], b[0], b[1]) for a, b in zip(at, at[1:]))
    stops = ''.join('<circle cx="%g" cy="%g" r="%d" fill="%s"/><text x="%g" y="%g">%d</text>' % (x, y, 34 if i == 0 else 24, '#ffb81c' if i == 0 else '#fff', x, y + 8, i + 1) for i, (x, y) in enumerate(at))
    return (f'<svg class="oc-road" viewBox="0 0 640 200" role="img" aria-label="{n} lessons. You are at lesson 1."><rect width="640" height="200" rx="16" fill="#14586b"/>'
            f'<path d="{way}" fill="none" stroke="#fff" stroke-width="22" stroke-linecap="round" opacity=".28"/><path d="{way}" fill="none" stroke="#fff" stroke-width="3" stroke-dasharray="10 10"/>{stops}</svg>')


def minutes(l):
    said = ' '.join([l['why'], l['idea'], l['task'], l['biz']] + [x for pair in l['ex'] + l['words'] for x in pair] + [' '.join([q['q'], q['r']] + q['o']) for q in l['quiz']])
    return max(5, 5 * round(len(said.split()) / 130 / 5))


def first(c):
    l, n = c['first'], len(c['lessons'])
    quiz = ''.join('<fieldset class="oc-q" data-a="%d"><legend>%s</legend>%s<p role="status" hidden>%s</p></fieldset>' % (
        q['a'], txt(q['q']), ''.join('<button type="button">%s</button>' % txt(o) for o in q['o']), txt(q['r'])) for q in l['quiz'])
    aims = ''.join('<li>%s</li>' % txt(x) for x in l['do'])
    words = ''.join('<dt>%s</dt><dd>%s</dd>' % (txt(a), txt(b)) for a, b in l['words'])
    ex = ''.join('<div class="oc-ex">%s<details><summary>Show the answer</summary>%s</details></div>' % (rich(q), rich(a)) for q, a in l['ex'])
    return (f'<section id="lesson-1" class="oc"><h2>Lesson 1 of {n}: {e(l["t"])}</h2>{rich(l["why"])}<h3>What you will be able to do</h3><ul>{aims}</ul>{rich(l["idea"])}'
            f'<h3>Key words</h3><dl>{words}</dl><h3>Worked examples</h3>{ex}<h3>Your task</h3>{rich(l["task"])}<p><b>Good work looks like this:</b> {txt(l["standard"])}</p>'
            f'<h3>Check yourself</h3>{quiz}<h3>In business</h3>{rich(l["biz"])}</section>')


def body(c, group, address, ask, group_name):
    """Everything under the title. group: the courses of the same academy, in order. address(c): its page. ask: the link that asks for a start date."""
    n, free = len(c['lessons']), 'first' in c
    aims = lambda l: ''.join('<li>%s</li>' % txt(x) for x in l['do'])
    out = []
    if free:
        two = c['lessons'][1]
        more = [x for x in group if 'first' in x and x is not c][:3]
        out.append(f'<p class="oc-hint">Lesson 1 is free and open to everyone, no sign-in needed. About {minutes(c["first"])} minutes to read.</p>{picture(c)}{first(c)}'
                   f'<section class="oc-next"><h2>Well done, that was lesson 1</h2><p>Keep what you wrote for your task: it is the start of your own work record.</p>'
                   f'<p><b>Next, lesson 2: {e(two["t"])}</b><br>You will learn to:</p><ul>{aims(two)}</ul><p>{ask}</p>'
                   + ('<p><b>More first lessons, free to read</b></p><ul>%s</ul>' % ''.join('<li><a href="%s">%s</a></li>' % (address(x), e(x['title'])) for x in more) if more else '') + '</section>')
    out.append(f'<section class="oc" id="lessons"><h2>{"All" if free else "The"} {n} lessons</h2><ol class="oc-ls">' + ''.join('<li><h3>%s</h3><ul>%s</ul></li>' % (e(l['t']), aims(l)) for l in c['lessons'])
               + '</ol><p>Each lesson has worked examples, a task from real work and check questions. Your certificate of completion follows the final assessment.</p>' + ('' if free else f'<p>{ask}</p>') + '</section>')
    if len(group) > 1:
        out.append(f'<section class="oc"><h2>Your pathway: {e(group_name)}</h2><ol class="oc-way">' + ''.join(
            '<li%s>%s</li>' % (' aria-current="true"' if x is c else '', '<b>%s</b> (you are here)' % e(x['title']) if x is c else '<a href="%s">%s</a>' % (address(x), e(x['title']))) for x in group) + '</ol></section>')
    return ''.join(out)


CSS = '''/* Course pages that open (open_course_parts.py) */
.oc,.oc-next,.oc-road{max-width:820px}.oc p,.oc li,.oc dd,.oc-next p,.oc-next li{font-size:1.06rem;line-height:1.6}.oc h2{margin:34px 0 12px}.oc h3{margin:24px 0 8px}
.oc ul,.oc ol,.oc-next ul{padding-inline-start:24px;margin:0 0 16px}.oc li,.oc-next li{margin:6px 0}.oc p{margin:0 0 14px}.oc dt{font-weight:700}.oc dd{margin:0 0 10px}
.oc-road{display:block;width:100%;height:auto;margin:14px 0 22px}.oc-road text{font:700 24px system-ui,sans-serif;text-anchor:middle;fill:#10212f}
.oc-tab{overflow-x:auto;margin:14px 0}.oc-tab table{border-collapse:collapse;width:100%}.oc-tab th,.oc-tab td{border:1px solid var(--line);padding:8px 10px;text-align:start}
.oc code{font-family:ui-monospace,Consolas,monospace;font-size:.94em}.oc pre{overflow-x:auto;margin:14px 0;padding:12px 14px;border:1px solid var(--line);border-radius:10px;background:var(--oc-card);line-height:1.5}
.oc-ex{margin:12px 0;padding:14px 16px;border:1px solid var(--line);border-radius:10px;background:var(--oc-card)}
.oc summary{cursor:pointer;font-weight:700;min-height:44px;display:inline-flex;align-items:center;padding:0 16px;border:1.5px solid currentColor;border-radius:10px;list-style:none}.oc summary::-webkit-details-marker{display:none}.oc summary::after{content:"+";margin-inline-start:10px}.oc details[open] summary::after{content:"\\2212"}
.oc-q{border:0;padding:0;margin:0 0 26px;min-width:0}.oc-q legend{font-weight:700;margin-bottom:8px;padding:0}.oc-q button{display:block;width:100%;text-align:start;margin:0 0 8px;min-height:46px;padding:10px 16px;border:1.5px solid var(--line);border-radius:10px;background:var(--oc-card);color:inherit;font:inherit;cursor:pointer}
.oc-q button:hover{border-color:currentColor}.oc-q button.oc-ok{border:2.5px solid #1a7f37}.oc-q button.oc-no{border:2.5px solid #b3261e}.oc-q p{font-weight:600}
.oc-next{box-sizing:border-box;margin:28px 0;padding:18px 20px;border:1px solid var(--line);border-inline-start:5px solid #1a7f37;border-radius:10px;background:var(--oc-card)}.oc-next h2{margin:0 0 10px}
.oc-ls h3{margin:0 0 4px}.oc-ls>li{margin:0 0 16px}.oc-ls ul{margin:0}.oc-way{columns:2;column-gap:34px}.oc-way a{display:inline-block;padding:4px 0}@media (max-width:640px){.oc-way{columns:1}}
'''
JS = '''/* The check questions of a free first lesson. */
document.querySelectorAll('.oc-q').forEach(function (q) {
  var b = q.querySelectorAll('button'), a = +q.dataset.a, say = q.querySelector('[role=status]'), why = say.textContent;
  b.forEach(function (x, i) {
    x.addEventListener('click', function () {
      b.forEach(function (y, j) { y.classList.toggle('oc-ok', j === a); y.classList.toggle('oc-no', j === i && i !== a); });
      say.textContent = (i === a ? 'Correct. ' : 'The answer is: ' + b[a].textContent.replace(/([^.?!])$/, '$1.') + ' ') + why;
      say.hidden = false;
    });
  });
});
'''
