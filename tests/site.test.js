/**
 * Ensemble Website Test Suite
 *
 * Tests: HTML structure, internal links, security basics,
 * accessibility, cross-page consistency, and content integrity.
 *
 * Run: node tests/site.test.js
 */

const fs = require("fs");
const path = require("path");
const { load } = require("cheerio");

const DOCS = path.join(__dirname, "..", "docs");
// The site is a single page. PAGES holds the real, fully-built pages that the
// structure/nav/footer/security checks apply to.
//
// REDIRECT_STUBS are the old multi-page URLs, kept only so existing external
// links do not 404. They are bare meta-refresh documents with no CSS, JS, nav,
// or footer, so the PAGES checks deliberately do not apply to them.
//
// ambassadors.html is excluded from both — it is unlinked from site navigation
// and reachable by direct URL only, so nav-consistency checks do not apply to
// it. Its Notion form links are covered separately below.
//
// LEGAL_PAGES are the privacy policy and terms, linked from every footer. They
// are full pages, so they sit in PAGES and get the same checks as index.html.
// They are linked by clean URLs (/privacy), which GitHub Pages serves from
// privacy.html.
const LEGAL_PAGES = ["privacy.html", "terms.html"];
const LEGAL_URLS = LEGAL_PAGES.map((p) => "/" + p.replace(/\.html$/, ""));
const PAGES = ["index.html", ...LEGAL_PAGES];
const REDIRECT_STUBS = ["about.html", "research.html", "events.html"];
// The homepage has its own stylesheet and script; the other pages share
// style.css and script.js. Both carry the same header, footer and palette.
const ASSETS = (page) =>
  page === "index.html" ? { css: "home.css", js: "home.js" } : { css: "style.css", js: "script.js" };
const STYLESHEETS = ["home.css", "style.css"];
const SCRIPTS = ["home.js", "script.js"];
const DESIGN_PAGES = [...PAGES, "ambassadors.html"];

let passed = 0;
let failed = 0;
const failures = [];

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`  \x1b[32mPASS\x1b[0m ${name}`);
  } catch (e) {
    failed++;
    failures.push({ name, error: e.message });
    console.log(`  \x1b[31mFAIL\x1b[0m ${name}`);
    console.log(`       ${e.message}`);
  }
}

function assert(condition, msg) {
  if (!condition) throw new Error(msg);
}

function loadPage(filename) {
  const html = fs.readFileSync(path.join(DOCS, filename), "utf-8");
  return load(html);
}

// ─── File existence ──────────────────────────────────────────

console.log("\n--- File existence ---");

for (const page of PAGES) {
  test(`${page} exists`, () => {
    assert(fs.existsSync(path.join(DOCS, page)), `${page} not found`);
  });
}

for (const file of [...STYLESHEETS, ...SCRIPTS]) {
  test(`${file} exists`, () => {
    assert(fs.existsSync(path.join(DOCS, file)), `${file} not found`);
  });
}

test("CNAME exists", () => {
  assert(fs.existsSync(path.join(DOCS, "CNAME")), "CNAME not found");
});

test("CNAME contains correct domain", () => {
  const cname = fs.readFileSync(path.join(DOCS, "CNAME"), "utf-8").trim();
  assert(cname === "ensemblelondon.org", `Expected ensemblelondon.org, got "${cname}"`);
});

// ─── HTML structure & validity ───────────────────────────────

console.log("\n--- HTML structure ---");

for (const page of PAGES) {
  const $ = loadPage(page);

  test(`${page}: has DOCTYPE`, () => {
    const html = fs.readFileSync(path.join(DOCS, page), "utf-8");
    assert(html.trimStart().startsWith("<!DOCTYPE html>"), "Missing DOCTYPE");
  });

  test(`${page}: has lang attribute`, () => {
    assert($("html").attr("lang") === "en", 'Missing lang="en" on <html>');
  });

  test(`${page}: has charset meta`, () => {
    assert($('meta[charset="UTF-8"]').length > 0, "Missing charset meta");
  });

  test(`${page}: has viewport meta`, () => {
    assert($('meta[name="viewport"]').length > 0, "Missing viewport meta");
  });

  test(`${page}: has title`, () => {
    const title = $("title").text();
    assert(title && title.length > 0, "Missing or empty title");
    assert(title.includes("Ensemble"), `Title should include "Ensemble", got "${title}"`);
  });

  test(`${page}: has meta description`, () => {
    const desc = $('meta[name="description"]').attr("content");
    assert(desc && desc.length > 20, "Missing or too short meta description");
  });

  test(`${page}: has favicon and touch icon`, () => {
    for (const [sel, file] of [['link[rel="icon"]', "favicon.ico"], ['link[rel="apple-touch-icon"]', "apple-touch-icon.png"]]) {
      assert($(sel).attr("href") === "/" + file, `Missing ${sel} pointing at /${file}`);
      assert(fs.existsSync(path.join(DOCS, file)), `${file} not found`);
    }
  });

  const { css, js } = ASSETS(page);

  test(`${page}: links ${css}`, () => {
    assert($(`link[href="${css}"]`).length === 1, `Missing ${css} link`);
    assert($('link[rel="stylesheet"]:not([href^="https://"])').length === 1, "Expected exactly one local stylesheet");
  });

  test(`${page}: loads ${js}`, () => {
    assert($(`script[src="${js}"]`).length === 1, `Missing ${js}`);
  });

  test(`${page}: ${js} is at end of body`, () => {
    const html = fs.readFileSync(path.join(DOCS, page), "utf-8");
    const scriptPos = html.lastIndexOf(`src="${js}"`);
    const bodyClosePos = html.lastIndexOf("</body>");
    assert(scriptPos < bodyClosePos, `${js} should be before </body>`);
  });
}

// Only docs/ is published. A path that climbs out of it (the experiments'
// ../../docs/ image paths) works when opened locally and 404s live.
for (const page of DESIGN_PAGES) {
  test(`${page}: no asset paths leave docs/`, () => {
    const $ = loadPage(page);
    const bad = [];
    $("[src], link[href], a[href]").each((_, el) => {
      const ref = $(el).attr("src") || $(el).attr("href");
      if (ref.startsWith("../") || ref.includes("/docs/")) bad.push(ref);
    });
    assert(bad.length === 0, `Paths outside docs/: ${bad.join(", ")}`);
  });

  test(`${page}: local images and assets exist with matching case`, () => {
    const $ = loadPage(page);
    const files = fs.readdirSync(DOCS);
    const missing = [];
    $("img[src], link[href], script[src]").each((_, el) => {
      const ref = ($(el).attr("src") || $(el).attr("href")).replace(/^\//, "");
      if (/^(https?:)?\/\//.test(ref) || ref === "") return;
      if (!files.includes(ref)) missing.push(ref);
    });
    assert(missing.length === 0, `Missing or mis-cased files: ${missing.join(", ")}`);
  });
}

// ─── Navigation consistency ──────────────────────────────────

console.log("\n--- Navigation consistency ---");

for (const page of DESIGN_PAGES) {
  const $ = loadPage(page);

  test(`${page}: has the pill header`, () => {
    assert($("header.nav-wrap nav.nav").length === 1, "Missing header.nav-wrap > nav.nav");
  });

  test(`${page}: has logo linking to /`, () => {
    const brand = $(".nav .brand");
    assert(brand.length === 1, "Missing .brand in the header");
    assert(brand.attr("href") === "/", "Logo should link to /");
  });

  test(`${page}: has one Connect CTA in nav`, () => {
    const cta = $(".nav .nav-cta");
    assert(cta.length === 1, `Expected 1 .nav-cta, found ${cta.length}`);
    assert(cta.text().includes("Connect"), "Nav CTA should read Connect");
    assert(cta.attr("href") === "https://www.linkedin.com/company/ensemble-london/", "Connect should go to LinkedIn");
  });

  // Section links only make sense on the homepage; elsewhere the nav is the
  // logo plus Connect, so it needs no hamburger on mobile.
  test(`${page}: nav section links ${page === "index.html" ? "are in-page anchors" : "are absent"}`, () => {
    const links = $(".nav__links a");
    if (page === "index.html") {
      assert(links.length > 0, "Homepage nav has no section links");
      links.each((_, el) => assert($(el).attr("href").startsWith("#"), `Not an anchor: ${$(el).attr("href")}`));
    } else {
      assert(links.length === 0, `Expected no section links, found ${links.length}`);
    }
  });
}

// ─── Internal link validation ────────────────────────────────

console.log("\n--- Internal links ---");

for (const page of PAGES) {
  const $ = loadPage(page);

  test(`${page}: all internal links resolve to existing files`, () => {
    const broken = [];
    $("a[href]").each((_, el) => {
      const href = $(el).attr("href");
      if (!href || href.startsWith("http") || href.startsWith("mailto:") || href === "/" || href === "#") return;
      let file = href.split("#")[0].replace(/^\//, "");
      // Clean URLs like /privacy resolve to privacy.html on GitHub Pages.
      if (file && !path.extname(file)) file += ".html";
      if (file && !fs.existsSync(path.join(DOCS, file))) {
        broken.push(href);
      }
    });
    assert(broken.length === 0, `Broken internal links: ${broken.join(", ")}`);
  });

  test(`${page}: no empty href="#" on important buttons`, () => {
    const placeholders = [];
    $('a.btn[href="#"]').each((_, el) => {
      const text = $(el).text().trim();
      // Allow "Register interest" as known placeholder
      if (!text.includes("Register interest")) {
        placeholders.push(text);
      }
    });
    assert(placeholders.length === 0, `Buttons still pointing to #: ${placeholders.join(", ")}`);
  });
}

// ─── Footer consistency ──────────────────────────────────────

console.log("\n--- Footer ---");

for (const page of PAGES) {
  const $ = loadPage(page);

  test(`${page}: has footer`, () => {
    assert($("footer.footer .footer__big").length === 1, "Missing footer.footer with the wordmark");
  });

  // The design is adapted from CC BY-NC 4.0 templates, which require credit.
  test(`${page}: footer credits the VibeFather design system`, () => {
    assert($('.footer a[href^="https://vibefather.ai/"]').length === 1, "Missing VibeFather credit");
  });

  test(`${page}: footer has copyright`, () => {
    const footerText = $(".footer__copy").text();
    assert(footerText.includes("2026"), "Copyright should include 2026");
    assert(footerText.includes("Ensemble"), "Copyright should include Ensemble");
  });

  // The hello@ mailbox is not published for now. Contact routes go to
  // LinkedIn instead, so no mailto: should appear anywhere on the site.
  test(`${page}: exposes no email address`, () => {
    const html = fs.readFileSync(path.join(DOCS, page), "utf-8");
    assert(!html.includes("mailto:"), "Found a mailto: link");
    assert(!/[\w.+-]+@[\w-]+\.[\w.]+/.test($("body").text()), "Found an email address in page text");
  });

  test(`${page}: footer has LinkedIn link`, () => {
    const linkedin = $('a[href="https://www.linkedin.com/company/ensemble-london/"]');
    assert(linkedin.length > 0, "Missing LinkedIn link");
    assert(linkedin.attr("target") === "_blank", "LinkedIn should open in new tab");
  });

  // Instagram is hidden for now. The markup is commented out rather than
  // deleted, so this guards against it being uncommented by accident.
  test(`${page}: Instagram icon stays hidden`, () => {
    const ig = $('a[href*="instagram.com"]');
    assert(ig.length === 0, `Instagram link is live again (${ig.length} found)`);
  });

  test(`${page}: no placeholder footer links (href="#")`, () => {
    const placeholders = [];
    $(".footer a").each((_, el) => {
      if ($(el).attr("href") === "#") placeholders.push($(el).text().trim());
    });
    assert(placeholders.length === 0, `Placeholder social links: ${placeholders.join(", ")}`);
  });
}

// ─── Security checks ────────────────────────────────────────

console.log("\n--- Security ---");

for (const page of PAGES) {
  const $ = loadPage(page);

  test(`${page}: external links have target="_blank"`, () => {
    const missing = [];
    $('a[href^="http"]').each((_, el) => {
      const href = $(el).attr("href");
      if (!$(el).attr("target")) {
        missing.push(href);
      }
    });
    assert(missing.length === 0, `External links missing target="_blank": ${missing.join(", ")}`);
  });

  test(`${page}: no inline event handlers (XSS surface)`, () => {
    const html = fs.readFileSync(path.join(DOCS, page), "utf-8");
    const handlers = ["onclick", "onerror", "onload", "onmouseover", "onfocus", "onblur"];
    const found = handlers.filter((h) => html.toLowerCase().includes(h + "="));
    assert(found.length === 0, `Inline handlers found: ${found.join(", ")}`);
  });

  test(`${page}: no inline scripts`, () => {
    const scripts = [];
    $("script").each((_, el) => {
      if (!$(el).attr("src")) {
        const content = $(el).html().trim();
        if (content.length > 0) scripts.push(content.substring(0, 50));
      }
    });
    assert(scripts.length === 0, `Inline scripts found: ${scripts.length}`);
  });

  test(`${page}: no forms with action pointing to unknown URLs`, () => {
    $("form").each((_, el) => {
      const action = $(el).attr("action");
      assert(!action || action.startsWith("/") || action.startsWith("mailto:"), `Suspicious form action: ${action}`);
    });
  });

  test(`${page}: no mixed content (http:// resources)`, () => {
    const html = fs.readFileSync(path.join(DOCS, page), "utf-8");
    const httpResources = html.match(/(?:src|href|action)=["']http:\/\//g);
    assert(!httpResources, `Mixed content found: ${httpResources}`);
  });

  test(`${page}: Google Fonts loaded over HTTPS`, () => {
    const googleLinks = $('link[href*="fonts.googleapis.com"]');
    googleLinks.each((_, el) => {
      const href = $(el).attr("href");
      assert(href.startsWith("https://"), `Google Font not over HTTPS: ${href}`);
    });
  });
}

// ─── script.js security ─────────────────────────────────────

console.log("\n--- Script security ---");

for (const file of SCRIPTS) {
  const js = fs.readFileSync(path.join(DOCS, file), "utf-8");

  test(`${file}: no use of innerHTML`, () => {
    assert(!js.includes("innerHTML"), "innerHTML found — use textContent or DOM methods instead");
  });

  test(`${file}: no use of document.write`, () => {
    assert(!js.includes("document.write"), "document.write found — avoid this");
  });

  test(`${file}: no use of eval`, () => {
    assert(!js.match(/\beval\s*\(/), "eval() found — avoid this");
  });

  test(`${file}: no use of Function constructor`, () => {
    assert(!js.match(/new\s+Function\s*\(/), "new Function() found — avoid this");
  });

  test(`${file}: uses "use strict"`, () => {
    assert(js.includes('"use strict"'), 'Missing "use strict"');
  });
}

// ─── CSS checks ──────────────────────────────────────────────

console.log("\n--- CSS ---");

test("style.css: defines CSS custom properties", () => {
  const css = fs.readFileSync(path.join(DOCS, "style.css"), "utf-8");
  assert(css.includes(":root"), "Missing :root with custom properties");
  assert(css.includes("--bg"), "Missing --bg custom property");
  assert(css.includes("--text"), "Missing --text custom property");
  assert(css.includes("--green"), "Missing --green custom property");
  assert(!/var\(--ink/.test(css), "Leftover --ink reference; the accent token is --green");
});

test("style.css: font tokens are Anybody / Inter / JetBrains Mono", () => {
  const css = fs.readFileSync(path.join(DOCS, "style.css"), "utf-8");
  assert(/--font-display:\s*"Anybody"/.test(css), "--font-display should lead with Anybody");
  assert(/--font-text:\s*"Inter"/.test(css), "--font-text should lead with Inter");
  assert(/--font-mono:\s*"JetBrains Mono"/.test(css), "--font-mono should lead with JetBrains Mono");
  assert(!/IBM Plex|Lora/.test(css), "Old IBM Plex Mono / Lora fonts are still referenced");
});

// home.css and style.css each carry the header, footer and palette. This
// catches one being changed without the other.
// On phones the sticky header sat over photos and text as you scrolled.
for (const file of STYLESHEETS) {
  test(`${file}: header does not float over content on phones`, () => {
    const css = fs.readFileSync(path.join(DOCS, file), "utf-8");
    assert(
      /@media \(max-width: 760px\) \{ \.nav-wrap \{ position: relative; top: 0; \} \}/.test(css),
      "Missing the phone rule that stops .nav-wrap being sticky"
    );
  });
}

test("home.css and style.css share the palette, header and footer", () => {
  const home = fs.readFileSync(path.join(DOCS, "home.css"), "utf-8");
  const site = fs.readFileSync(path.join(DOCS, "style.css"), "utf-8");
  for (const hex of ["#F3EFE6", "#FAF7F0", "#141414", "#2a6a4e"]) {
    assert(home.includes(hex) && site.includes(hex), `Colour ${hex} missing from one stylesheet`);
  }
  const rule = (css, sel) => {
    const m = css.match(new RegExp("\\n" + sel.replace(/[.]/g, "\\.") + " \\{([^}]*)\\}"));
    return m ? m[1].replace(/var\(--[\w-]+\)/g, "VAR").replace(/\s+/g, " ").trim() : null;
  };
  for (const sel of [".nav-wrap", ".nav", ".brand__logo", ".pill", ".footer__big", ".footer__row", ".footer__links"]) {
    const a = rule(home, sel), b = rule(site, sel);
    assert(a && b, `${sel} missing from ${a ? "style.css" : "home.css"}`);
    assert(a === b, `${sel} differs between home.css and style.css`);
  }
});

test("style.css: has responsive breakpoints", () => {
  const css = fs.readFileSync(path.join(DOCS, "style.css"), "utf-8");
  assert(css.includes("@media"), "No @media queries found");
  assert(css.includes("1024px") || css.includes("768px"), "Missing common breakpoints");
});

for (const file of STYLESHEETS) {
  test(`${file}: no !important overuse`, () => {
    const css = fs.readFileSync(path.join(DOCS, file), "utf-8");
    const count = (css.match(/!important/g) || []).length;
    assert(count <= 5, `Too many !important (${count}) — indicates specificity issues`);
  });
}

// ─── Fonts ───────────────────────────────────────────────────

console.log("\n--- Fonts ---");

// Every page must request all three families, or the display/text/mono
// tokens silently fall back to system faces.
for (const page of DESIGN_PAGES) {
  test(`${page}: requests Anybody, Inter and JetBrains Mono`, () => {
    const $ = loadPage(page);
    const hrefs = $('link[href*="fonts.googleapis.com/css2"]')
      .map((_, el) => $(el).attr("href"))
      .get()
      .join(" ");
    for (const family of ["Anybody", "Inter", "JetBrains+Mono"]) {
      assert(hrefs.includes(family), `Missing ${family}`);
    }
  });
}

// ─── Accessibility ───────────────────────────────────────────

console.log("\n--- Accessibility ---");

for (const page of PAGES) {
  const $ = loadPage(page);

  test(`${page}: has exactly one <h1>`, () => {
    const h1Count = $("h1").length;
    assert(h1Count === 1, `Expected 1 <h1>, found ${h1Count}`);
  });

  test(`${page}: images have alt text`, () => {
    const missing = [];
    $("img").each((_, el) => {
      if (!$(el).attr("alt") && $(el).attr("alt") !== "") missing.push($(el).attr("src"));
    });
    assert(missing.length === 0, `Images missing alt: ${missing.join(", ")}`);
  });

  test(`${page}: SVG icons in nav have no conflicting aria`, () => {
    $("svg.nav-chevron").each((_, el) => {
      // Decorative SVGs should not expose meaningless text to screen readers
      assert(!$(el).attr("role") || $(el).attr("role") === "presentation", "Decorative SVG has wrong role");
    });
  });
}

// ─── Content integrity ───────────────────────────────────────

console.log("\n--- Content integrity ---");

test("index.html: has hero section", () => {
  const $ = loadPage("index.html");
  assert($(".hero").length > 0, "Missing hero section");
  assert($(".hero h1").text().length > 10, "Hero title too short");
});

test("index.html: is indexable (the design-test noindex did not come along)", () => {
  const $ = loadPage("index.html");
  assert($('meta[name="robots"]').length === 0, "Homepage has a robots meta tag");
});

test("index.html: is the only content page in the site", () => {
  const realPages = fs
    .readdirSync(DOCS)
    .filter((f) => f.endsWith(".html"))
    .filter((f) => f !== "ambassadors.html")
    .filter((f) => !REDIRECT_STUBS.includes(f))
    .filter((f) => !LEGAL_PAGES.includes(f));
  assert(
    realPages.length === 1 && realPages[0] === "index.html",
    `Expected index.html plus legal pages only, found: ${realPages.join(", ")}`
  );
});

test("index.html: has no internal page links left", () => {
  const $ = loadPage("index.html");
  const internal = [];
  $("a[href]").each((_, el) => {
    const href = $(el).attr("href");
    if (href && !href.startsWith("http") && href !== "/" && !href.startsWith("#") && !LEGAL_URLS.includes(href)) {
      internal.push(href);
    }
  });
  assert(internal.length === 0, `Single-page site still links to pages: ${internal.join(", ")}`);
});

test("index.html: describes the events programme", () => {
  const $ = loadPage("index.html");
  const titles = $(".format__name").map((_, el) => $(el).text().trim()).get();
  assert(titles.length === 3, `Expected 3 programme items, found ${titles.length}`);
  for (const expected of ["Public Talks", "Seminars", "Roundtables"]) {
    assert(titles.includes(expected), `Missing programme item: ${expected}`);
  }
});

test("index.html: Our work links to the Substack write-up", () => {
  const $ = loadPage("index.html");
  const link = $('#our-work a[href^="https://ensemblelondon.substack.com/p/"]');
  assert(link.length === 1, `Expected 1 Substack post link, found ${link.length}`);
  // The shared URL carried ?r= referral and utm_ params. Keep the canonical URL clean.
  assert(!link.attr("href").includes("?"), "Substack URL still has tracking params");
});

// The 9 October 2026 panel has passed. Its section and Luma's script are gone.
test("index.html: past event and Luma script are removed", () => {
  const $ = loadPage("index.html");
  assert($("#next-event").length === 0, "The past event section is back");
  assert($('script[src*="lu.ma"], a[data-luma-action]').length === 0, "Luma register button or script is back");
});

test("index.html: sections are numbered", () => {
  const $ = loadPage("index.html");
  const nums = $(".section__num").map((_, el) => $(el).text().trim()).get();
  assert(nums.join(",") === "01,02,03,04", `Expected 01,02,03,04 — got ${nums.join(",")}`);
});

// Stealth: the domains may be named, the research agenda may not. This guards
// against the detailed focus-area copy being pasted back in.
test("index.html: research stays vague while in stealth", () => {
  const $ = loadPage("index.html");
  const text = $("body").text();
  const tooSpecific = [
    "interpretability",
    "value specification",
    "institutional design",
    "robustness",
    "moral status",
  ].filter((t) => new RegExp(t, "i").test(text));
  assert(tooSpecific.length === 0, `Research detail is back on the page: ${tooSpecific.join(", ")}`);
});

test("index.html: has the manifesto quote", () => {
  const $ = loadPage("index.html");
  assert($(".cta__quote").text().length > 40, "Missing or short quote");
  assert($(".cta__attr").text().includes("Ensemble"), "Quote missing attribution");
});

test("index.html: stays minimal", () => {
  const $ = loadPage("index.html");
  const sections = $("section").length;
  // 7 = hero, latest post, four numbered sections, quote.
  assert(sections <= 7, `Home page has grown to ${sections} sections; keep it lean`);
});

test("index.html: newsletter signup points at the beehiiv publication", () => {
  const $ = loadPage("index.html");
  const link = $('a[href^="https://ensemblelondon.beehiiv.com/"]');
  assert(link.length === 1, `Expected 1 newsletter link, found ${link.length}`);
  assert(link.attr("target") === "_blank", "Newsletter link should open in a new tab");
  // The pasted URL carried a _gl= Google Analytics linker blob, which is
  // session-specific and would rot. Keep the canonical URL clean.
  assert(!/[?&]_gl=/.test(link.attr("href")), "Newsletter URL still has GA linker params");
});

test("index.html: has OG meta tags", () => {
  const $ = loadPage("index.html");
  assert($('meta[property="og:title"]').length > 0, "Missing og:title");
  assert($('meta[property="og:description"]').length > 0, "Missing og:description");
  // Without og:image, link previews grab the first big image: a co-founder photo.
  const img = $('meta[property="og:image"]').attr("content");
  assert(img === "https://ensemblelondon.org/og-image.png", `og:image should be the logo share image, got "${img}"`);
  assert(fs.existsSync(path.join(DOCS, "og-image.png")), "og-image.png not found");
});

test("ambassadors.html: ambassador apply links to Notion form", () => {
  const $ = loadPage("ambassadors.html");
  const applyLinks = $('a[href*="notion.site"]');
  assert(applyLinks.length >= 2, `Expected 2 Notion form links, found ${applyLinks.length}`);
});

test("ambassadors.html: is hidden from search and unlinked from nav", () => {
  const $ = loadPage("ambassadors.html");
  assert($('meta[name="robots"]').attr("content") === "noindex", "Missing noindex meta");
  for (const page of PAGES) {
    const $page = loadPage(page);
    assert(
      $page('a[href*="ambassadors.html"]').length === 0,
      `${page} still links to ambassadors.html`
    );
  }
});

for (const page of DESIGN_PAGES) {
  test(`${page}: footer links to privacy policy and terms`, () => {
    const $ = loadPage(page);
    for (const legal of LEGAL_URLS) {
      assert($(`.footer__links a[href="${legal}"]`).length === 1, `Footer missing link to ${legal}`);
    }
  });
}

// ─── Redirect stubs ──────────────────────────────────────────

console.log("\n--- Redirect stubs ---");

for (const stub of REDIRECT_STUBS) {
  test(`${stub}: exists so old links do not 404`, () => {
    assert(fs.existsSync(path.join(DOCS, stub)), `${stub} not found`);
  });

  test(`${stub}: redirects to the home page`, () => {
    const $ = loadPage(stub);
    const refresh = $('meta[http-equiv="refresh"]').attr("content");
    assert(refresh, "Missing meta refresh");
    assert(/^0;\s*url=\/$/.test(refresh), `Expected "0; url=/", got "${refresh}"`);
  });

  test(`${stub}: is noindex with a canonical pointing home`, () => {
    const $ = loadPage(stub);
    assert($('meta[name="robots"]').attr("content") === "noindex", "Missing noindex");
    assert(
      $('link[rel="canonical"]').attr("href") === "https://ensemblelondon.org/",
      "Canonical should point at the site root"
    );
  });

  test(`${stub}: has a no-JS fallback link home`, () => {
    const $ = loadPage(stub);
    assert($('a[href="/"]').length > 0, "Missing manual link to /");
  });

  test(`${stub}: carries no scripts`, () => {
    const $ = loadPage(stub);
    assert($("script").length === 0, "Redirect stub should contain no scripts");
  });
}

// ─── Cross-page link consistency ─────────────────────────────

console.log("\n--- Cross-page links ---");

test("All pages reference each other correctly in nav", () => {
  const navLinks = new Set();
  for (const page of PAGES) {
    const $ = loadPage(page);
    $(".nav a").each((_, el) => {
      const href = $(el).attr("href");
      if (href && !href.startsWith("#") && !href.startsWith("mailto:") && !href.startsWith("http")) {
        navLinks.add(href.split("#")[0]);
      }
    });
  }
  const missing = [];
  for (const link of navLinks) {
    if (link && !fs.existsSync(path.join(DOCS, link))) {
      missing.push(link);
    }
  }
  assert(missing.length === 0, `Nav links to non-existent pages: ${missing.join(", ")}`);
});

test("All anchor targets exist on their pages", () => {
  const broken = [];
  for (const page of PAGES) {
    const $ = loadPage(page);
    $("a[href]").each((_, el) => {
      const href = $(el).attr("href");
      if (!href || !href.includes("#") || href === "#" || href.startsWith("http") || href.startsWith("mailto:")) return;
      const [file, anchor] = href.split("#");
      if (!anchor) return;
      const targetFile = file || page;
      if (!fs.existsSync(path.join(DOCS, targetFile))) return; // caught by other test
      const $target = loadPage(targetFile);
      if ($target(`#${anchor}`).length === 0) {
        broken.push(`${page} -> ${href}`);
      }
    });
  }
  assert(broken.length === 0, `Broken anchor links: ${broken.join(", ")}`);
});

// ─── Summary ─────────────────────────────────────────────────

console.log("\n" + "=".repeat(50));
console.log(`\x1b[32m${passed} passed\x1b[0m, \x1b[31m${failed} failed\x1b[0m`);

if (failures.length > 0) {
  console.log("\nFailures:");
  failures.forEach((f) => console.log(`  - ${f.name}: ${f.error}`));
}

console.log();
process.exit(failed > 0 ? 1 : 0);
