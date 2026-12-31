// A sign-in, member or payment page, and any address with a sign-in code, is never sent to the outside translator,
// neither by the language menu nor by the remembered language.   node --test tests/private-language.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const js = fs.readFileSync(new URL('../site/assets/lang.js', import.meta.url), 'utf8');
const rules = [...js.matchAll(/(\/\^\\\/\(login\|.*?\.test\(location\.pathname\) \|\| .*?\.test\(location\.search \+ location\.hash\))/g)].map((m) => m[1]);
const at = (rule, url) => { const u = new URL(url, 'https://example.org'); return vm.runInNewContext(rule, { location: { pathname: u.pathname, search: u.search, hash: u.hash } }); };

test('the menu and the remembered language keep the same rule', () => {
  assert.equal(rules.length, 2);
  assert.equal(rules[0], rules[1]);
});

test('private addresses', () => {
  for (const u of ['/login.html', '/login', '/auth-callback.html', '/auth-callback?w=abc', '/members', '/members.html', '/member-home/', '/pay.html',
    '/#access_token=x', '/index.html#type=recovery&refresh_token=x', '/about.html?code=x', '/?token_hash=x']) assert.equal(at(rules[0], u), true, u);
});

test('public pages keep their translation', () => {
  for (const u of ['/', '/index.html', '/about.html', '/membership.html', '/members-courses.html', '/payments.html', '/courses.html?q=code', '/about.html#main']) assert.equal(at(rules[0], u), false, u);
});
