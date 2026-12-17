import test from 'node:test'; import assert from 'node:assert';
import { generateKeyPairSync } from 'node:crypto';
import { accreditationRecord, checkAccreditation, merkleRoot } from '../netlify/functions/lms.mjs';
const { privateKey, publicKey } = generateKeyPairSync('ed25519');
const priv = privateKey.export({ type: 'pkcs8', format: 'pem' }), pub = publicKey.export({ type: 'spki', format: 'pem' });
const c = { code: 'HFL-AAAA-BBBB-CCCC', holder: 'A', title: 'T', pct: 90, course_key: 'k' };
test('signature verifies with public key only, and fails when tampered', () => {
  const a = accreditationRecord(c, '0'.repeat(64), priv);
  assert.ok(checkAccreditation(a, pub));
  assert.ok(!checkAccreditation({ ...a, entry_hash: '1'.repeat(64) }, pub));
});
test('chain links and fingerprint changes with any field', () => {
  const a = accreditationRecord(c, '0'.repeat(64), priv);
  const b = accreditationRecord({ ...c, code: 'HFL-AAAA-BBBB-DDDD' }, a.entry_hash, priv);
  assert.equal(b.prev_hash, a.entry_hash);
  assert.notEqual(a.fingerprint, accreditationRecord({ ...c, pct: 91 }, '0'.repeat(64), priv).fingerprint);
});
test('merkle root is stable and order-sensitive', () => {
  const h = ['a', 'b', 'c'].map((x) => x.charCodeAt(0).toString(16).padStart(64, '0'));
  assert.equal(merkleRoot(h), merkleRoot([...h]));
  assert.notEqual(merkleRoot(h), merkleRoot([h[1], h[0], h[2]]));
});
