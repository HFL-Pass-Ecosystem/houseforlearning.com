// Private file vault (ID, police clearance, complaint evidence). Files sit in DATA_DIR/vault on the Render disk.
// The server hands out short-lived signed links: one to upload (10 minutes) and one to view (5 minutes, desk only).
import fs from 'node:fs';
import path from 'node:path';
import { dataDir } from './_db.mjs';
import { sign, unsign } from './_auth.mjs';

export const BUCKET = 'vp-vault';
export const MAX_BYTES = 5 * 1024 * 1024;
export const TYPES = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png' };
export const MIME = { pdf: 'application/pdf', jpg: 'image/jpeg', png: 'image/png' };
// <user id>/<id|pcc|evidence>-<time>.<pdf|jpg|png>
export const SAFE_PATH = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/(id|pcc|evidence)-\d{10,15}\.(pdf|jpg|png)$/;

const now = () => Math.floor(Date.now() / 1000);
export const fileUrl = (mode, p, seconds) => `/api/files?t=${encodeURIComponent(sign({ m: mode, p, x: now() + seconds }))}`;
export const uploadUrl = (p) => fileUrl('put', p, 600);
export const viewUrl = (p) => fileUrl('get', p, 300);
export const readLink = (tok, mode) => { const v = unsign(tok); return v && v.m === mode && SAFE_PATH.test(v.p) ? v.p : null; };
export const vaultFile = (p) => {
  const root = path.join(dataDir(), 'vault');
  const f = path.join(root, ...p.split('/'));
  return f.startsWith(root + path.sep) ? f : null;
};
export function storeFile(p, bytes) {
  const f = vaultFile(p);
  if (!f) return 'bad';
  if (fs.existsSync(f)) return 'exists'; // x-upsert false: a file is never overwritten
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, bytes, { flag: 'wx' });
  return 'ok';
}
