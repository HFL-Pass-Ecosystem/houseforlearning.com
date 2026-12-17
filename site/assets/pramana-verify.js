// Pramana Chain checker. Runs fully in the browser with WebCrypto: no outside service. Mirrors netlify/functions/_chain.mjs.
(function () {
  var out = document.getElementById('pc-out'), form = document.getElementById('pc-form'), data = null;
  var hex = function (b) { return Array.from(new Uint8Array(b)).map(function (x) { return x.toString(16).padStart(2, '0'); }).join(''); };
  var unhex = function (h) { var a = new Uint8Array(h.length / 2); for (var i = 0; i < a.length; i++) a[i] = parseInt(h.substr(i * 2, 2), 16); return a; };
  var sha = function (s) { return crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)).then(hex); };
  var pemRaw = function (pem) { var der = Uint8Array.from(atob(pem.replace(/-----[^-]+-----|\s/g, '')), function (c) { return c.charCodeAt(0); }); return der.slice(-32); };
  function say(t, ok) { out.textContent = ''; var p = document.createElement('p'); p.textContent = t; if (ok === false) p.style.fontWeight = '700'; out.appendChild(p); }
  async function check(d) {
    var keys = {};
    for (var v of d.validators) { var raw = pemRaw(v); keys[hex(raw)] = await crypto.subtle.importKey('raw', raw, { name: 'Ed25519' }, false, ['verify']); }
    var prev = null;
    for (var b of d.blocks) {
      if (b.prev !== (prev ? prev.hash : '0'.repeat(64))) return 'Block ' + b.height + ': link to the previous block is broken.';
      if (b.hash !== await sha([b.height, b.prev, b.time, b.merkle, b.count].join('|'))) return 'Block ' + b.height + ': contents were changed.';
      var good = {};
      for (var s of b.signatures) if (keys[s.validator] && await crypto.subtle.verify('Ed25519', keys[s.validator], unhex(s.signature), unhex(b.hash))) good[s.validator] = 1;
      if (Object.keys(good).length < d.threshold) return 'Block ' + b.height + ': not enough valid validator signatures.';
      prev = b;
    }
    return null;
  }
  fetch('/api/chain').then(function (r) { return r.json(); }).then(async function (d) {
    data = d; var err = await check(d);
    say(err ? 'THE CHAIN IS NOT VALID. ' + err : 'The chain is valid: ' + d.blocks.length + ' blocks, ' + d.validators.length + ' validators, ' + d.threshold + ' signatures needed per block.', !err);
  }).catch(function () { say('The chain could not be loaded. Please try again in a moment.', false); });
  form.addEventListener('submit', function (e) {
    e.preventDefault(); if (!data) return;
    var c = document.getElementById('pc-code').value.trim().toUpperCase(), b = data.blocks.find(function (x) { return x.codes.indexOf(c) >= 0; });
    say(b ? 'Certificate ' + c + ' is on Pramana Chain, in block ' + b.height + ', sealed ' + b.time + '.' : 'Certificate ' + c + ' is not on the chain yet. New certificates are sealed daily.', !!b);
  });
})();
