#!/usr/bin/env node
// Anyone can run this: node verify-chain.mjs https://houseforlearning.com/api/chain [certificate-code]
// It downloads the public chain and checks every link, hash and validator signature. No secret and no outside service is needed.
import { verifyChain } from '../netlify/functions/_chain.mjs';
const url = process.argv[2] || 'https://houseforlearning.com/api/chain';
const d = await (await fetch(url)).json();
const r = verifyChain(d.blocks, d.validators, d.threshold);
console.log(`${d.name}: ${d.blocks.length} blocks, ${d.validators.length} validators, ${d.threshold} signatures needed`);
if (!r.ok) { console.log('CHAIN IS NOT VALID'); r.errors.forEach((e) => console.log(' -', e)); process.exit(1); }
console.log('CHAIN IS VALID');
const code = process.argv[3];
if (code) { const b = d.blocks.find((x) => x.codes.includes(code)); console.log(b ? `Certificate ${code} is in block ${b.height} sealed ${b.time}` : `Certificate ${code} is not on the chain`); process.exit(b ? 0 : 2); }
