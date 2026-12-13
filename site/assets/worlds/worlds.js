/* Sector worlds: 70 sectors, each a small 3D world, for every place on the campus.
   Plain WebGL, no library, nothing sent anywhere. Reads assets/worlds/sectors70.json next to this file.
   <div data-honeycomb></div> draws the 70-sector honeycomb. Any [data-spot="Library"] opens the explorer for that place. */
(function () {
  "use strict";
  var BASE = (document.currentScript && document.currentScript.src || "assets/worlds/worlds.js").replace(/[^\/]*$/, "");
  var DATA = null, dlg = null, gl = null, engine = null, place = "Library", sector = 0, mode = "independent";

  /* ---- places: one line each, page to open, colour of the central building, its shape ---- */
  var PLACES = {
    "Library": ["Find trusted sources and keep your own notes.", "collate.html", "dome"],
    "Learning hours": ["One skill at a time: a short class, then practice.", "how-learning-works.html", "clock"],
    "Faculties": ["Follow a course pathway with a facilitator.", "catalogue.html", "block"],
    "Science labs": ["Practise and test before real work.", "how-learning-works.html", "glass"],
    "STEAM labs": ["Science, technology, engineering, arts and maths together.", "how-learning-works.html", "glass"],
    "Schools": ["Strong basics for new and returning learners.", "courses.html", "gable"],
    "Studios": ["Author your own course or publication.", "author.html", "block"],
    "CPD": ["Keep your professional skills current.", "courses.html", "block"],
    "Workplace": ["Turn learning into tasks and projects.", "workplace.html", "tower"],
    "Innovation hub": ["Try a new idea with a mentor.", "career-pathways.html", "glass"],
    "Marketplace": ["Offer your publications and services.", "marketplace.html", "gable"],
    "Sport and health": ["Look after body and mind while you learn.", "sectors.html", "arena"],
    "Makers": ["Make the work. Build real things with your hands.", "learning-tracks.html", "shed"],
    "Checkers": ["Check the work against the plan.", "how-learning-works.html", "gate"],
    "Validators": ["Test that the work does its job in real use.", "how-learning-works.html", "gate"],
    "Approvers": ["Sign off the work. A named person decides.", "how-learning-works.html", "gate"],
    "Farm school": ["Learn food, water and land skills.", "sector-agriculture.html", "barn"]
  };
  var PHOTOS = {}; Object.keys(PLACES).forEach(function (p) { PHOTOS[p] = p.toLowerCase().replace(/ /g, "-"); }); /* assets/worlds/img/<place>.jpg */
  var HUES = ["#3f8f4f", "#1f8a8a", "#b5672e", "#8a6d4b", "#3b62c4", "#c24f6b", "#7a5bb0", "#2e74b5", "#d0882b", "#54708c"];
  var GROUND = ["#7fae62", "#8fb39a", "#a9a7a1", "#c2ad86", "#8c9cc4", "#c9d6d2", "#b9b3c9", "#9fb0bd", "#cdb792", "#a5b0a0"];

  /* ---- what stands in each of the 70 worlds ---- */
  var PROPS = ("field tractor mast;greenhouse greenhouse field;barn fence tree;pond tank boat;silo tank belt;tree tree hill;truck silo container;" +
    "turbine solar turbine;stack tank pylon;pylon battery pylon;pond tank pipe;belt container bin;mast pond hill;pond solar wall;" +
    "gear arm belt;coil bench pylon;bench screen glassbox;car arm belt;plane arm bench;tank pipe flask;arm arm belt;" +
    "citymodel crane house;bridge crane truck;crane frame truck;house tower house;tower fan pipe;tower car mast;tripod hill mast;" +
    "screen desk screen;core screen screen;chart chart screen;wall core screen;rack rack rack;mast dish mast;frame screen glassbox;" +
    "bed cross screen;bed bed cross;flask glassbox flask;coil bed screen;cross house tree;ramp bench tree;pond tree dome;" +
    "chart desk shelf;vault coin chart;umbrella house car;chart tower coin;desk desk tower;column column shelf;desk tree desk;" +
    "shelf bin shelf;container shelf truck;container truck belt;train truck bridge;plane mast plane;ship container crane;house umbrella pond;" +
    "desk screen shelf;screen frame desk;mast screen stage;stage frame screen;frame stage coin;shelf shelf desk;goal stage goal;" +
    "column column flag;house house tree;cross truck mast;flask core desk;rocket dish mast;hill truck belt;core rack glassbox").split(";").map(function (s) { return s.split(" "); });
  /* illustrative partners each sector leans on (sector numbers) */
  var LINKS = ("11 52;10 11;36 5;55 13;1 50;13 1;52 5;10 16;20 13;8 33;12 40;20 51;14 40;27 22;21 18;10 17;33 39;10 53;54 68;38 17;15 30;" +
    "23 27;24 28;26 20;44 48;10 41;34 53;23 69;30 35;31 33;30 43;33 48;10 32;68 32;58 60;39 37;41 36;20 67;17 36;65 11;39 63;63 40;" +
    "44 48;32 46;66 44;47 67;49 46;64 43;57 47;52 44;55 50;53 55;18 23;19 56;52 28;54 61;58 49;35 57;62 34;61 35;60 62;59 58;42 56;" +
    "48 65;40 57;64 34;57 70;34 19;28 13;33 67").split(";").map(function (s) { return s.split(" ").map(Number); });

  /* ---- tiny matrix and mesh kit ---- */
  function rgb(h) { var n = parseInt(h.slice(1), 16); return [(n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }
  function persp(f, a, n, r) { var t = 1 / Math.tan(f / 2); return [t / a, 0, 0, 0, 0, t, 0, 0, 0, 0, (r + n) / (n - r), -1, 0, 0, 2 * r * n / (n - r), 0]; }
  function norm(v) { var l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function look(e, c) {
    var z = norm([e[0] - c[0], e[1] - c[1], e[2] - c[2]]), x = norm(cross([0, 1, 0], z)), y = cross(z, x);
    return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1];
  }
  function mul(a, b) { var o = []; for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++) { var s = 0; for (var k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o.push(s); } return o; }

  function Mesh() { this.v = []; this.ox = 0; this.oz = 0; this.oy = 0; this.s = 1; this.a = 0; }
  Mesh.prototype = {
    at: function (x, z, s, a, y) { this.ox = x; this.oz = z; this.s = s || 1; this.a = a || 0; this.oy = y || 0; return this; },
    p: function (q) { var c = Math.cos(this.a), s = Math.sin(this.a); return [this.ox + (q[0] * c + q[2] * s) * this.s, this.oy + q[1] * this.s, this.oz + (-q[0] * s + q[2] * c) * this.s]; },
    tri: function (a, b, c, col) { a = this.p(a); b = this.p(b); c = this.p(c); var n = norm(cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]])), v = this.v; [a, b, c].forEach(function (q) { v.push(q[0], q[1], q[2], n[0], n[1], n[2], col[0], col[1], col[2]); }); },
    quad: function (a, b, c, d, col) { this.tri(a, b, c, col); this.tri(a, c, d, col); },
    box: function (x, y, z, w, h, d, c) {
      c = typeof c === "string" ? rgb(c) : c; var X = x + w / 2, x0 = x - w / 2, Y = y + h, Z = z + d / 2, z0 = z - d / 2;
      this.quad([x0, y, Z], [X, y, Z], [X, Y, Z], [x0, Y, Z], c); this.quad([X, y, z0], [x0, y, z0], [x0, Y, z0], [X, Y, z0], c);
      this.quad([X, y, Z], [X, y, z0], [X, Y, z0], [X, Y, Z], c); this.quad([x0, y, z0], [x0, y, Z], [x0, Y, Z], [x0, Y, z0], c);
      this.quad([x0, Y, Z], [X, Y, Z], [X, Y, z0], [x0, Y, z0], c); return this;
    },
    cyl: function (x, y, z, r, h, c, r2, n) { /* r2 = top radius; 0 gives a cone */
      c = typeof c === "string" ? rgb(c) : c; r2 = r2 == null ? r : r2; n = n || 14;
      for (var i = 0; i < n; i++) {
        var a = i / n * 6.2832, b = (i + 1) / n * 6.2832, A = [Math.sin(a), Math.cos(a)], B = [Math.sin(b), Math.cos(b)];
        this.quad([x + A[0] * r, y, z + A[1] * r], [x + B[0] * r, y, z + B[1] * r], [x + B[0] * r2, y + h, z + B[1] * r2], [x + A[0] * r2, y + h, z + A[1] * r2], c);
        if (r2) this.tri([x, y + h, z], [x + A[0] * r2, y + h, z + A[1] * r2], [x + B[0] * r2, y + h, z + B[1] * r2], c);
      } return this;
    },
    ball: function (x, y, z, r, c, half) { for (var i = half ? 3 : 0; i < 6; i++) { var t0 = -1.5708 + i / 6 * 3.1416, t1 = t0 + 3.1416 / 6; this.cyl(x, y + Math.sin(t0) * r, z, Math.cos(t0) * r, (Math.sin(t1) - Math.sin(t0)) * r, c, Math.max(0.001, Math.cos(t1) * r), 16); } return this; },
    roof: function (x, y, z, w, h, d, c) { c = rgb(c); var X = x + w / 2, x0 = x - w / 2, Z = z + d / 2, z0 = z - d / 2, Y = y + h; this.quad([x0, y, Z], [X, y, Z], [X, Y, z], [x0, Y, z], c); this.quad([X, y, z0], [x0, y, z0], [x0, Y, z], [X, Y, z], c); this.tri([X, y, Z], [X, y, z0], [X, Y, z], c); this.tri([x0, y, z0], [x0, y, Z], [x0, Y, z], c); return this; }
  };
  var W = "#f2f4f7", G = "#8793a3", D = "#2b3a50", BL = "#8fc7e8", WO = "#8a5a35", GR = "#3f8a4a", Y = "#f2b632";

  /* ---- the prop kit: each stands on a spot about 2 units wide; c = the sector's colour ---- */
  var KIT = {
    field: function (m, c) { m.box(0, 0, 0, 3, .08, 2.6, "#6b4a2d"); for (var i = -4; i < 5; i++) m.box(i * .32, .08, 0, .14, .28, 2.4, i % 2 ? GR : "#7fbf55"); },
    tractor: function (m, c) { m.box(0, .4, 0, 1.4, .5, .7, c); m.box(-.35, .9, 0, .6, .6, .6, BL); m.ball(-.45, .42, .42, .42, D); m.ball(-.45, .42, -.42, .42, D); m.ball(.5, .28, .4, .28, D); m.ball(.5, .28, -.4, .28, D); },
    mast: function (m, c) { m.cyl(0, 0, 0, .07, 3, G); m.box(0, 2.3, 0, .9, .08, .08, W); m.box(.35, 1.5, 0, .4, .5, .1, c); m.ball(0, 3.05, 0, .14, Y); },
    greenhouse: function (m) { m.box(0, 0, 0, 2.4, .9, 1.5, "#bfe6dc"); m.roof(0, .9, 0, 2.4, .6, 1.5, "#d9f4ee"); for (var i = -1; i < 2; i++) m.box(i * .8, 0, .78, .05, .95, .05, W); },
    barn: function (m) { m.box(0, 0, 0, 2, 1.1, 1.5, "#a8452f"); m.roof(0, 1.1, 0, 2.2, .8, 1.7, "#5b6675"); m.box(0, 0, .77, .6, .8, .04, W); },
    fence: function (m) { for (var i = -3; i < 4; i++) m.box(i * .4, 0, 0, .08, .6, .08, W); m.box(0, .4, 0, 2.6, .07, .05, W); m.box(-.5, .25, .7, .7, .4, .35, "#f5efe4"); m.box(-.1, .5, .7, .25, .25, .25, D); m.box(.6, .25, -.6, .7, .4, .35, WO); },
    tree: function (m) { [[0, 0, 1], [.8, .5, .7], [-.7, .6, .8]].forEach(function (t) { m.cyl(t[0], 0, t[1], .09, .7 * t[2], WO); m.ball(t[0], 1.1 * t[2], t[1], .55 * t[2], GR); }); },
    hill: function (m) { m.cyl(0, 0, 0, 1.5, 1.5, "#7c8f6a", .12, 9); m.cyl(.9, 0, .5, .9, .8, "#93a37f", .1, 8); },
    pond: function (m) { m.cyl(0, 0, 0, 1.4, .07, "#d8cfb5"); m.cyl(0, .02, 0, 1.25, .09, "#3f9fd0"); m.box(.2, .1, .2, .5, .03, .1, "#bfe4f5"); },
    tank: function (m, c) { m.cyl(0, 0, 0, .7, 1.4, W); m.ball(0, 1.4, 0, .7, c, 1); m.cyl(1, 0, .2, .4, .9, "#cdd5de"); },
    boat: function (m, c) { m.box(0, .1, 0, 1.8, .4, .6, c); m.cyl(0, .5, 0, .05, 1.6, WO); m.tri([.05, .7, 0], [.9, .7, 0], [.05, 2, 0], rgb(W)); m.tri([.9, .7, 0], [.05, .7, 0], [.05, 2, 0], rgb(W)); },
    silo: function (m, c) { [-.5, .5].forEach(function (x) { m.cyl(x, 0, 0, .45, 2, "#cdd5de"); m.cyl(x, 2, 0, .45, .4, c, 0); }); },
    belt: function (m, c) { m.box(0, .4, 0, 2.8, .12, .6, D); [-1.2, 0, 1.2].forEach(function (x) { m.box(x, 0, 0, .1, .4, .5, G); m.box(x * .8 + .1, .52, 0, .4, .36, .4, x ? c : Y); }); },
    truck: function (m, c) { m.box(-.3, .35, 0, 1.7, 1, .8, W); m.box(.85, .35, 0, .5, .75, .8, c); [-.8, .7].forEach(function (x) { m.ball(x, .25, .36, .25, D); m.ball(x, .25, -.36, .25, D); }); },
    container: function (m, c) { m.box(0, 0, 0, 2, .7, .8, c); m.box(.15, .7, 0, 2, .7, .8, "#c9773a"); m.box(-.3, 0, .95, 2, .7, .8, "#3c7f8f"); },
    turbine: function (m) { m.cyl(0, 0, 0, .12, 3.4, W, .07); m.box(0, 3.35, 0, .25, .2, .5, W); for (var i = 0; i < 3; i++) { var a = i * 2.094 + .4, x = Math.sin(a), y = Math.cos(a); m.tri([y * .1, 3.45 - x * .1, .3], [-y * .1, 3.45 + x * .1, .3], [x * 1.5, 3.45 + y * 1.5, .3], rgb(W)); m.tri([-y * .1, 3.45 + x * .1, .29], [y * .1, 3.45 - x * .1, .29], [x * 1.5, 3.45 + y * 1.5, .29], rgb("#dfe5ec")); } },
    solar: function (m) { for (var i = -1; i < 2; i++) { m.box(0, 0, i * .8, .08, .4, .08, G); m.quad([-1.2, .3, i * .8 + .35], [1.2, .3, i * .8 + .35], [1.2, .8, i * .8 - .25], [-1.2, .8, i * .8 - .25], rgb("#1f4f9a")); } },
    stack: function (m, c) { m.cyl(0, 0, 0, .8, 1.8, "#d7dbe0", .55); m.cyl(1.2, 0, .3, .16, 2.8, W); m.cyl(1.2, 2.3, .3, .17, .25, c); },
    pylon: function (m) { m.cyl(0, 0, 0, .5, 3, G, .06, 4); m.box(0, 2.2, 0, 1.8, .07, .07, G); m.box(0, 2.7, 0, 1.2, .07, .07, G); [-.8, .8].forEach(function (x) { m.cyl(x, 1.95, 0, .05, .25, Y); }); },
    battery: function (m, c) { for (var i = -1; i < 2; i++) { m.box(i * .8, 0, 0, .65, 1.2, .8, W); m.box(i * .8, .85, .41, .45, .15, .03, c); } },
    pipe: function (m, c) { m.cyl(-.9, 0, 0, .16, 1, c); m.cyl(.9, 0, 0, .16, 1, c); m.box(0, .9, 0, 2.1, .3, .3, c); m.cyl(0, 1.2, 0, .3, .1, Y); },
    bin: function (m, c) { [["#3f8a4a", -.8], [c, 0], [Y, .8]].forEach(function (b) { m.box(b[1], 0, 0, .6, .9, .6, b[0]); m.box(b[1], .9, 0, .68, .1, .68, D); }); },
    wall: function (m, c) { m.box(0, 0, 0, 2.6, 1.1, .3, "#9aa5b1"); for (var i = -1; i < 2; i++) m.box(i * .9, 1.1, 0, .5, .35, .3, "#9aa5b1"); m.box(0, .3, .17, .5, .5, .04, c); },
    gear: function (m, c) { m.box(0, 0, 0, 1.4, .5, .8, D); m.cyl(0, .5, 0, .6, .25, c); for (var i = 0; i < 8; i++) { var a = i * .785; m.box(Math.sin(a) * .65, .5, Math.cos(a) * .65, .2, .25, .2, c); } m.cyl(0, .7, 0, .15, .4, W); },
    arm: function (m, c) { m.cyl(0, 0, 0, .45, .35, D); m.box(0, .35, 0, .28, 1.2, .28, c); m.box(.45, 1.45, 0, 1.2, .22, .22, c); m.box(1, .95, 0, .14, .5, .14, G); m.ball(0, 1.55, 0, .22, W); m.box(1, 0, 0, .5, .5, .5, Y); },
    coil: function (m, c) { m.box(0, 0, 0, 1.6, .2, .9, D); m.cyl(-.4, .2, 0, .32, 1, "#c27a3a"); m.cyl(.4, .2, 0, .32, 1, "#c27a3a"); m.box(0, 1.2, 0, 1.4, .18, .5, c); },
    bench: function (m, c) { m.box(0, .6, 0, 2, .1, .9, W); [-.9, .9].forEach(function (x) { m.box(x, 0, 0, .1, .6, .8, G); }); m.box(-.4, .7, 0, .5, .35, .4, c); m.cyl(.5, .7, 0, .1, .4, BL); },
    screen: function (m, c) { m.box(0, 0, 0, .1, .7, .1, G); m.box(0, .7, 0, 1.9, 1.15, .1, D); m.box(0, .78, .07, 1.7, 1, .02, c); m.box(-.4, .9, .09, .5, .5, .02, W); m.box(.4, .9, .09, .6, .12, .02, W); m.box(.4, 1.15, .09, .6, .12, .02, W); },
    glassbox: function (m, c) { m.box(0, 0, 0, 1.8, .15, 1.4, D); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (q) { m.box(q[0] * .85, .15, q[1] * .65, .07, 1.4, .07, W); }); m.box(0, 1.55, 0, 1.8, .1, 1.4, BL); m.ball(0, .75, 0, .38, c); },
    car: function (m, c) { m.box(0, .25, 0, 1.7, .4, .8, c); m.box(-.05, .65, 0, .9, .35, .7, BL); [-.55, .55].forEach(function (x) { m.ball(x, .22, .4, .2, D); m.ball(x, .22, -.4, .2, D); }); },
    plane: function (m, c) { m.box(0, .5, 0, 2.6, .4, .4, W); m.box(.1, .6, 0, .6, .08, 2.6, W); m.box(-1.15, .85, 0, .35, .6, .08, c); m.box(-1.15, .75, 0, .3, .06, .9, W); m.cyl(.6, 0, 0, .05, .5, G); m.cyl(-.4, 0, .25, .05, .5, G); m.cyl(-.4, 0, -.25, .05, .5, G); },
    flask: function (m, c) { m.box(0, 0, 0, 1.8, .6, .8, W); m.cyl(-.4, .6, 0, .35, .6, c, .1); m.cyl(-.4, 1.2, 0, .1, .25, BL); m.cyl(.4, .6, 0, .13, .8, Y); },
    crane: function (m) { m.box(0, 0, 0, .5, .2, .5, D); m.box(0, .2, 0, .2, 3.2, .2, Y); m.box(.7, 3.3, 0, 2.6, .15, .15, Y); m.box(-.5, 3, 0, .4, .35, .3, D); m.box(1.6, 2, 0, .03, 1.3, .03, D); m.box(1.6, 1.7, 0, .5, .3, .4, "#c24f3f"); },
    citymodel: function (m, c) { m.box(0, 0, 0, 2.2, .5, 1.6, WO); for (var i = 0; i < 12; i++) m.box(-.8 + i % 4 * .53, .5, -.5 + (i / 4 | 0) * .5, .3, .25 + i * 7 % 5 * .16, .3, i % 3 ? W : c); },
    house: function (m, c) { m.box(0, 0, 0, 1.3, .9, 1.1, "#f3ead9"); m.roof(0, .9, 0, 1.5, .6, 1.3, c); m.box(0, 0, .56, .3, .55, .03, WO); },
    bridge: function (m, c) { m.box(0, .7, 0, 3, .12, .7, G); [-.8, .8].forEach(function (x) { m.box(x, 0, .3, .12, 2, .12, c); m.box(x, 0, -.3, .12, 2, .12, c); m.tri([x, 2, .3], [x - .7, .8, .3], [x + .7, .8, .3], rgb(W)); m.tri([x, 2, .3], [x + .7, .8, .3], [x - .7, .8, .3], rgb(W)); }); },
    frame: function (m, c) { for (var f = 0; f < 3; f++) { m.box(0, f * .8 + .72, 0, 1.6, .08, 1.2, W); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (q) { m.box(q[0] * .75, f * .8, q[1] * .55, .1, .75, .1, c); }); } },
    tower: function (m, c) { m.box(0, 0, 0, 1, 2.8, 1, BL); for (var i = 1; i < 7; i++) m.box(0, i * .42, 0, 1.05, .07, 1.05, W); m.box(0, 2.8, 0, .6, .3, .6, c); },
    fan: function (m, c) { m.box(0, 0, 0, 1.4, 1, 1, W); m.cyl(0, 1, 0, .4, .15, D); m.box(0, 1.15, 0, .7, .04, .14, c); m.box(0, 1.15, 0, .14, .04, .7, c); },
    tripod: function (m, c) { for (var i = 0; i < 3; i++) { var a = i * 2.094; m.tri([0, 1.3, 0], [Math.sin(a) * .5, 0, Math.cos(a) * .5], [Math.sin(a) * .5 + .08, 0, Math.cos(a) * .5 + .05], rgb(Y)); m.tri([0, 1.3, 0], [Math.sin(a) * .5 + .08, 0, Math.cos(a) * .5 + .05], [Math.sin(a) * .5, 0, Math.cos(a) * .5], rgb(Y)); } m.box(0, 1.3, 0, .35, .4, .35, c); },
    desk: function (m, c) { m.box(0, .55, 0, 1.7, .08, .8, WO); [-.75, .75].forEach(function (x) { m.box(x, 0, 0, .08, .55, .7, D); }); m.box(0, .63, -.15, .6, .45, .05, D); m.box(0, .67, -.12, .52, .36, .02, c); person(m, 0, .75, c); },
    core: function (m, c) { m.cyl(0, 0, 0, .6, .25, D); m.ball(0, 1.25, 0, .6, c); for (var i = 0; i < 8; i++) { var a = i * .785; m.ball(Math.sin(a) * 1.1, 1.25 + Math.cos(i * 2) * .4, Math.cos(a) * 1.1, .13, i % 2 ? W : Y); } },
    chart: function (m, c) { m.box(0, 0, 0, 2.2, .1, .8, D); [.5, .9, 1.4, 1.1, 1.9].forEach(function (h, i) { m.box(-.85 + i * .42, .1, 0, .3, h, .4, i % 2 ? W : c); }); },
    rack: function (m, c) { m.box(0, 0, 0, 1, 2, .9, D); for (var i = 0; i < 6; i++) { m.box(0, .15 + i * .3, .46, .85, .18, .02, "#43546d"); m.box(.3, .2 + i * .3, .48, .1, .06, .02, i % 2 ? "#59d98c" : c); } },
    dish: function (m, c) { m.cyl(0, 0, 0, .15, .9, G); m.cyl(0, .9, 0, .12, .45, W, 1); m.cyl(0, .95, 0, .04, .9, c); },
    bed: function (m, c) { m.box(0, .35, 0, 1.8, .2, .8, W); m.box(-.65, .55, 0, .35, .12, .6, BL); m.box(.25, .55, 0, 1.1, .08, .82, c); [-.8, .8].forEach(function (x) { m.box(x, 0, 0, .08, .35, .7, G); }); m.box(-.95, .3, 0, .07, .7, .8, G); },
    cross: function (m, c) { m.box(0, 0, 0, 1.6, 1.3, 1.1, W); m.box(0, .35, .57, .2, .7, .03, "#2f9e6a"); m.box(0, .6, .57, .7, .2, .03, "#2f9e6a"); m.box(0, 1.3, 0, 1.7, .1, 1.2, c); },
    ramp: function (m, c) { m.quad([-1.2, .02, .4], [1, .6, .4], [1, .6, -.4], [-1.2, .02, -.4], rgb(G)); m.box(1.3, 0, 0, .7, .6, .8, G); m.box(0, .9, .42, 2.2, .06, .06, c); m.box(-.9, 0, .42, .06, .9, .06, c); m.box(.9, .4, .42, .06, .5, .06, c); },
    dome: function (m, c) { m.cyl(0, 0, 0, 1, .4, W); m.ball(0, .4, 0, 1, c, 1); },
    vault: function (m, c) { m.box(0, 0, 0, 1.5, 1.5, 1.2, G); m.ball(0, .75, .6, .45, D); m.box(0, .72, 1.02, .6, .07, .05, Y); m.box(0, .45, 1.02, .07, .6, .05, Y); m.box(0, 1.5, 0, 1.6, .12, 1.3, c); },
    coin: function (m) { [0, .16, .32, .48, .64].forEach(function (y, i) { m.cyl(-.35, y, 0, .4, .13, i % 2 ? Y : "#e0a020"); if (i < 3) m.cyl(.55, y, .1, .4, .13, i % 2 ? Y : "#e0a020"); }); },
    umbrella: function (m, c) { m.cyl(0, 0, 0, .05, 1.6, WO); m.cyl(0, 1.5, 0, 1.1, .5, c, 0, 10); m.box(.5, .2, 0, .9, .12, .4, W); },
    column: function (m, c) { m.box(0, 0, 0, 2.2, .2, 1.2, W); [-.8, -.27, .27, .8].forEach(function (x) { m.cyl(x, .2, .3, .12, 1.3, W); }); m.box(0, .2, -.25, 1.8, 1.3, .5, "#dfe3ea"); m.box(0, 1.5, 0, 2.2, .15, 1.1, W); m.roof(0, 1.65, 0, 2.2, .45, 1.1, c); },
    shelf: function (m, c) { m.box(0, 0, -.2, 1.9, 1.8, .1, WO); for (var r = 0; r < 4; r++) { m.box(0, r * .5 + .05, 0, 1.9, .06, .45, WO); for (var i = 0; i < 8; i++) if (r < 3) m.box(-.8 + i * .23, r * .5 + .11, 0, .16, .26 + (i * 3 + r) % 4 * .04, .3, [c, Y, BL, "#c24f6b"][(i + r) % 4]); } },
    train: function (m, c) { [-.2, .2].forEach(function (z) { m.box(0, 0, z, 3.2, .06, .06, G); }); m.box(-.8, .15, 0, 1.5, .8, .7, W); m.box(.8, .15, 0, 1.5, .8, .7, c); m.box(-.8, .55, 0, 1.3, .22, .72, D); m.box(.8, .55, 0, 1.3, .22, .72, D); },
    ship: function (m, c) { m.box(0, 0, 0, 3.2, .05, 1.8, "#3f9fd0"); m.box(0, .05, 0, 2.4, .5, .8, D); m.box(-.8, .55, 0, .5, .9, .6, W); [0, .5].forEach(function (x, i) { m.box(x, .55, 0, .45, .35, .6, i ? c : Y); }); m.box(.95, .55, 0, .3, .35, .6, "#c24f6b"); },
    stage: function (m, c) { m.box(0, 0, 0, 2.4, .3, 1.4, D); m.box(0, .3, -.6, 2.4, 1.6, .1, c); m.box(-1.1, .3, .4, .07, 1.7, .07, G); m.box(1.1, .3, .4, .07, 1.7, .07, G); m.box(0, 1.95, .4, 2.3, .1, .1, G); person(m, 0, 0, Y, .3); },
    goal: function (m, c) { m.box(0, 0, 0, 2.6, .04, 2, "#4fa35a"); m.box(-1, 0, -.6, .08, 1, .08, W); m.box(1, 0, -.6, .08, 1, .08, W); m.box(0, 1, -.6, 2.1, .08, .08, W); m.ball(.3, .2, .4, .18, W); person(m, -.4, .5, c); },
    flag: function (m, c) { m.cyl(0, 0, 0, .06, 2.8, G); m.box(.55, 2, 0, 1, .7, .05, c); m.cyl(0, 0, 0, .4, .15, W); },
    rocket: function (m, c) { m.cyl(0, 0, 0, .8, .15, G); m.cyl(0, .3, 0, .35, 2, W); m.cyl(0, 2.3, 0, .35, .8, c, 0); [0, 2.09, 4.19].forEach(function (a) { m.box(Math.sin(a) * .42, .2, Math.cos(a) * .42, .15, .7, .15, c); }); m.box(1, 0, 0, .2, 2.4, .2, "#c24f3f"); }
  };
  function person(m, x, z, c, y) { y = y || 0; m.cyl(x, y, z, .085, .34, c, .07, 8); m.ball(x, y + .42, z, .08, "#b98058"); }

  /* ---- the building of the chosen place, in the middle ---- */
  function hall(m, kind, c) {
    if (kind === "dome") { m.box(0, 0, 0, 3.2, 1.6, 2.4, W); for (var i = -3; i < 4; i++) m.cyl(i * .42, 0, 1.35, .1, 1.5, W); m.box(0, 1.5, .1, 3.5, .15, 2.9, "#dfe3ea"); m.cyl(0, 1.65, 0, .95, .4, W); m.ball(0, 2.05, 0, .95, c, 1); m.cyl(0, 3, 0, .05, .5, Y); }
    else if (kind === "clock") { m.box(0, 0, 0, 1.1, 3.6, 1.1, "#d9c9a8"); m.box(0, 3.6, 0, 1.3, 1, 1.3, W); m.cyl(0, 4.6, 0, .9, 1.1, c, 0, 4); m.box(0, 3.8, .67, .6, .6, .03, D); m.box(0, 4.08, .7, .05, .25, .02, W); m.box(.1, 4.08, .7, .2, .05, .02, W); }
    else if (kind === "gable") { m.box(0, 0, 0, 3.2, 1.4, 2, "#f3ead9"); m.roof(0, 1.4, 0, 3.5, 1, 2.3, c); for (var g = -2; g < 3; g++) m.box(g * .6, .4, 1.01, .32, .6, .03, BL); }
    else if (kind === "tower") { m.box(-.6, 0, 0, 1.3, 4, 1.3, BL); m.box(.8, 0, .1, 1.3, 2.6, 1.3, "#a9d4ea"); for (var t = 1; t < 10; t++) { m.box(-.6, t * .4, 0, 1.35, .06, 1.35, W); if (t < 7) m.box(.8, t * .4, .1, 1.35, .06, 1.35, W); } m.box(-.6, 4, 0, .8, .25, .8, c); }
    else if (kind === "arena") { m.cyl(0, 0, 0, 1.9, 1.1, W, 2.1, 24); m.cyl(0, 1.02, 0, 1.6, .1, "#4fa35a", 1.6, 24); m.cyl(0, 1.1, 0, 2.15, .12, c, 1.8, 24); }
    else if (kind === "shed" || kind === "barn") { m.box(0, 0, 0, 3, 1.4, 2, kind === "barn" ? "#a8452f" : "#c3ccd6"); for (var s = -1; s < 2; s++) m.roof(s, 1.4, 0, 1, .7, 2, kind === "barn" ? "#5b6675" : c); m.box(0, 0, 1.02, 1.1, 1, .03, D); }
    else if (kind === "gate") { m.box(-1.2, 0, 0, .7, 2.2, 1, W); m.box(1.2, 0, 0, .7, 2.2, 1, W); m.box(0, 2.2, 0, 3.3, .5, 1.1, c); m.box(-.22, .75, .1, .16, .5, .16, "#2f9e6a"); m.box(.12, .75, .1, .16, .95, .16, "#2f9e6a"); person(m, -.5, 1, D); person(m, .5, 1, c); }
    else { m.box(0, 0, 0, 3, 2.2, 1.8, kind === "glass" ? BL : "#e6e1d6"); for (var f = 0; f < 4; f++) m.box(0, f * .7, 0, 3.08, .1, 1.88, W); for (var q = -3; q < 4; q++) m.box(q * .45, 0, .93, .06, 2.2, .04, W); m.box(0, 2.2, 0, 2.2, .12, 1.2, c); m.box(.7, 2.32, 0, .5, .3, .5, GR); }
  }

  function island(m, i, x, z, scale, withHall) { /* one sector's world */
    var f = i / 7 | 0, c = HUES[f], s = scale, k = withHall ? PLACES[place][2] : null, P = PROPS[i];
    m.at(x, z, s, 0, -.5 * s); m.cyl(0, 0, 0, 5.4, .5, "#7d6a55", 5.8, 36); m.at(x, z, s, 0); m.cyl(0, -.01, 0, 5.8, .05, GROUND[f], 5.75, 36);
    m.cyl(0, .03, 0, 3.1, .02, "#d9dde3", 3.1, 36); m.cyl(0, .05, 0, 2.6, .02, GROUND[f], 2.6, 36);
    if (k) { m.at(x, z, s * .8, 0, .05); hall(m, k, c); } else { m.at(x, z, s, .4, .05); KIT[P[0]](m, c); }
    for (var n = 0; n < 6; n++) {
      var a = n * 1.0472 + .5 + i % 5 * .12, r = 4.15, px = x + Math.sin(a) * r * s, pz = z + Math.cos(a) * r * s;
      m.at(px, pz, s * (n % 2 ? .62 : .85), a + n, .05); KIT[P[n % 3]](m, c);
    }
    m.at(x, z, s, 0, .05); for (var w = 0; w < 9; w++) { var b = w * .7 + i; person(m, Math.sin(b) * (2.75 + w % 3 * .15), Math.cos(b) * (2.75 + w % 3 * .15), [c, D, W, Y][w % 4]); }
  }
  function walkway(m, x, z, c) { var l = Math.hypot(x, z), a = Math.atan2(x, z); m.at(x / 2, z / 2, 1, a, -.05); m.box(0, 0, 0, .7, .1, l, "#e7ebf0"); m.box(.38, .1, 0, .05, .3, l, c); m.box(-.38, .1, 0, .05, .3, l, c); }
  function build() {
    var m = new Mesh(), i = sector - 1, R = 6.4;
    if (mode === "independent") { island(m, i, 0, 0, 1, true); }
    else if (mode === "interdependent") { R = 13; LINKS[i].forEach(function (n, k) { var x = k ? -10 : 10, z = k ? -3 : -3; walkway(m, x, z, Y); island(m, n - 1, x, z, .65, false); }); island(m, i, 0, 0, 1, true); }
    else { R = 17; island(m, i, 0, 0, 1, true); var f = i / 7 | 0, n = 0; for (var k = f * 7; k < f * 7 + 7; k++) if (k !== i) { var a = n++ * 1.0472, x = Math.sin(a) * 11, z = Math.cos(a) * 11; walkway(m, x, z, Y); island(m, k, x, z, .62, false); } }
    return { v: new Float32Array(m.v), R: R };
  }

  /* ---- drawing ---- */
  function Engine(cv) {
    gl = cv.getContext("webgl", { antialias: true }); if (!gl) return null;
    function sh(t, s) { var o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; }
    var pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, "attribute vec3 p,n,c;uniform mat4 m;varying vec3 C;varying float d;void main(){float l=max(dot(n,normalize(vec3(.5,.9,.6))),0.);C=c*(vec3(.46,.5,.58)+l*vec3(.62,.58,.48));gl_Position=m*vec4(p,1.);d=gl_Position.w;}"));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, "precision mediump float;varying vec3 C;varying float d;uniform vec3 s;uniform float r;void main(){gl_FragColor=vec4(mix(C,s,clamp((d-r*2.6)/(r*4.),0.,.55)),1.);}"));
    gl.linkProgram(pr); gl.useProgram(pr); var buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    ["p", "n", "c"].forEach(function (a, i) { var l = gl.getAttribLocation(pr, a); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 3, gl.FLOAT, false, 36, i * 12); });
    gl.enable(gl.DEPTH_TEST);
    var E = { yaw: .6, pitch: .42, zoom: 1, n: 0, R: 6, spin: !matchMedia("(prefers-reduced-motion: reduce)").matches, on: false };
    E.load = function () { var b = build(); gl.bufferData(gl.ARRAY_BUFFER, b.v, gl.STATIC_DRAW); E.n = b.v.length / 9; E.R = b.R; E.draw(); };
    E.draw = function () {
      var q = Math.min(devicePixelRatio || 1, 2), w = cv.clientWidth * q | 0, h = cv.clientHeight * q | 0; if (!w || !h) return;
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      var s = rgb("#cfe6f5"), a = w / h, D = E.R * 2.05 * E.zoom * (a < 1.2 ? 1.2 / a : 1), e = [Math.sin(E.yaw) * Math.cos(E.pitch) * D, Math.sin(E.pitch) * D, Math.cos(E.yaw) * Math.cos(E.pitch) * D];
      gl.viewport(0, 0, w, h); gl.clearColor(s[0], s[1], s[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniformMatrix4fv(gl.getUniformLocation(pr, "m"), false, new Float32Array(mul(persp(.75, a, .3, 250), look(e, [0, .6, 0]))));
      gl.uniform3fv(gl.getUniformLocation(pr, "s"), s); gl.uniform1f(gl.getUniformLocation(pr, "r"), E.R); gl.drawArrays(gl.TRIANGLES, 0, E.n);
    };
    var last = 0; function tick(t) { if (!E.on) return; if (E.spin && !E.drag) E.yaw += Math.min(60, t - last) * .00018; last = t; E.draw(); requestAnimationFrame(tick); }
    E.start = function () { if (!E.on) { E.on = true; requestAnimationFrame(tick); } }; E.stop = function () { E.on = false; };
    cv.addEventListener("pointerdown", function (e) { E.drag = [e.clientX, e.clientY]; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener("pointermove", function (e) { if (!E.drag) return; E.yaw -= (e.clientX - E.drag[0]) * .007; E.pitch = Math.max(.08, Math.min(1.4, E.pitch + (e.clientY - E.drag[1]) * .006)); E.drag = [e.clientX, e.clientY]; });
    ["pointerup", "pointercancel"].forEach(function (n) { cv.addEventListener(n, function () { E.drag = null; }); });
    cv.addEventListener("wheel", function (e) { e.preventDefault(); E.zoom = Math.max(.35, Math.min(1.6, E.zoom * (e.deltaY > 0 ? 1.08 : .93))); }, { passive: false });
    cv.addEventListener("keydown", function (e) { var k = { ArrowLeft: [-.12, 0], ArrowRight: [.12, 0], ArrowUp: [0, .08], ArrowDown: [0, -.08] }[e.key]; if (k) { e.preventDefault(); E.yaw += k[0]; E.pitch = Math.max(.08, Math.min(1.4, E.pitch + k[1])); } });
    return E;
  }

  /* ---- the explorer window ---- */
  function el(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
  function $(s) { return dlg.querySelector(s); }
  function make() {
    dlg = el("dialog", "wd"); dlg.setAttribute("aria-labelledby", "wd-h");
    dlg.innerHTML = '<div class="wd-top"><label>Place <select class="wd-place"></select></label><label class="wd-find">Find a sector <input type="search" placeholder="Type a word"></label><button type="button" class="wd-x">Close</button></div>' +
      '<div class="wd-body"><div class="wd-list" role="listbox" aria-label="70 sectors" tabindex="-1"></div><div class="wd-main"><canvas tabindex="0" aria-label="3D world. Drag to look around, scroll to move closer."></canvas>' +
      '<div class="wd-modes" role="group" aria-label="How sectors connect"><button type="button" data-m="independent">On its own</button><button type="button" data-m="interdependent">With partners</button><button type="button" data-m="interoperable">Whole family</button><button type="button" class="wd-pic" aria-pressed="false">Look inside</button></div><img class="wd-photo" alt="" hidden>' +
      '<button type="button" class="wd-full">Full screen</button><div class="wd-text"><p class="wd-k"></p><h2 id="wd-h"></h2><p class="wd-say"></p><div class="wd-two"><p class="wd-4"></p><p class="wd-5"></p></div><p class="wd-links"></p><p class="wd-act"><button type="button" class="wd-hear">Listen</button> <a class="wd-go"></a></p></div></div></div>';
    document.body.appendChild(dlg);
    Object.keys(PLACES).forEach(function (p) { $(".wd-place").appendChild(new Option(p, p)); });
    var L = $(".wd-list");
    DATA.sectors.forEach(function (s, i) {
      if (i % 7 === 0) { var h = el("p", "wd-fam", DATA.families[i / 7]); h.style.setProperty("--h", HUES[i / 7]); L.appendChild(h); }
      var b = el("button", "wd-row", s.n + ". " + s.name); b.type = "button"; b.setAttribute("role", "option"); b.dataset.n = s.n; b.style.setProperty("--h", HUES[i / 7 | 0]); L.appendChild(b);
    });
    var wait; function skim(e) { var b = e.target.closest(".wd-row"); if (!b) return; clearTimeout(wait); wait = setTimeout(function () { show(+b.dataset.n); }, 70); }
    if (matchMedia("(hover: hover)").matches) L.addEventListener("mouseover", skim);
    L.addEventListener("focusin", skim); L.addEventListener("click", skim);
    L.addEventListener("keydown", function (e) { var d = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0; if (!d) return; e.preventDefault(); var r = [].filter.call(L.querySelectorAll(".wd-row"), function (b) { return !b.hidden; }), n = r[r.indexOf(document.activeElement) + d]; if (n) n.focus(); });
    $(".wd-find input").addEventListener("input", function () { var q = this.value.trim().toLowerCase(); L.querySelectorAll(".wd-row").forEach(function (b) { b.hidden = q && b.textContent.toLowerCase().indexOf(q) < 0; }); L.querySelectorAll(".wd-fam").forEach(function (f) { f.hidden = !!q; }); });
    $(".wd-place").addEventListener("change", function () { place = this.value; show(sector, true); });
    $(".wd-modes").addEventListener("click", function (e) { if (e.target.classList.contains("wd-pic")) { var ph = $(".wd-photo"); ph.hidden = !ph.hidden; e.target.setAttribute("aria-pressed", !ph.hidden); return; } if (e.target.dataset.m) { mode = e.target.dataset.m; show(sector, true); } });
    $(".wd-x").addEventListener("click", function () { dlg.close(); });
    dlg.addEventListener("close", function () { if (engine) engine.stop(); if (window.speechSynthesis) speechSynthesis.cancel(); });
    $(".wd-full").addEventListener("click", function () { var d = document; if (d.fullscreenElement) d.exitFullscreen(); else if (dlg.requestFullscreen) dlg.requestFullscreen().catch(function () { }); });
    if (!window.speechSynthesis) $(".wd-hear").hidden = true;
    $(".wd-hear").addEventListener("click", function () { var on = speechSynthesis.speaking; speechSynthesis.cancel(); if (!on) { var u = new SpeechSynthesisUtterance($(".wd-say").textContent); u.lang = "en-IN"; speechSynthesis.speak(u); } });
    engine = Engine($("canvas")); if (!engine) { $("canvas").hidden = true; $(".wd-full").hidden = true; $(".wd-modes").hidden = true; }
  }
  function show(n, force) {
    if (n === sector && !force) return; if (n !== sector && window.speechSynthesis) speechSynthesis.cancel(); sector = n; var s = DATA.sectors[n - 1], P = PLACES[place], f = (n - 1) / 7 | 0;
    dlg.style.setProperty("--h", HUES[f]);
    $(".wd-k").textContent = place + " for " + DATA.families[f].toLowerCase() + ". " + P[0];
    $("#wd-h").textContent = s.name; $(".wd-say").textContent = s.say;
    $(".wd-4").textContent = "Industry 4.0: " + s.i4; $(".wd-5").textContent = "Industry 5.0: " + s.i5;
    var l = LINKS[n - 1].map(function (k) { return DATA.sectors[k - 1].name; });
    $(".wd-links").textContent = mode === "independent" ? "This world stands on its own." : mode === "interdependent" ? "Works with: " + l.join(" and ") + "." : "All seven " + DATA.families[f].toLowerCase() + " worlds, joined by walkways.";
    var a = $(".wd-go"); a.href = /(^|\.)houseforlearning\.|127\.0\.0\.1|localhost/.test(location.hostname) || /--houseforlearning\./.test(location.hostname) ? P[1] : "https://houseforlearning.com/" + P[1]; a.textContent = "Go to " + place;
    dlg.querySelectorAll(".wd-row").forEach(function (b) { var on = +b.dataset.n === n; b.setAttribute("aria-selected", on); });
    var im = $(".wd-photo"); im.hidden = true; $(".wd-pic").setAttribute("aria-pressed", false); $(".wd-pic").hidden = !PHOTOS[place]; if (PHOTOS[place]) { im.src = BASE + "img/" + PHOTOS[place] + ".jpg"; im.alt = "Artist's impression: " + place; }
    dlg.querySelectorAll(".wd-modes [data-m]").forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.m === mode); });
    if (engine) engine.load();
  }
  function open(p, n) {
    if (!DATA) return; if (PLACES[p]) place = p; if (!dlg) make(); $(".wd-place").value = place;
    if (!dlg.open) dlg.showModal(); show(n || sector || 1, true); if (engine) engine.start();
    var r = dlg.querySelector('.wd-row[data-n="' + sector + '"]'); if (r) { r.focus({ preventScroll: true }); $(".wd-list").scrollTop = r.offsetTop - 60; }
  }

  /* ---- the lotus: every sector opens in seven layers, L1 outside to L7 at the heart ----
     GROWS: which sectors open out of which cell (sector numbers). Owner, 13 Dec 2026: new sectors grow from the first 30. */
  var GROWS = { 1: [2, 5, 7], 8: [10], 9: [69], 11: [4], 14: [12, 66], 15: [16, 17, 18, 19, 20, 21], 23: [24, 28], 27: [22, 25, 26], 31: [29, 32, 33, 34], 36: [40], 37: [42], 39: [41], 44: [45], 46: [48], 50: [51, 52, 56], 52: [53, 54, 55], 58: [35], 61: [60], 62: [59], 65: [64], 70: [30, 68] };
  var ROOT = {}; Object.keys(GROWS).forEach(function (k) { GROWS[k].forEach(function (n) { ROOT[n] = +k; }); });
  var LEVELS = [
    ["Learner", function (s) { return "Start one skill. A skill takes 30 to 90 minutes, then practice that is signed off. " + s.say; }],
    ["Practitioner", function (s) { return "Practise on real tasks, with a checker beside you. " + s.i4; }],
    ["Earner", function () { return "Take on paid work when your practice is signed off. Work and income are not promised; you build the skill and the record that help you ask for both."; }],
    ["Trainer", function () { return "Teach what you do. Show a newer learner the task, watch them try, and give clear feedback."; }],
    ["Author", function () { return "Write down what you know. Publish your own guide, lesson or course for this sector."; }],
    ["Mentor", function (s) { return "Facilitate and supervise. Help others decide well. " + s.i5; }],
    ["Team leader", function () { return "You have reached the heart. Lead your own team, set the standard, and sign off the work."; }]
  ];
  var dg = null, dug = 1, root = 1, DEEP = [128, 109, 91, 74, 58, 43];
  function mix(h, t) { var c = rgb(h); return "rgb(" + c.map(function (v) { return Math.round((v * t + 1 - t) * 255); }).join(",") + ")"; }
  function lotus() {
    dg = el("dialog", "dg"); dg.setAttribute("aria-labelledby", "dg-h");
    var petals = '<circle r="198" class="dg-pond"/><g class="dg-heart"><circle r="36"/><text y="6">L7</text></g>';
    for (var k = 6; k > 0; k--) { petals += '<g class="dg-layer" data-l="' + k + '">'; for (var i = 0; i < 12; i++) petals += '<path d="M0 8C-24 -14 -20 -46 0 -66C20 -46 24 -14 0 8Z" data-a="' + (i * 30 + k % 2 * 15) + '"/>'; petals += "</g>"; }
    dg.innerHTML = '<div class="dg-top"><p class="dg-path"></p><button type="button" class="dg-x">Close</button></div><div class="dg-body"><ol class="dg-shaft" aria-label="Seven levels"></ol>' +
      '<div class="dg-flower"><svg viewBox="-200 -200 400 400" role="img" aria-label="A lotus that opens one layer at a time">' + petals + '</svg></div>' +
      '<div class="dg-say"><h2 id="dg-h"></h2><p class="dg-lv"></p><p class="dg-tx" aria-live="polite"></p><p class="dg-act"><button type="button" class="dg-dig"></button><button type="button" class="dg-up">Back up</button><button type="button" class="dg-3d">Enter its 3D world</button></p>' +
      '<div class="dg-grow"></div></div></div>';
    document.body.appendChild(dg); var q = function (x) { return dg.querySelector(x); };
    LEVELS.forEach(function (l, i) { var li = el("li"), b = el("button"); b.type = "button"; b.dataset.l = i + 1; b.appendChild(el("b", "", "L" + (i + 1))); b.appendChild(el("span", "", l[0])); li.appendChild(b); q(".dg-shaft").appendChild(li); });
    dg.addEventListener("click", function (e) {
      var t = e.target.closest("button, .dg-flower svg"); if (!t) return;
      if (t.classList.contains("dg-x")) dg.close(); else if (t.classList.contains("dg-3d")) open(place, root);
      else if (t.classList.contains("dg-up")) level(dug - 1); else if (t.dataset.l) level(+t.dataset.l); else if (t.dataset.g) dig(+t.dataset.g);
      else if (t.classList.contains("dg-dig") && dug === 7) level(1); else level(Math.min(7, dug + 1));
    });
  }
  function level(n) {
    dug = Math.max(1, Math.min(7, n)); var s = DATA.sectors[root - 1], c = HUES[(root - 1) / 7 | 0], q = function (x) { return dg.querySelector(x); };
    dg.querySelectorAll(".dg-layer").forEach(function (g) {
      var k = +g.dataset.l, o = k < dug; g.classList.toggle("open", o);
      g.querySelectorAll("path").forEach(function (p) { p.style.transform = "rotate(" + p.dataset.a + "deg) translateY(" + (o ? -DEEP[k - 1] : 0) + "px)"; p.style.fill = mix(c, .22 + k * .12); });
    });
    q(".dg-heart").classList.toggle("won", dug === 7);
    dg.querySelectorAll(".dg-shaft button").forEach(function (b) { var l = +b.dataset.l; b.classList.toggle("done", l < dug); if (l === dug) b.setAttribute("aria-current", "step"); else b.removeAttribute("aria-current"); });
    q(".dg-lv").textContent = "L" + dug + " " + LEVELS[dug - 1][0] + (dug === 7 ? ". The bottom of the sector is the top of the career." : ". Layer " + dug + " of 7.");
    q(".dg-tx").textContent = LEVELS[dug - 1][1](s); q(".dg-dig").textContent = dug === 7 ? "Start again at L1" : "Dig deeper to L" + (dug + 1); q(".dg-up").hidden = dug === 1;
  }
  function dig(n) { /* open sector n as a lotus */
    if (!DATA) return; if (!dg) lotus(); root = n; var s = DATA.sectors[n - 1], path = dg.querySelector(".dg-path"), grow = dg.querySelector(".dg-grow");
    dg.style.setProperty("--h", HUES[(n - 1) / 7 | 0]); dg.querySelector("#dg-h").textContent = s.name;
    path.textContent = ""; var up = [], k = n; while (ROOT[k]) { k = ROOT[k]; up.unshift(k); }
    up.forEach(function (u) { var b = el("button", "", DATA.sectors[u - 1].name); b.type = "button"; b.dataset.g = u; path.appendChild(b); path.appendChild(document.createTextNode(" › ")); }); path.appendChild(el("b", "", s.name));
    grow.textContent = "";
    [["Grows from this cell", GROWS[n] || []], ["Works with", LINKS[n - 1].filter(function (x) { return (GROWS[n] || []).indexOf(x) < 0 && ROOT[n] !== x; })]].forEach(function (g) {
      if (!g[1].length) return; grow.appendChild(el("h3", "", g[0])); var d = el("div", "dg-buds");
      g[1].forEach(function (x) { var b = el("button", "", DATA.sectors[x - 1].name); b.type = "button"; b.dataset.g = x; b.style.setProperty("--h", HUES[(x - 1) / 7 | 0]); d.appendChild(b); }); grow.appendChild(d);
    });
    if (!dg.open) dg.showModal(); level(1); dg.querySelector(".dg-say").scrollTop = 0; dg.querySelector(".dg-dig").focus({ preventScroll: true });
  }
  function bud(cell, n) { /* small count on a cell that other sectors grow from */
    var g = GROWS[n], p = cell.querySelector("polygon"); if (!g || !p) return; var NS = "http://www.w3.org/2000/svg", xs = [], ys = [];
    p.getAttribute("points").trim().split(/\s+/).forEach(function (q) { q = q.split(","); xs.push(+q[0]); ys.push(+q[1]); });
    var w = Math.max.apply(0, xs) - Math.min.apply(0, xs), x = (Math.max.apply(0, xs) + Math.min.apply(0, xs)) / 2, y = Math.max.apply(0, ys) - w * .1, c = document.createElementNS(NS, "circle"), t = document.createElementNS(NS, "text");
    c.setAttribute("cx", x); c.setAttribute("cy", y); c.setAttribute("r", w * .12); c.setAttribute("fill", "#ffb81c"); t.setAttribute("x", x); t.setAttribute("y", y + w * .045); t.setAttribute("text-anchor", "middle"); t.setAttribute("fill", "#0a2540"); t.setAttribute("font-size", w * .12); t.setAttribute("font-weight", "700"); t.textContent = "+" + g.length;
    cell.appendChild(c); cell.appendChild(t); cell.setAttribute("aria-label", cell.getAttribute("aria-label") + ". " + g.length + " more grow from it");
  }

  /* ---- 70-sector honeycomb: ten combs of seven ---- */
  function comb(host) {
    var NS = "http://www.w3.org/2000/svg", wrap = el("div", "hx70");
    DATA.families.forEach(function (fam, f) {
      var fig = el("figure"), svg = document.createElementNS(NS, "svg"); svg.setAttribute("viewBox", "-172 -164 344 328"); svg.setAttribute("role", "group"); svg.setAttribute("aria-label", fam);
      for (var i = 0; i < 7; i++) (function (i) {
        var s = DATA.sectors[f * 7 + i], a = (i - 1) * Math.PI / 3 + Math.PI / 6, x = i ? Math.cos(a) * 106 : 0, y = i ? Math.sin(a) * 106 : 0, g = document.createElementNS(NS, "g"), h = document.createElementNS(NS, "polygon"), pts = [];
        for (var k = 0; k < 6; k++) pts.push((x + Math.cos(k * Math.PI / 3) * 58).toFixed(1) + "," + (y + Math.sin(k * Math.PI / 3) * 58).toFixed(1));
        h.setAttribute("points", pts.join(" ")); h.setAttribute("fill", i ? "#fff" : HUES[f]); h.setAttribute("stroke", HUES[f]); g.appendChild(h);
        var words = s.name.split(" "), lines = [""]; words.forEach(function (w) { var l = lines.length - 1; if (lines[l] && (lines[l] + " " + w).length > 14) lines.push(w); else lines[l] += (lines[l] ? " " : "") + w; });
        lines.forEach(function (t, q) { var e = document.createElementNS(NS, "text"); e.setAttribute("x", x.toFixed(1)); e.setAttribute("y", (y + 4 + (q - (lines.length - 1) / 2) * 13).toFixed(1)); e.setAttribute("fill", i ? "#0a2540" : "#fff"); e.textContent = t; if (t.length > 16) e.setAttribute("textLength", "96"); g.appendChild(e); });
        g.setAttribute("tabindex", "0"); g.setAttribute("role", "button"); g.setAttribute("aria-label", "Open " + s.name);
        bud(g, s.n); g.addEventListener("click", function () { dig(s.n); }); g.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); dig(s.n); } });
        svg.appendChild(g);
      })(i);
      fig.appendChild(svg); fig.appendChild(el("figcaption", "", fam)); wrap.appendChild(fig);
    });
    host.appendChild(wrap);
  }

  function chips(host) { /* one box per place, each with its down arrow */
    Object.keys(PLACES).forEach(function (p) { var b = el("button", "box"), m = el("img"); m.src = BASE + "img/" + PHOTOS[p] + ".jpg"; m.alt = ""; m.loading = "lazy"; m.width = 1200; m.height = 675; b.appendChild(m); b.appendChild(el("b", "", p)); b.type = "button"; b.dataset.spot = p; b.setAttribute("aria-haspopup", "dialog"); var i = el("span", "", "▾"); i.setAttribute("aria-hidden", "true"); b.appendChild(i); host.appendChild(b); });
  }
  function boot() {
    document.querySelectorAll("[data-places]").forEach(chips);
    document.addEventListener("click", function (e) { var t = e.target.closest && e.target.closest("[data-spot]"); if (t) open(t.getAttribute("data-spot")); });
    document.addEventListener("click", function (e) { var t = e.target.closest && e.target.closest("[data-world]"); if (t && DATA) { e.preventDefault(); var n = +t.getAttribute("data-world"); if (t.closest("svg")) dig(n); else open(place, n); } });
    document.addEventListener("keydown", function (e) { if (e.key !== "Enter" && e.key !== " ") return; var t = e.target.closest && e.target.closest("g[data-spot]"); if (t) { e.preventDefault(); open(t.getAttribute("data-spot")); } });
    fetch(BASE + "sectors70.json").then(function (r) { return r.json(); }).then(function (d) { DATA = d; document.querySelectorAll("[data-honeycomb]").forEach(comb); document.querySelectorAll("svg [data-world]").forEach(function (c) { bud(c, +c.getAttribute("data-world")); }); window.HFLWorlds = { open: open, dig: dig }; });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
