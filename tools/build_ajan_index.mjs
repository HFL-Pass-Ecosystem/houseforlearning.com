// Builds the two small files the Ajan SNS desk reads. Run from the repository root:  node tools/build_ajan_index.mjs
//   data/ajan-index.json     one row for each public page of the site (title, address, short description, key words)
//   data/ajan-pathways.json  the career pathways with the careers each level opens and the public course pages on each, and
//                            the course pathways of this site (Pathways by sector) with their ladders and public course pages
// A page marked "noindex" (an internal draft) is left out of both. The builder itself lives in netlify/functions/_ajan_know.mjs,
// so the live server can use the very same code to refresh what the desk knows when it starts.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { buildKnowledge } from '../netlify/functions/_ajan_know.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const k = buildKnowledge(root);
const lines = (a) => '[\n' + a.map((x) => JSON.stringify(x)).join(',\n') + '\n]';
fs.writeFileSync(path.join(root, 'data', 'ajan-index.json'), lines(k.index) + '\n');
console.log('public pages indexed:', k.index.length);
if (k.pathways) {
  const p = k.pathways;
  const atlas = p.atlas ? `,\n"atlas":{"page":${JSON.stringify(p.atlas.page)},\n"pathways":${lines(p.atlas.pathways)},\n"courses":${lines(p.atlas.courses)}}` : '';
  fs.writeFileSync(path.join(root, 'data', 'ajan-pathways.json'), `{"all":${JSON.stringify(p.all)},\n"pathways":${lines(p.pathways)},\n"courses":${lines(p.courses)}${atlas}}\n`);
  console.log('career pathways:', p.pathways.length, '| public course pages on a career pathway:', p.courses.length);
  console.log(p.atlas ? `course pathways of this site: ${p.atlas.pathways.length} | their public course pages: ${p.atlas.courses.length}` : 'course pathways of this site: not public or not found, so none is listed');
} else console.log('pathways: the course catalogue or the pathway list was not found, so data/ajan-pathways.json was left as it is');
