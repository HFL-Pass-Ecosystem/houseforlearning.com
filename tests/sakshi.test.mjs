import test from 'node:test'; import assert from 'node:assert';
import { integrityFlags } from '../netlify/functions/_sakshi.mjs';
test('clean attempt has no flags', () => assert.deepEqual(integrityFlags({ seconds: 300, hidden: 0, paste: 0 }, 10).flags, []));
test('too fast, tab leaving, paste are flagged', () => { const r = integrityFlags({ seconds: 5, hidden: 4, paste: 1 }, 10); assert.equal(r.flags.length, 3); assert.ok(r.review); });
test('bad input is safe', () => { const r = integrityFlags('x', 0); assert.ok(r.events.seconds === 0); integrityFlags(null, 5); });
