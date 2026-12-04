/* Ensemble — homepage script (index.html only)
   Live network built from the Ensemble logo's own node layout, pointer
   glow, tile spotlights, staggered reveals, footer wordmark fit.
   Other pages load script.js. */
(function () {
  "use strict";
  document.documentElement.classList.add("js");
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var finePointer = window.matchMedia("(hover: hover)").matches;
  var SVGNS = "http://www.w3.org/2000/svg";

  /* ── Reveals, staggered 70ms within a batch ─────────────── */
  var reveals = document.querySelectorAll(".reveal");
  if (reduce || !("IntersectionObserver" in window)) {
    reveals.forEach(function (el) { el.classList.add("is-in"); });
  } else {
    var io = new IntersectionObserver(function (entries) {
      var i = 0;
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        var el = e.target, delay = i++ * 70;
        el.style.transitionDelay = delay + "ms";
        el.classList.add("is-in");
        // Drop the stagger once revealed so hover lifts respond instantly.
        setTimeout(function () { el.style.transitionDelay = ""; }, delay + 700);
        io.unobserve(el);
      });
    }, { threshold: 0.15 });
    reveals.forEach(function (el) { io.observe(el); });
  }

  /* ── Footer wordmark: fill the footer edge to edge ──────── */
  var big = document.querySelector(".footer__big");
  if (big) {
    var fitBig = function () {
      var host = big.parentElement, cs = getComputedStyle(host);
      big.style.fontSize = "100px";
      var avail = host.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      big.style.fontSize = Math.floor((avail / big.scrollWidth) * 100 * 0.99) + "px";
    };
    fitBig();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitBig);
    window.addEventListener("resize", fitBig);
  }

  /* ── Page glow + tile spotlight follow the pointer ──────── */
  if (finePointer && !reduce) {
    var root = document.documentElement;
    window.addEventListener("pointermove", function (e) {
      root.style.setProperty("--gx", e.clientX + "px");
      root.style.setProperty("--gy", e.clientY + "px");
    }, { passive: true });
    document.querySelectorAll(".tile").forEach(function (t) {
      t.addEventListener("pointermove", function (e) {
        var r = t.getBoundingClientRect();
        t.style.setProperty("--mx", (e.clientX - r.left) + "px");
        t.style.setProperty("--my", (e.clientY - r.top) + "px");
      });
    });
  }

  /* ── The network ────────────────────────────────────────── */
  // Node positions and sizes traced from docs/ensemble-logo.png (2000px canvas).
  var nodes = [
    { x: 768,  y: 497,  r: 46 },               // 0
    { x: 1310, y: 497,  r: 38 },               // 1
    { x: 536,  y: 729,  r: 31 },               // 2
    { x: 922,  y: 767,  r: 69 },               // 3  hub
    { x: 1231, y: 883,  r: 31 },               // 4
    { x: 1542, y: 807,  r: 31, hollow: true, label: "Policymakers", lx: 30, ly: -80, anchor: "end" },   // 5
    { x: 459,  y: 1115, r: 40, hollow: true, label: "Researchers",  lx: 0,   ly: 100, anchor: "start" }, // 6
    { x: 845,  y: 1115, r: 38 },               // 7
    { x: 1155, y: 1193, r: 54 },               // 8
    { x: 1464, y: 1231, r: 46, label: "Engineers", lx: 0, ly: 100, anchor: "middle" },                   // 9
    { x: 999,  y: 1347, r: 29, hollow: true, label: "The public", lx: -60, ly: 20, anchor: "end" },     // 10
    { x: 1039, y: 1502, r: 34 }                // 11
  ];
  var edges = [[0, 3], [2, 3], [3, 4], [1, 4], [4, 5], [3, 7], [6, 7], [7, 8], [4, 8], [8, 9], [8, 10], [10, 11]];

  var svg = document.querySelector(".net");
  if (!svg) return;
  var gE = svg.querySelector(".net__edges"), gN = svg.querySelector(".net__nodes"), gL = svg.querySelector(".net__labels");

  var lines = edges.map(function () { var l = document.createElementNS(SVGNS, "line"); gE.appendChild(l); return l; });
  nodes.forEach(function (n, i) {
    n.c = document.createElementNS(SVGNS, "circle");
    n.c.setAttribute("r", n.r);
    if (n.hollow) n.c.setAttribute("class", "hollow");
    gN.appendChild(n.c);
    if (n.label) {
      n.t = document.createElementNS(SVGNS, "text");
      n.t.textContent = n.label;
      n.t.setAttribute("text-anchor", n.anchor);
      gL.appendChild(n.t);
    }
    n.px = n.x; n.py = n.y;
    n.phase = i * 1.7; n.amp = 10 + (i % 4) * 5;
  });

  var pointer = null;
  svg.addEventListener("pointermove", function (e) {
    var pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    var p = pt.matrixTransform(svg.getScreenCTM().inverse());
    pointer = { x: p.x, y: p.y };
  });
  svg.addEventListener("pointerleave", function () { pointer = null; });

  // Without a pointer, a "visitor" wanders the graph so the effect still reads.
  var visit = 0, visitAt = 0;

  function draw(now) {
    var t = now / 1000;
    var hot = {};

    if (pointer) {
      nodes.forEach(function (n, i) {
        var dx = n.px - pointer.x, dy = n.py - pointer.y;
        if (Math.sqrt(dx * dx + dy * dy) < 190) hot[i] = true;
      });
    } else if (!reduce) {
      if (now - visitAt > 1800) { visit = (visit + 5) % nodes.length; visitAt = now; }
      hot[visit] = true;
    }
    // Light up the neighbours of anything hot.
    var hotEdge = edges.map(function (e) { return hot[e[0]] || hot[e[1]]; });
    edges.forEach(function (e, k) { if (hotEdge[k]) { hot[e[0]] = hot[e[0]] || "n"; hot[e[1]] = hot[e[1]] || "n"; } });

    nodes.forEach(function (n, i) {
      if (!reduce) {
        n.px = n.x + Math.sin(t * 0.6 + n.phase) * n.amp;
        n.py = n.y + Math.cos(t * 0.5 + n.phase * 1.3) * n.amp;
      }
      // Pointer gently pulls nearby nodes.
      if (pointer && !reduce) {
        var dx = pointer.x - n.px, dy = pointer.y - n.py, d = Math.sqrt(dx * dx + dy * dy);
        if (d < 260) { var k = (1 - d / 260) * 0.18; n.px += dx * k; n.py += dy * k; }
      }
      n.c.setAttribute("cx", n.px.toFixed(1));
      n.c.setAttribute("cy", n.py.toFixed(1));
      n.c.classList.toggle("is-hot", !!hot[i]);
      if (n.t) {
        n.t.setAttribute("x", (n.px + n.lx).toFixed(1));
        n.t.setAttribute("y", (n.py + n.ly).toFixed(1));
        n.t.classList.toggle("is-hot", !!hot[i]);
      }
    });
    edges.forEach(function (e, k) {
      var a = nodes[e[0]], b = nodes[e[1]], l = lines[k];
      l.setAttribute("x1", a.px.toFixed(1)); l.setAttribute("y1", a.py.toFixed(1));
      l.setAttribute("x2", b.px.toFixed(1)); l.setAttribute("y2", b.py.toFixed(1));
      l.classList.toggle("is-hot", hotEdge[k]);
    });
    if (!reduce) requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
})();
