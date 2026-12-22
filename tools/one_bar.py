#!/usr/bin/env python3
"""One bar: the same services bar on every page of a family of sites.

On a computer (1200 pixels and wider) it is a coloured sidebar that is always in view: "All services" at the top, which
opens every service of the family in one panel, then the main places (Home, Learn, Market, Work and the member's door),
the services people ask for most, as many as the height has room for, and the door to the app. The page moves over, so
the sidebar covers nothing. On phones and tablets it is a bar in the same colour at the foot of the screen.

What the bar offers is not written here: it is in one_bar_services.py beside this file, so the same engine serves any
family of sites and a service is added or changed in one place.

Run on a built folder; safe to run again. It writes one-bar.js and one-bar.css into the folder and adds one script
line to the head of each page. No page text changes.

    import one_bar
    one_bar.apply(OUT, site="https://example.com/", places={"home": "index.html", "learn": "courses.html"})

`site` is this site's public address. A service at that address becomes a link inside this site, so it also works on a
test address, and the build stops when its page is missing. A place given as a file name ("shop.html") or a folder
("courses/", "" for the home page) is a page of this site; a place that starts with "/" is an address the site's own
application answers; a place left out goes to the family's shared address.
"""
import json
import os
import re

import one_bar_services as services

MARK = "<!-- one-bar -->"
TAG = re.compile(r"<!-- one-bar --><script[^>]*></script>\n?")
LANG_FILE = re.compile(r"^([a-z]{2})-(.+\.html)$")
SHARED = "assets/site.js"
KEYS = ("home", "learn", "market", "work", "pass")

JS = r"""/* One bar: the same services bar on every page of this family of sites: a sidebar on computers, a bar at the foot of the
   screen on phones and small tablets. Made by one_bar.py. */
(function () {
  'use strict';
  var C = __CONFIG__;
  var me = document.currentScript;
  if (!me || document.getElementById('one-bar')) return;
  if (C.skip && new RegExp(C.skip).test(location.pathname)) return;
  var root = C.base ? location.origin + C.base : me.src.replace(/[^\/]*$/, '');
  var here = location.href.split('#')[0].split('?')[0];
  var rel = here.indexOf(root) === 0 ? here.slice(root.length) : '';
  var lm = /^([a-z]{2})-(.+\.html)$/.exec(rel);
  var pre = lm && C.langs.indexOf(lm[1]) >= 0 ? lm[1] + '-' : '';
  var bare = (pre ? lm[2] : rel).replace(/(^|\/)index\.html$/, '$1');
  var lang = (lm ? lm[1] : (document.documentElement.lang || 'en')).toLowerCase().slice(0, 2);
  var W = C.words[lang] || {};
  function say(text) { return W[text] || text; }

  function own(target) { return !/^(https?:|\/)/.test(target); }
  function href(target) {
    if (!own(target)) return target;
    var at = target.search(/[?#]/);
    var tail = at >= 0 ? target.slice(at) : '';
    var page = at >= 0 ? target.slice(0, at) : target;
    return root + (pre && page && page.indexOf('/') < 0 ? pre : '') + page + tail;
  }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  }
  function icon(d) {
    var NS = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    var p = document.createElementNS(NS, 'path');
    p.setAttribute('d', d);
    svg.appendChild(p);
    return svg;
  }
  function fill(node, d, label) {
    node.appendChild(icon(d));
    node.appendChild(el('span', '', say(label)));
    return node;
  }

  var bar, panel, more;
  var styled = false;
  var css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = me.src.replace(/\.js(\?.*)?$/, '.css$1');
  css.onload = function () { styled = true; settle(); };
  document.head.appendChild(css);

  /* The sidebar starts at this width; the style sheet uses the same number. */
  var wide = window.matchMedia('(min-width: 1200px)');
  var side = '';  /* the edge the sidebar stands on: left, or right on a right-to-left page */

  /* Menus, chat and notice boxes fixed to the screen make room: up from the bar on phones, sideways from the sidebar. */
  function move(node, prop, value) {
    var kept = node.getAttribute('data-one-moved');
    if (kept === null) {
      node.setAttribute('data-one-moved', prop + '|' + node.style.getPropertyValue(prop) + '|' + node.style.getPropertyPriority(prop) + '|' + value);
      kept = node.getAttribute('data-one-moved');
    }
    return parseFloat(kept.split('|')[3]);
  }
  /* A thing drawn at a place on the screen (a hand that follows the pointer, a ripple where a tap landed) must stay exactly
     there: moved aside, it shows people a wrong place to click. A page can also say so itself with data-one-still. */
  function still(node, cs) {
    if (node.hasAttribute('data-one-still')) return true;
    if (cs.pointerEvents !== 'none') return false;
    if (/translate[^(]*\([^)]*[1-9][^)]*px/.test(node.style.transform)) return true;
    return node.getAttribute('data-one-moved') === null && /[1-9].*px/.test(node.style.left);
  }
  function restore(node) {
    var kept = node.getAttribute('data-one-moved').split('|');
    node.style.removeProperty(kept[0]);
    if (kept[1]) node.style.setProperty(kept[0], kept[1], kept[2]);
    node.removeAttribute('data-one-moved');
    if (node.getAttribute('data-one-width') !== null) {
      node.style.removeProperty('width');
      if (node.getAttribute('data-one-width')) node.style.width = node.getAttribute('data-one-width');
      node.removeAttribute('data-one-width');
    }
  }
  function scan(scope, room) {
    var all = scope.querySelectorAll('*');
    for (var i = 0; i < all.length; i++) {
      var node = all[i];
      if (node === bar || bar.contains(node)) continue;
      if (node.shadowRoot) scan(node.shadowRoot, room);
      var prop = side || 'bottom';
      if (node.getAttribute('data-one-moved') !== null) {
        if (still(node, window.getComputedStyle(node))) { restore(node); continue; }
        node.style.setProperty(prop, (move(node) + room) + 'px', 'important');
        continue;
      }
      var cs = window.getComputedStyle(node);
      if (cs.position !== 'fixed' || cs.display === 'none' || still(node, cs)) continue;
      var at = parseFloat(cs[prop]);
      var box = node.getBoundingClientRect();
      var tall = box.height > window.innerHeight * 0.6;
      if (isNaN(at)) continue;
      if (side) {
        if (at < 0 || at >= Math.max(room, window.innerWidth * 0.25) || (tall && box.width > window.innerWidth * 0.9)) continue;
      } else if (at > 180 || tall) continue;
      move(node, prop, at);
      node.style.setProperty(prop, (at + room) + 'px', 'important');
      if (side && box.width > window.innerWidth - room) {
        node.setAttribute('data-one-width', node.style.width);
        node.style.setProperty('width', 'calc(100% - ' + (at + room) + 'px)', 'important');
      }
    }
  }
  function back(scope) {
    var all = scope.querySelectorAll('*');
    for (var i = 0; i < all.length; i++) {
      var node = all[i];
      if (node.shadowRoot) back(node.shadowRoot);
      if (node.getAttribute('data-one-moved') !== null) restore(node);
    }
  }
  /* The sidebar shows the services that fit the height of the screen; the rest are in "All services". */
  function fit() {
    var links = [].slice.call(bar.children).filter(function (n) { return /^t[2-5]\b/.test(n.className); });
    links.forEach(function (n) { n.classList.remove('cut'); });
    if (!wide.matches) return;
    for (var i = links.length - 1; i >= 0 && bar.scrollHeight > bar.clientHeight; i--) {
      if (!links[i].classList.contains('on')) links[i].classList.add('cut');
    }
  }
  function settle() {
    if (!bar || !styled || window.getComputedStyle(bar).position !== 'fixed') return;
    var now = wide.matches ? (window.getComputedStyle(document.body).direction === 'rtl' ? 'right' : 'left') : '';
    if (now !== side) { back(document.body); side = now; }
    bar.classList.toggle('right', side === 'right');
    fit();
    if (!C.lift && !side) return;  /* the platform's own style sheet already keeps its boxes above the bar on phones */
    var room = side ? bar.offsetWidth : bar.offsetHeight + 6;
    if (room && room < 200) scan(document.body, room);
  }

  function show(open, back) {
    panel.hidden = !open;
    more.setAttribute('aria-expanded', open ? 'true' : 'false');
    bar.classList.toggle('open', open);
    if (open) panel.scrollTop = 0;
    else if (back) more.focus();
  }

  function build() {
    bar = el('div');  /* a div, so a site's own rules for nav never reach the bar */
    bar.id = 'one-bar';
    bar.setAttribute('role', 'navigation');
    bar.setAttribute('aria-label', say('All services'));
    if (C.accent) bar.style.setProperty('--one-accent', C.accent);
    if (C.tint) bar.style.setProperty('--one-tint', C.tint);

    /* Which link is this page? The exact page first, then the folder or address it sits in. */
    var current = -1;
    function page(t) { return t.split(/[?#]/)[0].replace(/(^|\/)index\.html$/, '$1'); }
    function find(test) {
      for (var i = 0; current < 0 && i < C.bar.length; i++) if (test(C.bar[i], C.bar[i].to)) current = i;
    }
    find(function (it, t) { return own(t) && t.indexOf('?') >= 0 && page(t) === bare && location.search === t.slice(t.indexOf('?')); });
    find(function (it, t) { return own(t) && !/[?#]/.test(t) && page(t) === bare; });
    find(function (it, t) { return own(t) && page(t).slice(-1) === '/' && bare.indexOf(page(t)) === 0; });
    find(function (it, t) {
      return (it.match || (t.charAt(0) === '/' && t.length > 1 ? [t] : [])).some(function (m) {
        return m === '/' ? location.pathname === '/' : (location.pathname + '/').indexOf(m.replace(/\/$/, '') + '/') === 0;
      });
    });

    C.bar.forEach(function (it, i) {
      var a = fill(el('a', 't' + it.tier), it.icon, it.label);
      a.href = href(it.to);
      if (i === current) { a.classList.add('on'); a.setAttribute('aria-current', 'page'); }
      bar.appendChild(a);
    });

    more = fill(el('button', 'more'), C.moreIcon, 'All services');
    more.type = 'button';
    more.setAttribute('aria-expanded', 'false');
    more.setAttribute('aria-controls', 'one-bar-all');
    bar.appendChild(more);
    var app = fill(el('a', 'app'), C.appIcon, C.appLabel);
    app.href = href(C.app);
    bar.appendChild(app);

    panel = el('div');
    panel.id = 'one-bar-all';
    panel.hidden = true;
    panel.lang = 'en';
    panel.dir = 'ltr';
    var head = el('div', 'head');
    head.appendChild(el('p', 'title', 'All services'));
    var close = el('button', 'close', 'Close');
    close.type = 'button';
    head.appendChild(close);
    panel.appendChild(head);
    var groups = el('div', 'groups');
    C.groups.forEach(function (g, n) {
      var box = el('div', 'group');
      var title = el('p', 'name', g.title);
      title.id = 'one-bar-g' + n;
      box.appendChild(title);
      var list = el('ul');
      list.setAttribute('aria-labelledby', title.id);
      g.items.forEach(function (it) {
        var li = el('li');
        var a = el('a', '', it[0]);
        a.href = href(it[1]);
        li.appendChild(a);
        list.appendChild(li);
      });
      box.appendChild(list);
      groups.appendChild(box);
    });
    panel.appendChild(groups);
    bar.insertBefore(panel, more.nextSibling);

    more.addEventListener('click', function () { show(panel.hidden, false); });
    close.addEventListener('click', function () { show(false, true); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !panel.hidden) show(false, true); });
    document.addEventListener('click', function (e) {
      if (!panel.hidden && !bar.contains(e.target)) show(false, false);
      window.setTimeout(settle, 400);
    });
    panel.addEventListener('click', function (e) { if (e.target.tagName === 'A') show(false, false); });

    document.body.appendChild(bar);
    document.body.classList.add('has-one-bar');
    settle();
    window.setTimeout(settle, 1500);
    window.setTimeout(settle, 4000);
    window.addEventListener('resize', settle);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build); else build();
})();
"""

CSS = """/* One bar: the services bar shared by this family of sites (see one-bar.js). Made by one_bar.py.
   Computers: a sidebar that is always in view; the page moves over to make room. Phones and small tablets: a bar at the thumb. */
#one-bar { --one-accent: #0B6BB0; --one-tint: #d6e6f5; --one-deep: #0b3a63; position: fixed; left: 0; right: 0; bottom: 0; z-index: 2147482000;
  top: auto; width: auto; height: auto; max-width: none; transform: none; float: none; overflow: visible;
  display: flex; flex-direction: row; flex-wrap: nowrap; align-items: stretch; justify-content: space-between;
  box-sizing: border-box; margin: 0; background: var(--one-deep); letter-spacing: normal; text-transform: none;
  border: 0 solid rgba(255, 255, 255, .55); border-top-width: 2px; padding: 4px 4px calc(4px + env(safe-area-inset-bottom, 0px));
  font: 12px/1.2 'Segoe UI', Roboto, 'Noto Sans', Arial, sans-serif; box-shadow: 0 -4px 16px rgba(11, 26, 46, .3); }
@supports (color: color-mix(in srgb, red, blue)) { #one-bar { --one-deep: color-mix(in srgb, var(--one-accent) 55%, #071526); } }
#one-bar.open { z-index: 2147483647; }
#one-bar > a, #one-bar > button { flex: 1 1 auto; min-width: 0; min-height: 52px; display: flex; flex-direction: column;
  align-items: center; justify-content: center; gap: 3px; color: #fff; text-decoration: none; border-radius: 12px;
  text-align: center; margin: 0; padding: 0; border: 0; background: none; box-shadow: none; box-sizing: border-box; width: auto; height: auto;
  font: inherit; letter-spacing: normal; text-transform: none; cursor: pointer; }
#one-bar > a span, #one-bar > button span { display: block; max-width: 100%; overflow: hidden; text-overflow: ellipsis;
  white-space: nowrap; color: inherit; font: inherit; margin: 0; padding: 0; }
#one-bar > a svg, #one-bar > button svg { width: 24px; height: 24px; fill: currentColor; padding: 2px 8px; border-radius: 14px;
  box-sizing: content-box; flex: 0 0 auto; }
#one-bar > a:hover, #one-bar > button:hover { color: #fff; background: rgba(255, 255, 255, .16); }
#one-bar > a.on { font-weight: 600; }
#one-bar > a.on svg { background: #fff; color: var(--one-deep); }
#one-bar > button.more { background: #fff; color: var(--one-deep); font-weight: 600; }
#one-bar > button.more:hover, #one-bar > button.more[aria-expanded="true"] { background: var(--one-tint); color: var(--one-deep); }
#one-bar > a:focus-visible, #one-bar > button:focus-visible { outline: 3px solid #ffd24a; outline-offset: -3px; }
#one-bar > button.more:focus-visible, #one-bar-all a:focus-visible, #one-bar-all button:focus-visible { outline: 3px solid #1a5fd0; outline-offset: -3px; }
#one-bar > a.t2, #one-bar > a.t3, #one-bar > a.t4, #one-bar > a.t5, #one-bar > a.app { display: none; }
body.has-one-bar { padding-bottom: calc(68px + env(safe-area-inset-bottom, 0px)); }

/* Every service, in one panel above the bar or beside the sidebar. */
#one-bar-all { position: absolute; left: 0; right: 0; bottom: 100%; max-height: calc(100vh - 90px); max-height: calc(100dvh - 90px);
  overflow-y: auto; overscroll-behavior: contain; box-sizing: border-box; margin: 0; padding: 12px 16px 20px; background: #fff; color: #1d2733;
  border-top: 1px solid #c9d3df; box-shadow: 0 -10px 30px rgba(11, 26, 46, .18); font-size: 15px; line-height: 1.35; text-align: left; }
#one-bar-all[hidden] { display: none; }
#one-bar-all .head { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin: 0 0 8px; }
#one-bar-all .title { margin: 0; padding: 0; font: 700 19px/1.3 'Segoe UI', Roboto, 'Noto Sans', Arial, sans-serif; color: #1d2733; }
#one-bar-all .close { min-height: 44px; margin: 0; padding: 0 16px; border: 1px solid #8a97a6; border-radius: 10px; background: #fff;
  color: #1d2733; font: 600 14px/1 'Segoe UI', Roboto, 'Noto Sans', Arial, sans-serif; cursor: pointer; }
#one-bar-all .groups { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 16px 20px; }
#one-bar-all .group { min-width: 0; }
#one-bar-all .name { margin: 0 0 4px; padding: 0 0 4px; border-bottom: 2px solid var(--one-tint);
  font: 700 14px/1.3 'Segoe UI', Roboto, 'Noto Sans', Arial, sans-serif; color: var(--one-accent); }
#one-bar-all ul { list-style: none; margin: 0; padding: 0; }
#one-bar-all li { margin: 0; padding: 0; }
#one-bar-all li::before { content: none; }
#one-bar-all li a { display: flex; align-items: center; min-height: 36px; padding: 2px 0; color: #1d2733; background: none; border: 0;
  text-decoration: none; font: 400 15px/1.3 'Segoe UI', Roboto, 'Noto Sans', Arial, sans-serif; }
#one-bar-all li a:hover { color: var(--one-accent); text-decoration: underline; }

/* Tablets: more services in the bar as the room grows, and the door to the app. */
@media (min-width: 840px) {
  #one-bar { padding: 4px 16px; font-size: 13px; }
  #one-bar > a, #one-bar > button { padding: 0 4px; }
  #one-bar > a.t2 { display: flex; }
  #one-bar > a.app { display: flex; padding: 0 8px; }
  #one-bar-all { padding: 16px 32px 28px; }
  #one-bar-all .groups { grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 20px 28px; }
  body.has-one-bar { padding-bottom: 72px; }
}

/* Computers: the sidebar. One-bar.js takes away (.cut) the services that do not fit the height of the screen. */
@media (min-width: 1200px) {
  #one-bar { --one-side: 92px; top: 0; bottom: 0; left: auto; right: auto; inset-inline-start: 0; width: var(--one-side); flex-direction: column;
    justify-content: flex-start; gap: 1px; padding: 8px 6px; font-size: 12px; border-top-width: 0; border-inline-end-width: 1px;
    box-shadow: 0 0 14px rgba(11, 26, 46, .3); }
  #one-bar > a, #one-bar > button { flex: 0 0 auto; min-height: 44px; padding: 3px 2px; gap: 1px; border-radius: 10px; }
  #one-bar > a span, #one-bar > button span { white-space: normal; overflow-wrap: break-word; }
  #one-bar > a svg, #one-bar > button svg { width: 20px; height: 20px; padding: 2px 8px; }
  #one-bar > a.t2, #one-bar > a.t3, #one-bar > a.t4, #one-bar > a.t5 { display: flex; }
  #one-bar > a.cut { display: none; }
  #one-bar > button.more { order: -1; margin-bottom: 6px; min-height: 52px; }
  #one-bar > a.app { margin-top: auto; border: 1px solid rgba(255, 255, 255, .7); padding: 5px 2px; }
  #one-bar.right #one-bar-all { left: auto; right: 100%; }  /* the panel itself is always left to right */
  body.has-one-bar { --one-room: 92px; padding-bottom: 0; padding-inline-start: var(--one-room) !important; }
  /* Strips measured on the whole screen (.op-band, #op-list) are measured from the sidebar instead. */
  body.has-one-bar .op-band { margin-inline: calc(50% - 50vw + var(--one-room) / 2); padding-inline: calc(50vw - 50% - var(--one-room) / 2); }
  body.has-one-bar #op-list { width: min(1760px, calc(100vw - 48px - var(--one-room))); }
  #one-bar-all { top: 0; bottom: 0; left: 100%; right: auto; width: min(1120px, calc(100vw - 108px)); max-height: none;
    border-top: 0; box-shadow: 12px 0 34px rgba(11, 26, 46, .28); }
}
@media (min-width: 1500px) {
  #one-bar { --one-side: 168px; padding: 10px 8px; font-size: 14px; }
  #one-bar > a, #one-bar > button { flex-direction: row; justify-content: flex-start; gap: 8px; min-height: 38px; padding: 2px 8px 2px 4px; text-align: start; }
  #one-bar > a svg, #one-bar > button svg { padding: 3px 6px; }
  #one-bar > button.more { min-height: 46px; font-size: 15px; }
  #one-bar > a.app { min-height: 46px; padding: 2px 8px 2px 4px; }
  body.has-one-bar { --one-room: 168px; }
  #one-bar-all { width: min(1240px, calc(100vw - 190px)); }
}
/* Wide screens: the page uses the width it has, and text, pictures and buttons grow with the screen.
   Nothing here changes a screen narrower than 1500 px, and lines of text stop at a length that is easy to read. */
@media screen and (min-width: 1500px) {
  body.has-one-bar { --wide: 1; }
  body.has-one-bar :is(.wrap, .lx-c, .ly-w, .lp-in, .fhgrid, .hdin, .hdin > ul, .fw-wrap, .svc-in, .pa-wrap, .ylux-in, .lr, .lp, .cat, .mk, .ql):not(.narrow) { max-width: min(1800px, 94%); }
  body.has-one-bar :is(.wrap, .lx-c) :is(.wrap, .cat, .mk, .ql):not(.narrow) { max-width: 100%; }
  :where(body.has-one-bar main) :where(p, li, dd):not(:where(nav *, header *)) { max-width: 85ch; }
}
@media screen and (min-width: 2200px) { body.has-one-bar { --wide: 1.15; zoom: 1.15; } }
@media screen and (min-width: 2800px) { body.has-one-bar { --wide: 1.3; zoom: 1.3; } }
@media screen and (min-width: 3400px) { body.has-one-bar { --wide: 1.5; zoom: 1.5; } }
/* 100vw does not shrink when the page is enlarged, so sizes that count from it are counted again here. */
@media screen and (min-width: 2200px) {
  body.has-one-bar .cookie { padding-inline: max(16px, calc((100% - 1200px) / 2)); }
  body.has-one-bar :is(.lx-row, .lx-top-in) { margin-inline: max(16px, 3%); }
  body.has-one-bar .site-nav.open { padding-inline: max(24px, 3%); }
  body.has-one-bar .op-band { margin-inline: calc(50% - 50vw / var(--wide) + var(--one-room) / 2); padding-inline: calc(50vw / var(--wide) - 50% - var(--one-room) / 2); }
  body.has-one-bar .ylux-feature.rev .ylux-ftxt { padding-right: 60px; }
  body.has-one-bar :is(.ylux-feature:not(.rev) .ylux-ftxt, .ylux-roots .ylux-in) { padding-left: 60px; }
}
@media print { #one-bar { display: none; } body.has-one-bar { padding-bottom: 0; padding-inline-start: 0 !important; } }
"""


def _pages(out):
    for folder, dirs, files in os.walk(out):
        dirs[:] = [d for d in dirs if not d.startswith(".")]
        for name in files:
            if name.endswith(".html"):
                yield os.path.join(folder, name)


def _file(target):
    page = re.split(r"[?#]", target)[0]
    return page + "index.html" if page == "" or page.endswith("/") else page


def config(site, places=None, accent=None, tint=None, app=None, match=None, skip=None, base=None, lift=True, langs=(), own="",
           exists=None, bar=None):
    """The bar of one site. `own` is put before an address of this site: "" for a folder of pages, "/" for an application.
    `bar` is this site's own list of services after the main places, when it differs from the family's (services.BAR)."""
    def to(address):
        return own + address[len(site):] if address.startswith(site) else address

    chosen = dict(services.PLACES)
    chosen.update(places or {})
    listed = services.BAR if bar is None else bar
    bar = [{"label": services.PLACE_LABELS[k], "icon": services.ICONS[k], "to": to(chosen[k]), "tier": 1} for k in KEYS]
    for key in KEYS:
        if match and key in match:
            bar[KEYS.index(key)]["match"] = match[key]
    taken = {b["to"] for b in bar}
    extra = [s for s in listed if to(s[2]) not in taken]  # a main place of this site is not offered twice
    for n, (label, mark, address) in enumerate(extra):
        bar.append({"label": label, "icon": services.ICONS[mark], "to": to(address), "tier": 2 + min(n // 3, 3)})
    groups = [{"title": title, "items": [[label, to(address)] for label, address in items]} for title, items in services.GROUPS]
    app = to(app or services.APP)
    if exists:
        for target in [b["to"] for b in bar] + [i[1] for g in groups for i in g["items"]] + [app]:
            if not target.startswith(("http", "/")) and not exists(_file(target)):
                raise SystemExit("one_bar: page %r is not in this site" % target)
    used = {b["label"] for b in bar} | {"All services", services.APP_LABEL}
    words = {code: {k: v for k, v in table.items() if k in used} for code, table in services.WORDS.items()}
    return {"bar": bar, "groups": groups, "app": app, "appLabel": services.APP_LABEL, "appIcon": services.ICONS["app"],
            "moreIcon": services.ICONS["more"], "langs": list(langs), "words": words, "accent": accent, "tint": tint,
            "skip": skip, "base": base, "lift": lift}


def script(settings):
    return JS.replace("__CONFIG__", json.dumps(settings, ensure_ascii=False, separators=(",", ":")))


def _write(path, text):
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write(text)


def apply(out, site, places=None, accent=None, tint=None, app=None, skip=(), pages=True, bar=None):
    """Adds the bar to every page under `out`. `skip` holds folder names (relative to out) left alone.
    With pages=False only one-bar.js and one-bar.css are written, for a site whose shared script loads the bar. With
    pages=SHARED the script line goes only on the pages that do not load that shared script (assets/site.js)."""
    out = os.path.abspath(out)
    # A language is kept in the bar's links only when every main place of this site exists in that language.
    local = [_file(v) for v in (places or {}).values() if not v.startswith(("http", "/"))]
    langs = sorted({m.group(1) for m in (LANG_FILE.match(n) for n in os.listdir(out)) if m})
    langs = [code for code in langs if code in services.WORDS and
             all(os.path.isfile(os.path.join(out, code + "-" + page)) for page in local if "/" not in page)]
    settings = config(site, places, accent, tint, app, langs=langs, exists=lambda f: os.path.isfile(os.path.join(out, f)), bar=bar)
    _write(os.path.join(out, "one-bar.js"), script(settings))
    _write(os.path.join(out, "one-bar.css"), CSS)
    done = 0
    for path in (_pages(out) if pages else ()):
        rel = os.path.relpath(path, out).replace(os.sep, "/")
        if any(rel == s or rel.startswith(s.rstrip("/") + "/") for s in skip):
            continue
        with open(path, encoding="utf-8") as f:
            text = f.read()
        if pages is not True and (pages in text or 'http-equiv="refresh"' in text):
            continue
        clean = TAG.sub("", text)
        at = clean.find("</head>")  # never on a lower-cased copy: a Turkish capital I with a dot grows there, and the place shifts
        if at < 0:
            continue
        up = "../" * rel.count("/")
        new = clean[:at] + MARK + '<script src="%sone-bar.js" defer></script>\n' % up + clean[at:]
        if new != text:
            _write(path, new)
        done += 1
    print("one_bar: %d services in the bar, %d in the panel, script line on %d pages" % (
        len(settings["bar"]), sum(len(g["items"]) for g in settings["groups"]), done))
    return done
