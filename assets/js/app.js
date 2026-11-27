/* ============================================================
   SciCompC++ — application shell
   Hash router · on-demand unit loader · progress · search
   Zero dependencies. Classic scripts only (file:// friendly).
   ============================================================ */
(function () {
  "use strict";

  const UNITS_DIR = "assets/js/units/";
  const view = document.getElementById("view");
  const searchInput = document.getElementById("searchInput");
  const searchResults = document.getElementById("searchResults");
  const menuBtn = document.getElementById("menuBtn");

  /* ---------------- progress (SQLite-backed via SCU.db) ----------------
     In-memory cache (mirrored to localStorage "scu.progress.v1") keeps
     reads synchronous; every mutation is written through to SQLite. */
  const PKEY = "scu.progress.v1";
  let progCache = null;
  function readProgress() {
    if (progCache) return progCache;
    try { progCache = JSON.parse(localStorage.getItem(PKEY)) || {}; }
    catch (e) { progCache = {}; }
    return progCache;
  }
  function writeProgress(p) {
    try { localStorage.setItem(PKEY, JSON.stringify(p)); } catch (e) { /* private mode */ }
  }
  if (SCU.db) {
    const syncProg = () => {
      const fromDb = SCU.db.allDone();
      if (!fromDb) return;
      progCache = fromDb;
      writeProgress(progCache);
      updateProgressChip();
    };
    SCU.db.onReady(syncProg);
    SCU.db.afterImport(syncProg);
  }
  SCU.progress = {
    isDone(id) { return !!readProgress()[id]; },
    setDone(id, done) {
      const p = readProgress();
      if (done) p[id] = true; else delete p[id];
      writeProgress(p);
      if (SCU.db) SCU.db.setDone(id, done);
      updateProgressChip();
    },
    count() { return Object.keys(readProgress()).length; },
    total() { return SCU.REGISTRY.units.length; }
  };

  /* ---------------- study timer (auto time tracking) ----------------
     Entering a unit starts a session; leaving it (or the heartbeat,
     or page unload) commits the active seconds into SQLite `sessions`.
     Tab-hidden time (visibilitychange) does NOT count as study time. */
  const tmr = { unit: null, started: 0, accMs: 0, visible: true, beat: null };
  function timerCommit() {
    if (!tmr.unit) return;
    const now = Date.now();
    const activeMs = tmr.accMs + (tmr.visible ? now - tmr.started : 0);
    if (activeMs >= 1000 && SCU.db) {
      SCU.db.commitTime(tmr.unit, now - activeMs, now, activeMs / 1000);
    }
    tmr.accMs = 0;
    tmr.started = now;
  }
  SCU.timer = {
    enter(id) {
      SCU.timer.leave();
      tmr.unit = id;
      tmr.started = Date.now();
      tmr.accMs = 0;
      tmr.beat = setInterval(timerCommit, 20000);   // long sessions persist while studying
    },
    leave() {
      if (!tmr.unit) return;
      timerCommit();
      if (tmr.beat) { clearInterval(tmr.beat); tmr.beat = null; }
      tmr.unit = null;
    },
    flush() { timerCommit(); },                     // pagehide / beforeunload
    activeUnit() { return tmr.unit; }
  };
  document.addEventListener("visibilitychange", function () {
    const vis = document.visibilityState === "visible";
    if (vis === tmr.visible) return;
    const now = Date.now();
    if (!vis) { tmr.accMs += now - tmr.started; tmr.visible = false; }
    else { tmr.started = now; tmr.visible = true; }
  });

  /* duration formatting: 45s · 12m · 1h 23m */
  function fmtDur(sec) {
    sec = Math.round(sec);
    if (sec < 60) return sec + "s";
    const m = Math.floor(sec / 60);
    if (m < 60) return m + "m";
    const h = Math.floor(m / 60);
    return h + "h " + (m % 60) + "m";
  }
  function updateProgressChip() {
    const c = SCU.progress.count(), t = SCU.progress.total();
    document.getElementById("progressLabel").textContent = c + "/" + t;
    const ring = document.getElementById("progressRingTop");
    const C = 2 * Math.PI * 15;
    ring.style.strokeDasharray = (C * c / t) + " " + C;
    ring.style.transition = "stroke-dasharray .6s ease";
  }

  /* ---------------- cleanup registry (animations etc.) ---------------- */
  let cleanups = [];
  SCU.onCleanup = fn => cleanups.push(fn);
  function runCleanups() {
    cleanups.forEach(fn => { try { fn(); } catch (e) { /* noop */ } });
    cleanups = [];
  }

  /* ---------------- DOM helpers ---------------- */
  function el(tag, attrs, ...children) {
    const node = document.createElement(tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) {
      if (k === "class") node.className = v;
      else if (k === "html") node.innerHTML = v;
      else if (k.startsWith("on") && typeof v === "function") node.addEventListener(k.slice(2), v);
      else if (v !== null && v !== undefined) node.setAttribute(k, v);
    }
    for (const c of children.flat(Infinity)) {
      if (c === null || c === undefined || c === false) continue;
      node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    }
    return node;
  }

  function escapeHtml(s) {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  /* Terminal-style code block with filename label + copy button */
  function svgEl(tag, attrs, ...children) {
    const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    for (const c of children.flat(Infinity)) {
      if (c === null || c === undefined || c === false) continue;
      node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    }
    return node;
  }

  function codeBlock(filename, code, lang) {
    const pre = el("pre", { class: "code-pre" });
    pre.appendChild(el("code", { class: "lang-" + (lang || "cpp") }));
    pre.firstChild.innerHTML = SCU.highlight ? SCU.highlight(code, lang || "cpp") : escapeHtml(code);
    const btn = el("button", { class: "copy-btn", type: "button", "aria-label": "Copy code", onclick: () => {
      navigator.clipboard ? navigator.clipboard.writeText(code).then(
        () => { btn.textContent = "✓ Copied"; setTimeout(() => btn.textContent = "Copy", 1200); },
        () => fallbackCopy(code, btn)
      ) : fallbackCopy(code, btn);
    }}, "Copy");
    function fallbackCopy(text, b) {
      const ta = el("textarea", { style: "position:fixed;opacity:0" });
      ta.value = text; document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); b.textContent = "✓ Copied"; } catch (e) { b.textContent = "Select & copy"; }
      document.body.removeChild(ta);
      setTimeout(() => b.textContent = "Copy", 1200);
    }
    return el("figure", { class: "code-panel" },
      el("figcaption", { class: "code-head" },
        el("span", { class: "code-file" }, filename),
        el("span", { class: "code-dots", "aria-hidden": "true" }, "● ● ●"),
        btn), pre);
  }

  /* Math / formula panel (HTML + Unicode, no external renderer) */
  function mathPanel(html, caption) {
    const kids = [el("div", { class: "math-body", html })];
    if (caption) kids.push(el("div", { class: "math-caption" }, caption));
    return el("div", { class: "math-panel", role: "figure" }, kids);
  }

  function callout(kind, title, html) {
    return el("aside", { class: "callout callout-" + kind },
      el("div", { class: "callout-title" }, title),
      el("div", { class: "callout-body", html }));
  }

  function refCard(items) {
    const list = items.map(([name, desc, url]) =>
      el("a", { class: "ref-item", href: url, target: "_blank", rel: "noopener" },
        el("div", { class: "ref-name" }, name),
        el("div", { class: "ref-desc" }, desc),
        el("span", { class: "ref-link-arrow", "aria-hidden": "true" }, "↗")));
    return el("div", { class: "ref-cards" }, list);
  }

  /* Slider with live value badge */
  function slider(label, min, max, step, value, oninput, fmt) {
    const badge = el("span", { class: "slider-val" }, fmt ? fmt(value) : String(value));
    const input = el("input", { type: "range", min: String(min), max: String(max), step: String(step), value: String(value), "aria-label": label });
    input.addEventListener("input", () => {
      badge.textContent = fmt ? fmt(parseFloat(input.value)) : input.value;
      oninput(parseFloat(input.value));
    });
    return el("label", { class: "slider-row" },
      el("span", { class: "slider-label" }, label), input, badge);
  }

  SCU.helpers = { el, escapeHtml, codeBlock, mathPanel, callout, refCard, slider };

  /* ---------------- script loader ---------------- */
  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      // cache-bust so edits during development are always picked up
      s.src = src + "?v=" + Date.now(); s.async = false;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error("Failed to load " + src));
      document.head.appendChild(s);
    });
  }

  /* ---------------- unit loading ---------------- */
  const loadedUnits = new Set();
  async function ensureUnit(id) {
    const meta = SCU.unitById(id);
    if (!meta) return null;
    if (!loadedUnits.has(id)) {
      await loadScript(UNITS_DIR + meta.file + ".js");
      loadedUnits.add(id);
    }
    return SCU.UNITS[id] || null;
  }

  /* ---------------- router ---------------- */
  function parseHash() {
    const h = location.hash.replace(/^#\/?/, "");
    if (!h || h === "home") return { page: "home" };
    if (h === "beyond") return { page: "beyond" };
    const m = h.match(/^unit\/([\w-]+)$/);
    if (m) return { page: "unit", id: m[1] };
    return { page: "home" };
  }

  let currentRoute = null;
  async function route() {
    const r = parseHash();
    if (currentRoute && r.page === currentRoute.page && r.id === currentRoute.id) return;
    currentRoute = r;
    SCU.timer.leave();          // commit the session of the unit we just left
    runCleanups();
    closeSearch();
    document.querySelectorAll(".main-nav a").forEach(a => a.classList.remove("active"));
    view.innerHTML = "";
    view.scrollTop = 0; window.scrollTo(0, 0);
    try {
      if (r.page === "unit") await renderUnit(r.id);
      else if (r.page === "beyond") renderBeyond();
      else renderHome();
    } catch (err) {
      view.appendChild(el("div", { class: "error-card" },
        el("h2", null, "Something went sideways"),
        el("p", null, String(err && err.message || err)),
        el("a", { class: "btn btn-primary", href: "#/home" }, "Back to curriculum")));
    }
  }

  /* ---------------- HOME ---------------- */
  function progressRing(pct, size) {
    const r = 44, C = 2 * Math.PI * r;
    return el("div", { class: "ring", style: "width:" + size + "px;height:" + size + "px" },
      svgEl("svg", { viewBox: "0 0 100 100", width: size, height: size, "aria-hidden": "true" },
        svgEl("circle", { cx: 50, cy: 50, r: r, fill: "none", stroke: "rgba(148,163,184,.18)", "stroke-width": 7 }),
        svgEl("circle", { class: "ring-fg", cx: 50, cy: 50, r: r, fill: "none", stroke: "url(#rg)", "stroke-width": 7, "stroke-linecap": "round",
          "stroke-dasharray": "0 " + C, transform: "rotate(-90 50 50)",
          style: "--target-dash:" + (C * pct) + " " + C }),
        svgEl("defs", null, svgEl("linearGradient", { id: "rg", x1: 0, y1: 0, x2: 1, y2: 1 },
          svgEl("stop", { offset: 0, "stop-color": "#22D3EE" }), svgEl("stop", { offset: 1, "stop-color": "#8B5CF6" })))),
      el("div", { class: "ring-label" }, Math.round(pct * 100) + "%",
        el("small", null, "complete")));
  }

  function stageCard(stage) {
    const units = SCU.unitsOfStage(stage.id);
    const doneCount = units.filter(u => SCU.progress.isDone(u.id)).length;
    const unitRows = units.map(u => el("a", { class: "unit-chip" + (SCU.progress.isDone(u.id) ? " done" : "") + (SCU.notes.has(u.id) ? " has-note" : ""), href: "#/unit/" + u.id },
      el("span", { class: "chip-num" }, SCU.progress.isDone(u.id) ? "✓" : u.num),
      el("span", { class: "chip-title" }, u.title),
      SCU.notes.has(u.id) ? el("span", { class: "chip-note", title: "有学习笔记" }, "✎") : null,
      el("span", { class: "chip-tags" }, u.tags.map(t => el("span", { class: "tag tag-" + t.toLowerCase() }, t)))));
    return el("article", { class: "stage-card glass", "data-stage": stage.id },
      el("div", { class: "stage-head" },
        el("span", { class: "stage-icon", "aria-hidden": "true" }, stage.icon),
        el("div", null,
          el("h3", { class: "stage-name" }, el("span", { class: "stage-n" }, "Stage " + stage.n + " · "), stage.name),
          el("p", { class: "stage-tagline" }, stage.tagline)),
        el("span", { class: "stage-progress" }, doneCount + "/" + units.length)),
      el("div", { class: "stage-units" }, unitRows));
  }

  /* ---------------- home: study-time stats + history ---------------- */
  function buildStudyStats() {
    const card = el("section", { class: "study-stats glass", id: "study-stats" });
    function render() {
      if (!SCU.db || !SCU.db.isReady()) return;
      const total = SCU.db.totalSeconds();
      const days = SCU.db.dayTotals(14);
      const week = days.slice(-7).reduce((a, d) => a + d.seconds, 0);
      // streak: consecutive study days ending today (or yesterday)
      let streak = 0;
      for (let i = days.length - 1; i >= 0; --i) {
        if (days[i].seconds > 0) ++streak;
        else if (i === days.length - 1 && days[i].seconds === 0) continue;  // today not started yet
        else break;
      }
      const byUnit = SCU.db.timeByUnit();
      const maxUnit = Math.max(1, ...Object.values(byUnit));
      const top = Object.entries(byUnit).sort((a, b) => b[1] - a[1]).slice(0, 5);
      const title = u => { const m = SCU.unitById(u); return m ? "P" + m.num + " · " + m.title : u; };

      card.innerHTML = "";
      card.appendChild(el("div", { class: "ss-metrics" },
        el("div", { class: "ss-metric" }, el("b", null, fmtDur(total)), el("span", null, "总学习时长")),
        el("div", { class: "ss-metric" }, el("b", null, fmtDur(week)), el("span", null, "最近 7 天")),
        el("div", { class: "ss-metric" }, el("b", null, String(streak)), el("span", null, "连续学习天数")),
        el("div", { class: "ss-metric" }, el("b", null, String((SCU.db.sessionsRecent(500) || []).length)),
          el("span", null, "学习会话"))));

      if (total <= 0) {
        card.appendChild(el("p", { class: "ss-empty" },
          "还没有学习记录 — 打开任意单元即自动计时，切走或关闭页面时自动入库。"));
        return;
      }
      card.appendChild(el("div", { class: "ss-cols" },
        el("div", { class: "ss-col" },
          el("h4", null, "时间都花在哪"),
          top.map(([uid, s]) => el("div", { class: "ss-bar-row" },
            el("span", { class: "ss-bar-label", title: title(uid) }, title(uid)),
            el("span", { class: "ss-bar-track" },
              el("span", { class: "ss-bar-fill", style: "width:" + Math.max(4, Math.round(100 * s / maxUnit)) + "%" })),
            el("span", { class: "ss-bar-val" }, fmtDur(s))))),
        el("div", { class: "ss-col" },
          el("h4", null, "学习历史回溯"),
          el("div", { class: "ss-sess" },
            (SCU.db.sessionsRecent(8) || []).map(s => {
              const d = new Date(s.started);
              const p = n => (n < 10 ? "0" + n : "" + n);
              return el("div", { class: "ss-row" },
                el("span", { class: "ss-when" },
                  (d.getMonth() + 1) + "-" + p(d.getDate()) + " " + p(d.getHours()) + ":" + p(d.getMinutes())),
                el("span", { class: "ss-unit", title: title(s.unit) }, title(s.unit)),
                el("span", { class: "ss-dur" }, fmtDur(s.seconds)));
            })))));
    }
    if (SCU.db && SCU.db.isReady()) render();
    else if (SCU.db) SCU.db.ready.then(render).catch(() => {});
    return card;
  }

  function renderHome() {
    const done = SCU.progress.count(), total = SCU.progress.total();
    const hours = SCU.REGISTRY.units.reduce((a, u) => a + u.minutes, 0);

    const hero = el("section", { class: "hero" },
      el("div", { class: "hero-inner" },
        el("div", { class: "hero-copy" },
          el("p", { class: "eyebrow" }, "Self-paced · Problem-based · 27 buildable projects"),
          el("h1", { class: "hero-title" },
            "Scientific Computing in ", el("span", { class: "grad-text" }, "C++")),
          el("p", { class: "hero-sub" },
            "Master numerical methods the way quantitative researchers and ML engineers actually use them — ",
            el("b", null, "by building working systems"), ". Every project ships with a real engineering problem: pricing options, denoising market signals, training neural nets, and squeezing performance out of hardware."),
          el("div", { class: "hero-cta" },
            el("a", { class: "btn btn-primary btn-lg", href: "#/unit/01-float-error" }, "Start Project 01 →"),
            el("a", { class: "btn btn-ghost btn-lg", href: "#stages", onclick: e => { e.preventDefault(); document.getElementById("stages")?.scrollIntoView({ behavior: "smooth" }); } }, "Browse the 11 stages")),
          el("div", { class: "hero-stats" },
            el("div", { class: "stat" }, el("b", null, "27"), el("span", null, "projects")),
            el("div", { class: "stat" }, el("b", null, "11"), el("span", null, "stages")),
            el("div", { class: "stat" }, el("b", null, Math.round(hours / 60) + "h"), el("span", null, "focused work")),
            el("div", { class: "stat" }, el("b", null, "0"), el("span", null, "dependencies"))),
          el("div", { class: "hero-domains" },
            el("span", { class: "tag tag-finance" }, "Quant Finance"),
            el("span", { class: "tag tag-ai" }, "Machine Learning"),
            el("span", { class: "tag tag-hpc" }, "High Performance")),
          ),
        progressRing(done / total, 168)));

    const stagesGrid = el("div", { class: "stages-grid", id: "stages" },
      SCU.REGISTRY.stages.map(stageCard));

    const banner = el("section", { class: "home-banner glass" },
      el("h2", null, "How this course works"),
      el("div", { class: "banner-grid" },
        ["Problem", "Theory", "Build", "Visualize", "Test yourself"].map((s, i) =>
          el("div", { class: "banner-step" },
            el("span", { class: "step-num" }, "0" + (i + 1)),
            el("b", null, s),
            el("p", null, [
              "Each unit opens with a concrete engineering problem, not notation.",
              "The minimal mathematics, anchored to MIT / Stanford / CMU courses.",
              "A complete CMake C++20 reference implementation you build and extend.",
              "An interactive in-browser visualization of the algorithm at work.",
              "Exercises with folded solutions to prove you own the material."
            ][i])))));

    view.appendChild(hero);
    view.appendChild(el("div", { class: "container" },
      el("h2", { class: "section-title" }, "The curriculum"), stagesGrid, banner,
      el("h2", { class: "section-title" }, "Your study time"), SCU.db ? buildStudyStats() : null,
      el("section", { class: "home-banner glass", id: "beyond-teaser" },
        el("h2", null, "Finished the 27 projects? The road doesn't end here."),
        el("p", { class: "hero-sub", style: "margin:8px 0 14px" },
          "Six more rungs — the canon, the world's source code, your own library, the machine itself, the research frontier, and giving back — take you from competent to world-class."),
        el("a", { class: "btn btn-primary", href: "#/beyond" }, "Beyond this course →"))));

    // animate the big ring after paint
    requestAnimationFrame(() => {
      view.querySelectorAll(".ring-fg").forEach(c => {
        c.style.transition = "stroke-dasharray 1.2s cubic-bezier(.22,1,.36,1)";
        c.style.strokeDasharray = getComputedStyle(c).getPropertyValue("--target-dash") || c.style.strokeDasharray;
      });
    });
  }

  /* ---------------- BEYOND: the road to mastery ---------------- */
  function beyondStep(s) {
    return el("section", { class: "beyond-step glass", "data-anchor": "bs-" + s.n },
      el("div", { class: "bs-head" },
        el("span", { class: "step-num" }, s.n),
        el("span", { class: "bs-icon" }, s.icon),
        el("h3", null, s.name)),
      el("p", { class: "bs-goal" }, s.goal),
      el("div", { class: "bs-cols" },
        el("div", { class: "bs-col" },
          el("h4", null, "Resources"),
          el("ul", { class: "bs-list" },
            s.res.map(r => el("li", null, el("a", { href: r[1], target: "_blank", rel: "noopener noreferrer" }, r[0]), " — " + r[2])))),
        el("div", { class: "bs-col" },
          el("h4", null, "Build"),
          el("p", null, s.build),
          el("h4", null, "You have arrived when…"),
          el("p", { class: "bs-ms" }, s.milestone))));
  }

  function renderBeyond() {
    const steps = [
      { n: "01", icon: "∑", name: "Master the canon",
        goal: "This course gave you working systems; the canon gives you depth. Read slowly, derive every algorithm yourself before reading the proof, and implement each one from scratch (you already have the testkit habits from Project 26).",
        res: [
          ["Trefethen & Bau — Numerical Linear Algebra", "https://www.siam.org/publications/books/", "the 40-lecture bible; do the exercises"],
          ["Higham — Accuracy and Stability of Numerical Algorithms", "https://www.siam.org/publications/books/", "why algorithms fail and how to fix them"],
          ["Golub & Van Loan — Matrix Computations", "https://www.cs.cornell.edu/cv/NewSummary/Summary.html", "the complete reference for dense LA"],
          ["Nocedal & Wright — Numerical Optimization", "https://www.springer.com/gp/book/9780387303031", "the line between math and code"],
          ["Hairer, Nørsett & Wanner — Solving ODEs I & II", "https://www.springer.com/gp/book/9783540566700", "stiffness, symplecticity, the deep theory"],
          ["MIT OCW 18.335J / 18.336", "https://ocw.mit.edu/course/18/18-335j-introduction-to-numerical-methods-spring-2019/", "free graduate lectures with problem sets"]
        ],
        build: "Re-implement QR, SVD, least squares and a stiff ODE solver from first principles — with convergence-order tests (Unit 26) proving each one.",
        milestone: "You can explain WHY each method fails before you explain how it works." },
      { n: "02", icon: "⊞", name: "Read the world's code",
        goal: "World-class engineering is learned mostly by reading world-class code. Trace real implementations, not tutorials — find the blocked kernels, the pivoting tricks, the SIMD pragmas, and ask why every line is there.",
        res: [
          ["LAPACK / BLAS (netlib)", "https://www.netlib.org/lapack/", "the code that runs the world's science"],
          ["Eigen", "https://eigen.tuxfamily.org/", "expression templates done right (C++)"],
          ["PETSc / Trilinos", "https://petsc.org/release/", "large-scale sparse PDE infrastructure"],
          ["SciPy source", "https://github.com/scipy/scipy", "production-wrapped algorithms with tests"],
          ["Julia SciML (DifferentialEquations.jl)", "https://sciml.ai/", "state of the art ODE/PDE solvers"],
          ["oneDNN / XLA", "https://github.com/oneapi-src/oneDNN", "how deep-learning kernels are really written"]
        ],
        build: "Pick one kernel (e.g. dgemm). Read five implementations (netlib, OpenBLAS, Eigen, oneDNN, your own). Write a 2-page memo on why each choice was made.",
        milestone: "You can explain LAPACK's blocked algorithms to a colleague — with the cache argument, from memory." },
      { n: "03", icon: "⚙", name: "Build your own library",
        goal: "The step that separates users from builders: write a coherent library others can install, with docs, tests, CI and benchmarks. Depth over breadth — one domain, done completely.",
        res: [
          ["Modern CMake for scientific libs", "https://cliutils.gitlab.io/modern-cmake/", "packaging your work properly"],
          ["GoogleTest / Catch2", "https://github.com/catchorg/Catch2", "test infrastructure that scales"],
          ["semver + CHANGELOG discipline", "https://semver.org/", "libraries are promises to users"],
          ["Benchmark (Google)", "https://github.com/google/benchmark", "measure like an engineer (Unit 27)"]
        ],
        build: "Ship one of: a blocked dense-LA library with a BLAS subset; an ODE/PDE solver suite with adaptive stepping; an autodiff engine; a Monte Carlo pricing library. Write a real README with the accuracy and performance story.",
        milestone: "Someone other than you builds a project on top of your library." },
      { n: "04", icon: "⚡", name: "Performance & hardware",
        goal: "The frontier of scientific computing is measured in memory bandwidth and FLOPs. Learn the machine: roofline analysis, cache blocking, SIMD/AVX, SIMT/CUDA, MPI at scale — and the benchmarking discipline from Units 26–27.",
        res: [
          ["HPC Wiki — roofline model", "https://hpc-wiki.info/hp/Roofline_Model", "the single most useful performance diagram"],
          ["What Every Programmer Should Know About Memory", "https://people.freebsd.org/~lstewart/articles/cpumemory.pdf", "Drepper's classic; still the foundation"],
          ["NVIDIA HPC SDK / CUDA docs", "https://developer.nvidia.com/hpc-sdk", "SIMT thinking, from vectorize to warp"],
          ["Argonne MPI tutorial", "https://www.mcs.anl.gov/research/projects/mpi/tutorial/", "distributed memory from first principles"],
          ["SC conference proceedings", "https://sc24.supercomputing.org/", "the state of the hardware frontier"]
        ],
        build: "Take your library from step 03 and drive it to >70% of the machine's theoretical roofline on one kernel; document the journey — naive → blocked → vectorized → parallel.",
        milestone: "You never again say \"C++ is fast\" — you say \"this kernel is at 78% of peak; the remaining gap is cache misses on B.\" " },
      { n: "05", icon: "∂", name: "The research frontier",
        goal: "Read papers the way you read code: reproduce or reject. The numerical-analysis literature (SIAM journals, arXiv cs.NA/math.NA) is unusually honest — convergence proofs, error tables and reference implementations.",
        res: [
          ["SIAM Journal on Scientific Computing (SISC)", "https://www.siam.org/publications/journals/", "the core methods journal"],
          ["arXiv cs.NA — Numerical Analysis", "https://arxiv.org/list/cs.NA/recent", "preprints days after submission"],
          ["IMA / Oberwolfach workshops", "https://www.mfo.de/", "where the field actually meets"],
          ["NeurIPS / ICML / SIGGRAPH / SC", "https://proceedings.mlr.press/", "ML and graphics push NA constantly"]
        ],
        build: "Reproduce one SIAM SISC paper end-to-end: every figure, every convergence table, in your own code — then write a blog post on what the paper glossed over.",
        milestone: "You can pick up an unfamiliar paper and estimate within minutes whether its method can actually work at your problem size." },
      { n: "06", icon: "◎", name: "Give back — and teach",
        goal: "The highest rung is a loop: contribute upstream, teach what you learned, defend what you built. Teaching forces the understanding that reading never will; upstream reviews teach standards no book has.",
        res: [
          ["SIAM membership & activity groups", "https://www.siam.org/membership/", "the professional community"],
          ["Good first issues (SciPy/Eigen/PETSc)", "https://github.com/scipy/scipy/contribute", "start contributing this week"],
          ["The Tough Guide to the HPC stack", "https://www.hpc-carpentry.org/", "teach HPC carpentry"],
          ["Numerical analysis blogs (Nick Higham's)", "https://nhigham.com/", "a model for scientific writing"]
        ],
        build: "Land one merged PR in a major scientific library; write a series of posts teaching one topic you mastered (e.g. Kahan summation) with runnable code.",
        milestone: "A merged PR in a top scientific-computing repository, and a student who learned from your teaching." }
    ];

    const hero = el("section", { class: "hero" },
      el("div", { class: "hero-inner" },
        el("div", { class: "hero-copy" },
          el("p", { class: "eyebrow" }, "After the 27 projects · the long game"),
          el("h1", { class: "hero-title" }, "Beyond this course — ",
            el("span", { class: "grad-text" }, "the road to mastery")),
          el("p", { class: "hero-sub" },
            "Finishing 27 buildable projects makes you ", el("b", null, "competent"),
            ". The road from competent to ", el("b", null, "world-class"),
            " has no shortcuts and no syllabus — but it has a shape: "),
          el("div", { class: "hero-cta" },
            el("a", { class: "btn btn-primary btn-lg", href: "#/home" }, "← Back to the curriculum")))));

    const ladder = el("div", { class: "beyond-ladder" },
      steps.map(s => beyondStep(s)));

    const credo = el("section", { class: "home-banner glass" },
      el("h2", null, "The credo"),
      el("div", { class: "banner-grid" },
        [
          ["Always build", "Knowledge you cannot implement is trivia. Every piece of theory should end as a tested, benchmarked, breaking-input-resisting artifact."],
          ["Always measure", "Taste without measurement is fashion. Numbers from a disciplined harness (median, warmup, ULP oracles) are the only opinions that count."],
          ["Always teach", "The level above understanding is the level where you can make someone else reach it. Write, review, mentor — the loop closes upward."],
          ["Respect failure modes", "The highest level is not knowing more methods — it is knowing exactly why each one fails, at which problem size, and how you would notice."]
        ].map((s, i) => el("div", { class: "banner-step" },
          el("span", { class: "step-num" }, "0" + (i + 1)),
          el("b", null, s[0]),
          el("p", null, s[1])))));

    view.appendChild(hero);
    view.appendChild(el("div", { class: "container" },
      el("p", { class: "beyond-lede" },
        "Six rungs, roughly in order — though in practice you climb several at once. Each has a \"you have arrived\" milestone, so the ladder is honest with you about progress."),
      ladder, credo));
  }

  /* ---------------- UNIT PAGE ---------------- */
  async function renderUnit(id) {
    const meta = SCU.unitById(id);
    if (!meta) {
      view.appendChild(el("div", { class: "error-card" },
        el("h2", null, "Unit not found"),
        el("p", null, "No curriculum unit matches “" + id + "”."),
        el("a", { class: "btn btn-primary", href: "#/home" }, "Back to curriculum")));
      return;
    }
    const stage = SCU.stageById(meta.stage);
    const mod = await ensureUnit(id);

    // shell: header + 3-col layout
    const article = el("article", { class: "unit-article" });
    const outline = el("nav", { class: "unit-outline", "aria-label": "On this page" });
    const side = el("aside", { class: "unit-side" });

    const idx = SCU.REGISTRY.units.findIndex(u => u.id === id);
    const prev = SCU.REGISTRY.units[idx - 1], next = SCU.REGISTRY.units[idx + 1];

    const timeChip = el("p", { class: "side-meta time-chip" }, "⏱ …");
    function fillTimeChip() {
      if (!SCU.db || !SCU.db.isReady()) return;
      const secs = SCU.db.timeByUnit()[id] || 0;
      const n = (SCU.db.sessionsRecent(500) || []).filter(s => s.unit === id).length;
      timeChip.textContent = secs > 0
        ? "⏱ 本单元累计 " + fmtDur(secs) + " · " + n + " 次学习"
        : "⏱ 计时已启动 — 离开本页后记录";
    }
    if (SCU.db && SCU.db.isReady()) fillTimeChip();
    else if (SCU.db) SCU.db.ready.then(fillTimeChip).catch(() => {});

    side.appendChild(el("div", { class: "side-card glass" },
      el("h4", null, "Track progress"),
      el("button", { class: "btn btn-primary btn-block", type: "button", onclick: function () {
        const nowDone = !SCU.progress.isDone(id);
        SCU.progress.setDone(id, nowDone);
        this.textContent = nowDone ? "✓ Completed — undo" : "Mark unit complete";
        this.classList.toggle("is-done", nowDone);
      } }, SCU.progress.isDone(id) ? "✓ Completed — undo" : "Mark unit complete"),
      el("p", { class: "side-meta" }, "≈ " + meta.minutes + " min · Level " + meta.level + " of 3"),
      timeChip,
      el("div", { class: "side-tags" }, meta.tags.map(t => el("span", { class: "tag tag-" + t.toLowerCase() }, t)))));

    if (meta.viz) side.appendChild(el("div", { class: "side-card glass" },
      el("h4", null, "Interactive demo"),
      el("p", { class: "side-meta" }, meta.viz)));

    const pager = el("div", { class: "unit-pager" },
      prev ? el("a", { class: "pager-card", href: "#/unit/" + prev.id }, el("small", null, "← Previous"), el("b", null, prev.num + " · " + prev.title)) : el("span"),
      next ? el("a", { class: "pager-card pager-next", href: "#/unit/" + next.id }, el("small", null, "Next →"), el("b", null, next.num + " · " + next.title)) : el("span"));

    article.appendChild(el("header", { class: "unit-header" },
      el("p", { class: "unit-crumb" },
        el("a", { href: "#/home" }, "Curriculum"), " / ",
        el("a", { href: "#stages", onclick: e => { e.preventDefault(); location.hash = "#/home"; setTimeout(() => document.getElementById("stages")?.scrollIntoView({ behavior: "smooth" }), 60); } }, "Stage " + stage.n + " · " + stage.name)),
      el("h1", { class: "unit-title" }, el("span", { class: "unit-num" }, "Project " + meta.num), meta.title),
      el("p", { class: "unit-blurb" }, meta.blurb)));
    article.appendChild(pager);
    article.appendChild(el("div", { class: "unit-body" }));

    const wrap = el("div", { class: "unit-layout" }, outline, article, side);
    view.appendChild(wrap);

    if (!mod || typeof mod.render !== "function") {
      article.querySelector(".unit-body").appendChild(el("div", { class: "error-card" },
        el("h2", null, "Unit content unavailable"),
        el("p", null, "The module file assets/js/units/" + meta.file + ".js could not be loaded."),
        el("p", { class: "side-meta" }, "If you opened this site from a file:// URL, make sure the full folder structure was copied.")));
      buildOutline(article);
      return;
    }

    const bodyEl = article.querySelector(".unit-body");
    const cleanupFn = mod.render(bodyEl, SCU.helpers);
    if (typeof cleanupFn === "function") SCU.onCleanup(cleanupFn);
    if (SCU.db) SCU.db.log("visit", id);      // every visit lands in the SQLite activity log
    SCU.timer.enter(id);                      // start the study timer for this unit

    const mnCleanup = buildMarginNotes(bodyEl, id);   // floating ✎ chips on key content
    if (typeof mnCleanup === "function") SCU.onCleanup(mnCleanup);

    bodyEl.appendChild(buildNotesCard(id));   // learner notes on every unit
    buildOutline(article);
  }

  function buildOutline(article) {
    const outline = article.parentElement.querySelector(".unit-outline");
    if (!outline) return;
    const hs = article.querySelectorAll(".unit-body h2[data-anchor]");
    if (!hs.length) { outline.remove(); return; }
    outline.appendChild(el("h4", { class: "outline-title" }, "On this page"));
    hs.forEach(h2 => outline.appendChild(el("a", { href: "#" + h2.dataset.anchor, class: "outline-link",
      onclick: e => { e.preventDefault(); h2.scrollIntoView({ behavior: "smooth", block: "start" }); outline.querySelectorAll("a").forEach(a => a.classList.remove("active")); e.target.classList.add("active"); }
    }, h2.textContent)));
  }

  /* ---------------- floating margin note chips (key content) ----------------
     Every unit page scans its key content blocks (section headings, law cards,
     math panels, visualizations, exercises, ...) and floats a small ✎ chip in
     the left margin of each. Hover shows the saved note inline; click opens an
     editing popover. Notes are per-(unit, anchor) rows in the SQLite
     `annotations` table, so they survive reloads and .sqlite export/import. */
  function marginTargets(bodyEl) {
    const targets = [];
    bodyEl.querySelectorAll("h2[data-anchor]").forEach(h2 => {
      if (!h2.closest(".notes-card")) targets.push({ host: h2, anchor: "h:" + h2.dataset.anchor, label: h2.textContent.trim() });
    });
    const blocks = [
      [".math-panel", "math", "推导面板"], [".viz-stage", "viz", "可视化"],
      [".law-card", "law", "Field Law"], [".callout", "callout", "要点"],
      [".exercise", "exercise", "练习"], [".code-panel", "code", "代码"],
      [".ref-cards", "ref", "参考文献"], [".gotcha-gallery", "gallery", "陷阱画廊"]
    ];
    for (const [sel, kind, label] of blocks) {
      bodyEl.querySelectorAll(sel).forEach((n, i) => {
        if (!n.closest(".notes-card")) targets.push({ host: n, anchor: kind + "-" + (i + 1), label: label + " " + (i + 1) });
      });
    }
    return targets;
  }

  function buildMarginNotes(bodyEl, unitId) {
    if (!SCU.db) return null;
    const pop = el("div", { class: "mn-pop", style: "display:none" });
    const prev = el("div", { class: "mn-preview", style: "display:none" });
    const chips = [];
    let popAnchor = null, prevTimer = null;

    const popTitle = el("div", { class: "mn-pop-title" });
    const popArea = el("textarea", { class: "mn-pop-input", rows: "4",
      placeholder: "针对这块内容的笔记（==高亮== / **加粗** / `代码`）" });
    const saveBtn = el("button", { class: "btn btn-primary btn-sm", type: "button" }, "保存");
    const delBtn = el("button", { class: "btn btn-ghost btn-sm", type: "button" }, "删除");
    const closeBtn = el("button", { class: "btn btn-ghost btn-sm mn-pop-x", type: "button", "aria-label": "关闭" }, "×");
    pop.appendChild(popTitle);
    pop.appendChild(popArea);
    pop.appendChild(el("div", { class: "mn-pop-actions" }, saveBtn, delBtn, closeBtn));
    pop.addEventListener("click", e => e.stopPropagation());

    function placeNear(btn, node) {
      const r = btn.getBoundingClientRect();
      node.style.left = Math.max(8, Math.min(r.right + 12, window.innerWidth - 330)) + "px";
      node.style.top = Math.max(8, Math.min(r.top, window.innerHeight - 220)) + "px";
    }
    function closePop() { pop.style.display = "none"; popAnchor = null; }
    function openPop(rec) {
      hidePrev();
      popAnchor = rec.anchor;
      popTitle.textContent = "✎ " + rec.label;
      const cur = SCU.db.getAnnotation(unitId, rec.anchor);
      popArea.value = cur ? cur.text : "";
      pop.style.display = "block";
      placeNear(rec.btn, pop);
      setTimeout(() => popArea.focus(), 30);
    }
    function hidePrev() { if (prevTimer) { clearTimeout(prevTimer); prevTimer = null; } prev.style.display = "none"; }
    function showPrev(rec) {
      const cur = SCU.db.getAnnotation(unitId, rec.anchor);
      if (!cur) return;
      prev.innerHTML = "<div class='mn-prev-label'>✎ " + rec.label.replace(/</g, "&lt;") + "</div>" + SCU.notes.html(cur.text);
      prev.style.display = "block";
      placeNear(rec.btn, prev);
    }

    saveBtn.addEventListener("click", () => {
      if (!popAnchor) return;
      const rec = chips.find(c => c.anchor === popAnchor);
      const text = popArea.value.replace(/\s+$/, "");
      if (text) SCU.db.setAnnotation(unitId, popAnchor, text, Date.now());
      else SCU.db.delAnnotation(unitId, popAnchor);
      if (rec) rec.btn.classList.toggle("has-note", !!text);
      closePop();
    });
    delBtn.addEventListener("click", () => {
      if (!popAnchor) return;
      const rec = chips.find(c => c.anchor === popAnchor);
      SCU.db.delAnnotation(unitId, popAnchor);
      if (rec) rec.btn.classList.remove("has-note");
      closePop();
    });
    closeBtn.addEventListener("click", closePop);
    popArea.addEventListener("keydown", e => {
      if (e.key === "Escape") closePop();
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) saveBtn.click();
    });
    prev.addEventListener("mouseenter", hidePrev);

    function makeChip(rec) {
      rec.host.classList.add("mn-host");
      const btn = el("button", { class: "mn-chip", type: "button", "aria-label": "笔记标注" }, "✎");
      rec.btn = btn;
      chipState(rec);
      btn.addEventListener("click", e => { e.stopPropagation(); openPop(rec); });
      btn.addEventListener("mouseenter", () => { if (pop.style.display !== "block") showPrev(rec); });
      btn.addEventListener("mouseleave", () => { prevTimer = setTimeout(hidePrev, 250); });
      chips.push(rec);
      rec.host.appendChild(btn);
    }
    function chipState(rec) {
      const has = !!SCU.db.getAnnotation(unitId, rec.anchor);
      rec.btn.classList.toggle("has-note", has);
      rec.btn.title = (has ? "已有标注 — hover 预览，" : "") + "点击 " + (has ? "编辑" : "添加") + "悬浮笔记";
    }

    for (const rec of marginTargets(bodyEl)) makeChip(rec);
    // db landed after chips were built? re-sync chip states once
    if (!SCU.db.isReady()) SCU.db.ready.then(() => chips.forEach(chipState)).catch(() => {});

    const onDocClick = e => { if (pop.style.display === "block" && !pop.contains(e.target)) closePop(); };
    document.addEventListener("click", onDocClick);
    view.appendChild(prev);
    view.appendChild(pop);
    return function cleanup() { document.removeEventListener("click", onDocClick); };
  }

  /* ---------------- learner notes card (every unit page) ---------------- */
  function buildNotesCard(id) {
    const status = el("span", { class: "note-status" });
    const view = el("div", { class: "note-view" });
    const foot = el("p", { class: "note-foot" });
    const area = el("textarea", { class: "note-input", rows: "5", "aria-label": "学习笔记",
      placeholder: "写下你的感悟 — 支持 ==高亮==、**加粗** 和 `代码`" });
    const hint = el("p", { class: "note-hint" },
      "语法：", el("code", null, "==重点=="), " 高亮 · ",
      el("code", null, "**加粗**"), " · ",
      el("code", null, "`代码`"), " · 自动保存");
    const doneBtn = el("button", { class: "btn btn-primary btn-sm", type: "button" }, "完成");
    const actions = el("div", { class: "note-actions" }, doneBtn, hint);
    const editBtn = el("button", { class: "btn btn-ghost btn-sm note-edit", type: "button" });
    const editor = el("div", { class: "note-editor", style: "display:none" }, area, actions);

    /* --- SQLite data portability: export / import the learning database --- */
    const fileInput = el("input", { type: "file", accept: ".sqlite,.db,.sqlite3,application/x-sqlite3", style: "display:none" });
    fileInput.addEventListener("change", () => {
      const f = fileInput.files && fileInput.files[0];
      fileInput.value = "";
      if (!f || !SCU.db) return;
      SCU.db.importFile(f).then(() => {
        setStatus("已导入数据库 ✓", "ok");
        setTimeout(() => location.reload(), 600);
      }).catch(err => setStatus("导入失败: " + err.message));
    });
    const impBtn = el("button", { class: "btn btn-ghost btn-sm note-db-btn", type: "button",
      title: "导入本地 SQLite 学习数据库（将替换当前数据）" }, "⤒ 导入库");
    impBtn.addEventListener("click", () => fileInput.click());
    const expBtn = el("button", { class: "btn btn-ghost btn-sm note-db-btn", type: "button",
      title: "导出学习数据库为本地 .sqlite 文件（含笔记/进度/活动日志）" }, "⤓ 导出库");
    expBtn.addEventListener("click", () => {
      if (!SCU.db || !SCU.db.isReady()) { setStatus("数据库尚未就绪"); return; }
      SCU.db.exportFile();
      setStatus("已导出 sciComp-learning.sqlite ✓", "ok");
    });
    const dbBtns = el("div", { class: "note-db" }, expBtn, impBtn, fileInput);

    let timer = null, editing = false;

    function setStatus(msg, cls) { status.textContent = msg; status.className = "note-status" + (cls ? " " + cls : ""); }

    function fmtTime(ts) {
      if (!ts) return "";
      const d = new Date(ts), p = n => (n < 10 ? "0" + n : "" + n);
      return p(d.getMonth() + 1) + "-" + p(d.getDate()) + " " + p(d.getHours()) + ":" + p(d.getMinutes());
    }

    function renderView() {
      const text = SCU.notes.get(id);
      view.innerHTML = "";
      foot.textContent = "";
      if (!text) {
        view.appendChild(el("p", { class: "note-empty" },
          "还没有笔记 — 学到这里有什么灵感、疑问或踩过的坑？随手记下来。"));
      } else {
        view.innerHTML = SCU.notes.html(text);   // pre-escaped: XSS-safe
        foot.textContent = "上次更新 " + fmtTime(SCU.notes.updated(id));
      }
    }

    function save() {
      SCU.notes.set(id, area.value);
      renderView();
      setStatus("✓ 已保存", "ok");
      if (!editing) editBtn.textContent = SCU.notes.get(id) ? "编辑笔记" : "写笔记";
    }

    function setEditing(on) {
      if (editing === on) return;
      editing = on;
      editor.style.display = on ? "" : "none";
      editBtn.textContent = on ? "完成" : (SCU.notes.get(id) ? "编辑笔记" : "写笔记");
      if (on) { area.value = SCU.notes.get(id); setStatus(""); setTimeout(() => area.focus(), 0); }
      else save();
    }

    editBtn.addEventListener("click", () => setEditing(!editing));
    doneBtn.addEventListener("click", () => setEditing(false));
    area.addEventListener("input", () => {
      setStatus("自动保存中…");
      clearTimeout(timer);
      timer = setTimeout(() => {
        SCU.notes.set(id, area.value);
        setStatus("✓ 已保存 " + fmtTime(Date.now()), "ok");
        if (!editing) editBtn.textContent = SCU.notes.get(id) ? "编辑笔记" : "写笔记";
      }, 700);
    });
    area.addEventListener("keydown", e => {
      if (e.key === "Escape") setEditing(false);
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); setEditing(false); }
    });

    // flush pending autosave when navigating away mid-edit
    SCU.onCleanup(() => {
      clearTimeout(timer);
      if (editing && area.value !== SCU.notes.get(id)) SCU.notes.set(id, area.value);
    });

    editBtn.textContent = SCU.notes.get(id) ? "编辑笔记" : "写笔记";
    renderView();
    return el("section", { class: "notes-card glass", id: "notes" },
      el("div", { class: "notes-head" },
        el("h2", { "data-anchor": "notes" }, "✎ My notes · 学习感悟"),
        status, editBtn),
      dbBtns, view, foot, editor);
  }

  /* ---------------- search UI ---------------- */
  function closeSearch() {
    searchResults.classList.remove("open");
    searchResults.innerHTML = "";
  }
  searchInput.addEventListener("input", () => {
    const q = searchInput.value;
    const hits = SCU.searchUnits(q);
    searchResults.innerHTML = "";
    if (!q.trim() || !hits.length) { closeSearch(); return; }
    hits.forEach(u => {
      const stage = SCU.stageById(u.stage);
      searchResults.appendChild(el("a", { class: "search-hit", href: "#/unit/" + u.id, role: "option" },
        el("span", { class: "hit-num" }, u.num),
        el("span", { class: "hit-title" }, u.title),
        el("span", { class: "hit-stage" }, "S" + stage.n)));
    });
    searchResults.classList.add("open");
  });
  searchInput.addEventListener("keydown", e => {
    if (e.key === "Enter") {
      const first = searchResults.querySelector("a");
      if (first) { location.hash = first.getAttribute("href"); closeSearch(); searchInput.value = ""; searchInput.blur(); }
    } else if (e.key === "Escape") { closeSearch(); searchInput.blur(); }
  });
  document.addEventListener("click", e => {
    if (!e.target.closest(".search-wrap")) closeSearch();
  });

  /* ---------------- mobile menu ---------------- */
  menuBtn.addEventListener("click", () => {
    const open = document.body.classList.toggle("nav-open");
    menuBtn.setAttribute("aria-expanded", String(open));
  });
  document.getElementById("mainNav").addEventListener("click", () => {
    document.body.classList.remove("nav-open");
    menuBtn.setAttribute("aria-expanded", "false");
  });

  /* ---------------- boot ---------------- */
  window.addEventListener("hashchange", route);
  if (typeof window.addEventListener === "function") {
    window.addEventListener("pagehide", () => SCU.timer.flush());
    window.addEventListener("beforeunload", () => SCU.timer.flush());
  }
  route();
  updateProgressChip();
})();
