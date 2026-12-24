/* Visitor count: tells our own server that a page was opened, once for each page opened, and only when the visitor has said yes to
   "Help us improve the site" in the privacy bar. It sends the page address, the site the visitor came from, the campaign name
   (utm_source) and the screen width. It sets no cookie and keeps no visitor number.
   Our own team can leave themselves out in one browser: open any page with #do-not-count-me at the end (#count-me undoes it). */
(function () {
  'use strict';
  var OUT = 'site-count-out', sent = false;
  try {
    if (window.self !== window.top) return;  /* a page shown inside another page */
    if (location.hash === '#do-not-count-me') localStorage.setItem(OUT, '1');
    if (location.hash === '#count-me') localStorage.removeItem(OUT);
    if (localStorage.getItem(OUT)) return;
  } catch (e) { return; }
  if (navigator.doNotTrack === '1' || navigator.globalPrivacyControl === true || navigator.webdriver) return;

  function count() {
    if (sent || !window.SiteChoices || !window.SiteChoices.allowed('improve')) return;
    sent = true;
    var from = '', m = location.search.match(/[?&]utm_source=([^&#]+)/), utm = '';
    try { if (document.referrer) from = new URL(document.referrer).origin; } catch (e) {}
    try { if (m) utm = decodeURIComponent(m[1]); } catch (e) {}
    var body = JSON.stringify({ p: location.pathname, r: from, u: utm, w: screen.width || 0 });
    fetch('/api/hit', { method: 'POST', body: body, keepalive: true }).catch(function () {});
  }

  document.addEventListener('site-consent', count);  /* the visitor answers while the page is open */
  /* The older privacy notice (.cookie, in assets/site.js) saves the same answer without that event, so look again after a press. */
  document.addEventListener('click', function () { if (!sent) setTimeout(count, 0); }, true);
  /* the privacy bar script may still be loading */
  var tries = 0, wait = setInterval(function () {
    if (window.SiteChoices || ++tries > 40) { clearInterval(wait); count(); }
  }, 250);
})();
