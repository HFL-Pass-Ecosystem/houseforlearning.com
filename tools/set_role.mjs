#!/usr/bin/env node
// Give a member a role in our own database, for example the first admin.
//   node tools/set_role.mjs <email> <role>        roles: learner, facilitator, admin   (use DATA_DIR as the server does)
// The member must have signed in once (or been imported) so the account exists. Nothing is deleted.
import { exec, getDb, closeDb } from '../netlify/functions/_db.mjs';
const ROLES = ['learner', 'facilitator', 'admin'];
const [email, role] = [String(process.argv[2] || '').trim().toLowerCase(), String(process.argv[3] || '').trim().toLowerCase()];
if (!email || !ROLES.includes(role)) { console.error('Use: node tools/set_role.mjs <email> <' + ROLES.join('|') + '>'); process.exit(2); }
await getDb();
const u = (await exec('GET', 'auth_users', 'email=eq.' + encodeURIComponent(email) + '&limit=1')).data[0];
if (!u) { console.error('No account with that email yet. Ask the member to sign in once, then run this again.'); closeDb(); process.exit(1); }
const r = await exec('POST', 'members', 'on_conflict=id', [{ id: u.id, email, full_name: u.full_name || '', role }], 'resolution=merge-duplicates,return=representation');
closeDb();
if (r.status >= 300) { console.error('Could not set the role.'); process.exit(1); }
console.log(`${email} is now ${role}.`);
