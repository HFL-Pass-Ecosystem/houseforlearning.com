// Pramana Chain (working name): House for Learning's own certificate ledger.
// Blocks are linked by hash, hold a Merkle root of accredited certificates, and are signed by several validators (Ed25519).
// A block is valid only when at least `threshold` distinct validators from the published validator list signed it.
// No outside network is used. Anyone can run tools/verify-chain.mjs against /api/chain to check everything.
import { createHash, createPrivateKey, createPublicKey, sign, verify, generateKeyPairSync } from 'node:crypto';

export const sha = (x) => createHash('sha256').update(x).digest('hex');
export const GENESIS = '0'.repeat(64);

export function merkleRoot(hashes) {
  if (!hashes.length) return GENESIS;
  let l = hashes.map((h) => Buffer.from(h, 'hex'));
  while (l.length > 1) { const n = []; for (let i = 0; i < l.length; i += 2) n.push(createHash('sha256').update(Buffer.concat([l[i], l[i + 1] || l[i]])).digest()); l = n; }
  return l[0].toString('hex');
}
export const blockHash = (b) => sha([b.height, b.prev, b.time, b.merkle, b.count].join('|'));

export function newValidator() {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  return { privatePem: privateKey.export({ type: 'pkcs8', format: 'pem' }), publicPem: publicKey.export({ type: 'spki', format: 'pem' }) };
}
const rawPub = (pem) => createPublicKey(pem).export({ type: 'spki', format: 'der' }).subarray(-32).toString('hex');
export const validatorId = (pem) => rawPub(pem);

// entries: [{code, entry_hash}] in ledger order. validatorsPrivate: array of PEM private keys.
export function sealBlock(prev, entries, validatorsPrivate, time = new Date().toISOString()) {
  const b = { height: prev ? prev.height + 1 : 0, prev: prev ? prev.hash : GENESIS, time, count: entries.length, merkle: merkleRoot(entries.map((e) => e.entry_hash)), codes: entries.map((e) => e.code) };
  b.hash = blockHash(b);
  b.signatures = validatorsPrivate.map((pem) => ({ validator: validatorId(createPublicKey(createPrivateKey(pem)).export({ type: 'spki', format: 'pem' })), signature: sign(null, Buffer.from(b.hash, 'hex'), createPrivateKey(pem)).toString('hex') }));
  return b;
}

// validators: array of public PEMs; returns {ok, errors[]}
export function verifyChain(blocks, validators, threshold) {
  const errors = [], ids = new Map(validators.map((p) => [validatorId(p), p]));
  let prev = null;
  for (const b of blocks) {
    if (b.height !== (prev ? prev.height + 1 : 0)) errors.push(`block ${b.height}: wrong height`);
    if (b.prev !== (prev ? prev.hash : GENESIS)) errors.push(`block ${b.height}: link to previous block broken`);
    if (b.hash !== blockHash(b)) errors.push(`block ${b.height}: contents changed`);
    const good = new Set();
    for (const s of b.signatures || []) {
      const pem = ids.get(s.validator);
      if (pem && verify(null, Buffer.from(b.hash, 'hex'), createPublicKey(pem), Buffer.from(s.signature, 'hex'))) good.add(s.validator);
    }
    if (good.size < threshold) errors.push(`block ${b.height}: only ${good.size} valid validator signatures, need ${threshold}`);
    prev = b;
  }
  return { ok: errors.length === 0, errors };
}

// Proof that one certificate entry is inside a block (Merkle path), checkable by anyone.
export function merklePath(hashes, index) {
  let l = hashes.map((h) => Buffer.from(h, 'hex')), i = index; const path = [];
  while (l.length > 1) { const sib = i % 2 ? i - 1 : Math.min(i + 1, l.length - 1); path.push({ hash: l[sib].toString('hex'), left: sib < i }); const n = []; for (let j = 0; j < l.length; j += 2) n.push(createHash('sha256').update(Buffer.concat([l[j], l[j + 1] || l[j]])).digest()); l = n; i = Math.floor(i / 2); }
  return path;
}
export function checkPath(leaf, path, root) {
  let h = Buffer.from(leaf, 'hex');
  for (const p of path) { const s = Buffer.from(p.hash, 'hex'); h = createHash('sha256').update(p.left ? Buffer.concat([s, h]) : Buffer.concat([h, s])).digest(); }
  return h.toString('hex') === root;
}
