/* ═══════════════════════════════════════════════════════════
   Ensemble — script for privacy, terms and ambassadors
   The homepage loads home.js instead.
   ═══════════════════════════════════════════════════════════ */

(function () {
  "use strict";

  /* ── Scroll-reveal animations ───────────────────────────── */
  var reveals = document.querySelectorAll(".reveal");

  if (reveals.length && "IntersectionObserver" in window) {
    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -40px 0px" }
    );

    reveals.forEach(function (el) {
      observer.observe(el);
    });
  } else {
    // Fallback: just show everything
    reveals.forEach(function (el) {
      el.classList.add("visible");
    });
  }

  /* ── Footer wordmark: fill the footer edge to edge ──────── */
  // Same as home.js, so the footer matches the homepage.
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
})();
