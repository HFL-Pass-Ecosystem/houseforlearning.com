// Checks how course-units.mjs sorts pages: course, course LIST (hub) or NONE. No database needed.
// Run: cd tests/e2e && node --test course-units.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const page = (body) => `<!doctype html><html><head><title>TEST</title></head><body><nav><a href="learn-ca-01.html">menu</a></nav><main id="main">${body}</main></body></html>`;
const mods = (n) => Array.from({ length: n }, (_, i) => `<details class="mod"><summary>Module ${i + 1}</summary></details>`).join('');
const links = (names) => names.map((n) => `<a href="${n}">${n}</a>`).join(' ');
const courses = Array.from({ length: 24 }, (_, i) => `learn-ca-${String(i + 1).padStart(2, '0')}`);

function classify(files) {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), 'hfl-units-'));
  fs.mkdirSync(path.join(repo, 'site'));
  for (const [name, html] of Object.entries(files)) fs.writeFileSync(path.join(repo, 'site', name), html);
  const unitsOut = path.join(repo, 'units.json'), listOut = path.join(repo, 'courses.txt');
  const said = execFileSync(process.execPath, [path.join(here, 'course-units.mjs'), repo, unitsOut, listOut], { encoding: 'utf8' });
  const units = JSON.parse(fs.readFileSync(unitsOut, 'utf8'));
  const listed = fs.readFileSync(listOut, 'utf8').trim().split('\n');
  fs.rmSync(repo, { recursive: true, force: true });
  return { units, listed, said };
}

const site = {};
for (const c of courses) site[c + '.html'] = page(mods(3));
site['learn-skill-steps.html'] = page('<table class="ws-table"><caption>Lesson outline</caption><thead><tr><th>Step</th></tr></thead><tbody><tr><td>1</td></tr><tr><td>2</td></tr><tr><td>3</td></tr></tbody></table>');
site['learn-skill-related.html'] = page(mods(2) + links(courses.slice(0, 8).map((c) => c + '.html')));
site['learn-loc-zz-hub.html'] = page(links(courses.map((c) => c + '.html')));
site['learn-loc-yy-hub.html'] = page(links([...courses.slice(0, 10).map((c) => './' + c + '.html'), ...courses.slice(10, 22).map((c) => '/' + c), 'learn-loc-zz-hub.html#top', 'https://example.org/learn-ca-99.html', 'about.html']));
site['learn-loc-xx-hub.html'] = page(links([...courses.slice(0, 19).map((c) => c + '.html'), 'learn-ca-77.html', 'learn-skill-lost.html']));
site['learn-skill-lost.html'] = page('<p>The modules of this course went missing.</p>' + links(courses.slice(0, 6).map((c) => c + '.html')));
site['learn-loc-ww-hub.html'] = page(links(courses.slice(1, 20).map((c) => c + '.html'))); // 19 links; the menu link to learn-ca-01 would make 20
site['about.html'] = page(links(courses.map((c) => c + '.html')));

const { units, listed, said } = classify(site);

test('course pages keep their unit counts', () => {
  assert.deepEqual(units['learn-ca-01'], ['modules', 3]);
  assert.deepEqual(units['learn-skill-steps'], ['steps', 3]);
});

test('a course page with related-course links is still a course', () => {
  assert.deepEqual(units['learn-skill-related'], ['modules', 2]);
});

test('a page with no units and 20 or more course links is a LIST, with its links', () => {
  assert.equal(units['learn-loc-zz-hub'][0], 'LIST');
  assert.equal(units['learn-loc-zz-hub'][1], 24);
  assert.deepEqual(units['learn-loc-zz-hub'][2], courses);
});

test('links are read with ./ or / in front, without .html and with #anchors; outside sites and the menu are ignored', () => {
  const [kind, n, found] = units['learn-loc-yy-hub'];
  assert.equal(kind, 'LIST');
  assert.equal(n, 23);
  assert.deepEqual(found, [...courses.slice(0, 22), 'learn-loc-zz-hub'].sort());
  assert.ok(!found.includes('learn-ca-99'));
});

test('a list keeps links to missing or broken pages, so the run can fail it', () => {
  const [kind, , found] = units['learn-loc-xx-hub'];
  assert.equal(kind, 'LIST');
  assert.ok(found.includes('learn-ca-77'), 'missing page stays in the list');
  assert.ok(found.includes('learn-skill-lost'), 'page without units stays in the list');
});

test('a course page that lost its units stays NONE and is not excused as a list', () => {
  assert.deepEqual(units['learn-skill-lost'], ['NONE', null]);
});

test('a page with no units and fewer than 20 course links inside <main> stays NONE (menu links do not count)', () => {
  assert.deepEqual(units['learn-loc-ww-hub'], ['NONE', null]);
});

test('pages outside the course families are left out, and every listed page is reported', () => {
  assert.equal(units['about'], undefined);
  assert.equal(listed.length, Object.keys(units).length);
  assert.match(said, /26 course pages, 3 course-list pages, 2 pages with no units/);
});
