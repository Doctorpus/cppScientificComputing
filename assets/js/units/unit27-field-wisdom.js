/* Unit 27 - Field Wisdom: What Textbooks Never Teach */
window.SCU = window.SCU || {};
SCU.UNITS = SCU.UNITS || {};

SCU.ENG = SCU.ENG || {};
SCU.ENG.wis = (function () {
  function mulberry32(seed) {
    let s = seed >>> 0;
    return function () { s |= 0; s = s + 0x6D2B79F5 | 0; let z = Math.imul(s ^ s >>> 15, 1 | s); z = z + Math.imul(z ^ z >>> 7, 61 | z) ^ z; return ((z ^ z >>> 14) >>> 0) / 4294967296; };
  }
  // standalone ULP distance (fallback if unit 26's engine is absent)
  function ulps(a, b) {
    if (SCU.ENG.tst && SCU.ENG.tst.ulpDiff) return SCU.ENG.tst.ulpDiff(a, b);
    if (a === b) return 0;
    if (!isFinite(a) || !isFinite(b)) return Infinity;
    const f = new Float64Array(1), u = new Uint32Array(f.buffer);
    f[0] = a; const hiA = u[1], loA = u[0];
    f[0] = b; const hiB = u[1], loB = u[0];
    const key = (hi, lo) => { const sign = hi >>> 31; const mag = (BigInt(hi & 0x7fffffff) << 32n) | BigInt(lo); return sign ? -mag : mag; };
    const ka = key(hiA, loA), kb = key(hiB, loB);
    return Number(ka > kb ? ka - kb : kb - ka);
  }

  /* ---------- LAW 1 · summation hygiene ----------
     Adding a small number to a big one can be a no-op: ulp(1e8) ≈ 1.5e-8,
     so 1e8 + 1e-8 rounds straight back to 1e8. Over millions of additions
     the naive accumulator silently loses the small terms entirely.
     Kahan compensation keeps the lost bits in a correction term;
     pairwise summation caps the error tree depth at O(log n). */
  function naiveSum(a) { let s = 0; for (const x of a) s += x; return s; }
  function kahanSum(a) {
    let s = 0, c = 0;
    for (const x of a) { const y = x - c; const t = s + y; c = (t - s) - y; s = t; }
    return s;
  }
  function pairwiseSum(a, lo, hi) {
    if (lo === undefined) lo = 0;
    if (hi === undefined) hi = a.length;
    if (hi - lo <= 16) { let s = 0; for (let i = lo; i < hi; ++i) s += a[i]; return s; }
    const m = (lo + hi) >> 1;
    return pairwiseSum(a, lo, m) + pairwiseSum(a, m, hi);
  }
  // relative error growth: arr = [1e8, then n copies of 1e-8]
  function sumErrCurve(n) {
    const arr = new Array(n + 1); arr[0] = 1e8;
    for (let i = 1; i <= n; ++i) arr[i] = 1e-8;
    const exact = 1e8 + n * 1e-8;
    const rel = v => Math.abs(v - exact) / exact;
    return { n, naive: rel(naiveSum(arr)), kahan: rel(kahanSum(arr)), pairwise: rel(pairwiseSum(arr)) };
  }

  /* ---------- LAW 2 · tolerance triage ----------
     One absolute tolerance cannot serve all scales: it is trivially true
     at 1e-300 and hopeless at 1e12. The engineer's reflex: report the
     verdict of ALL three criteria and let the caller pick knowingly. */
  function tolVerdict(a, b, absTol, relTol) {
    const d = Math.abs(a - b);
    const scale = Math.max(Math.abs(a), Math.abs(b), 1e-300);
    return { diff: d, absOK: d <= absTol, relOK: d <= relTol * scale, ulps: ulps(a, b) };
  }

  /* ---------- LAW 3 · benchmark harness ----------
     Single-shot timing lies: the first run pays cache-miss and JIT tax.
     Warm up, take many samples, report the MEDIAN (robust to the one
     GC pause that poisons the mean) and the MIN (closest to true cost). */
  function bench(fn, opts) {
    opts = opts || {};
    const runs = opts.runs || 30, warmup = opts.warmup === undefined ? 5 : opts.warmup;
    const now = (typeof performance !== "undefined" && performance.now) ? () => performance.now() : () => Date.now();
    for (let i = 0; i < warmup; ++i) fn();
    const samples = [];
    for (let i = 0; i < runs; ++i) {
      const t0 = now(); fn(); const t1 = now();
      samples.push(t1 - t0);
    }
    const sorted = samples.slice().sort((x, y) => x - y);
    const mean = samples.reduce((a, b) => a + b, 0) / runs;
    return { samples, runs, median: sorted[runs >> 1], min: sorted[0], max: sorted[runs - 1], mean };
  }

  /* ---------- LAW 4 · determinism: log your seed ----------
     "It failed once" is undebuggable unless the run can be replayed.
     Every stochastic run should RETURN its seed and inputs, so the
     failure report carries its own reproduction recipe. */
  function loggedRun(fn, seed, note) {
    const rnd = mulberry32(seed);
    const value = fn(rnd);
    return { value, seed, note: note || "", repr: "seed=" + seed + (note ? " " + note : "") + " -> " + value };
  }

  /* ---------- LAW 5 · cache invalidation ----------
     The second hard problem. A cache keyed too coarsely serves STALE
     data without any error — the deadliest failure mode. Key by the
     full identity of what the value depends on. */
  function makePriceCache(keyFn, computeFn) {
    const store = {};
    return {
      get(book) {
        const k = keyFn(book);
        if (!(k in store)) store[k] = computeFn(book);
        return store[k];
      },
      size() { return Object.keys(store).length; }
    };
  }
  const price = b => b.spot * Math.exp(-b.rate * b.tenor);

  /* ---------- gotcha gallery (all evaluated LIVE, all deterministic) ---------- */
  function gotchas() {
    return [
      { code: "0.1 + 0.2 === 0.3", expect: "true (textbook says so)", why: "0.1 and 0.2 have no exact binary form; the sum lands 1 ulp above 0.3. Never compare floats with ===.", run() { return 0.1 + 0.2 === 0.3; }, out() { return (0.1 + 0.2).toFixed(17); } },
      { code: "0.1 * 3 === 0.3", expect: "true", why: "0.1*3 rounds to 0.30000000000000004 — the SAME wrong value as 0.1+0.2. Rounding error compounds along every path, so two 'equivalent' computations can agree at the wrong answer.", run() { return 0.1 * 3 === 0.3; }, out() { return (0.1 * 3).toFixed(17); } },
      { code: "(0.1 + 0.2) - 0.3", expect: 0, why: "≈ 5.5e-17, not 0. An 'assert == 0' test on floats is guaranteed to fail eventually — assert in ulps instead.", run() { return (0.1 + 0.2) - 0.3; }, out() { return ((0.1 + 0.2) - 0.3).toExponential(3); } },
      { code: "1e308 * 10", expect: "1e309", why: "Overflow silently yields Infinity — which then poisons every downstream sum. Check magnitudes at the boundaries; IEEE gives no exception.", run() { return 1e308 * 10; }, out() { return String(1e308 * 10); } },
      { code: "[1, 10, 2].sort()", expect: "[1, 2, 10]", why: "Default sort compares STRINGS ('10' < '2'). Always pass a comparator: (a,b) => a-b. The same discipline applies to any ordering of records.", run() { return JSON.stringify([1, 10, 2].sort()); }, out() { return JSON.stringify([1, 10, 2].sort()); } },
      { code: "parseInt(0.0000005)", expect: 0, why: "Numbers below 1e-6 stringify in exponent form ('5e-7'), so parseInt reads '5'. Never route a computed float through a string.", run() { return parseInt(0.0000005); }, out() { return String(0.0000005) + " -> " + parseInt(0.0000005); } },
      { code: "Math.min() < Math.max()", expect: "true", why: "With no arguments Math.min() = +∞ and Math.max() = −∞ — the identities invert. Fold reductions with explicit initial values.", run() { return Math.min() < Math.max(); }, out() { return String(Math.min() < Math.max()); } },
      { code: "typeof NaN", expect: '"number"... and NaN !== NaN', why: "NaN is a number that compares unequal to itself. One NaN poisons the whole pipeline (see the NaN hunter, Unit 26) — test isFinite EARLY.", run() { return typeof NaN === "number" && NaN !== NaN; }, out() { return 'typeof NaN === "number" && NaN !== NaN'; } }
    ];
  }

  return { mulberry32, ulps, naiveSum, kahanSum, pairwiseSum, sumErrCurve, tolVerdict, bench, loggedRun, makePriceCache, price, gotchas };
})();

SCU.UNITS['27-field-wisdom'] = {
  render(root, H) {
    const { el, codeBlock, callout, refCard, mathPanel } = H;
    const WI = SCU.ENG.wis;
    /* 1 · PROBLEM */
    root.appendChild(el("h2", { "data-anchor": "problem" }, "1 · The Problem"));
    root.appendChild(el("p", null,
      "Your pricer passes every unit test, matches the textbook derivation, and still loses money overnight. " +
      "The gap between the textbook and the terminal is filled with ", el("b", null, "unwritten knowledge"),
      " — the reflexes every working engineer eventually acquires the hard way. This chapter collects them " +
      "explicitly, each one attached to a live demonstration you can break yourself."));
    root.appendChild(callout("ai", "Where textbook knowledge ends",
      "Textbooks teach you the algorithm; production teaches you that the algorithm ran on stale cached quotes, " +
      "summed 10⁷ tiny cash flows into a big accumulator, was benchmarked in a debug build, and failed once with " +
      "seed 18347 that nobody logged. None of that is in the derivation — and all of it is your job."));
    root.appendChild(el("ol", null, [
      "Internalize the ", el("b", null, "field laws"), ": measure first · smallest repro · determinism · tolerance triage · data first;",
      "Survive the ", el("b", null, "gotcha gallery"), " — every trap evaluated live, every 'why' stated;",
      "Learn ", el("b", null, "summation hygiene"), ": watch naive summation lose 10⁷ tiny terms while Kahan keeps them."
    ]));

    /* 2 · THEORY: the field laws */
    root.appendChild(el("h2", { "data-anchor": "theory" }, "2 · Theory — the Field Laws"));
    const law = (n, title, body) => el("div", { class: "law-card" },
      el("div", { class: "law-num" }, "L" + n), el("div", null, el("b", null, title), " — ", body));
    root.appendChild(el("div", { class: "law-grid" }, [
      law(1, "Measure before you optimize", "intuition about hot loops is wrong ~80% of the time. Profile first; optimize what the profiler blames, not what feels slow. Then re-measure — a 'fix' can be a pessimization."),
      law(2, "Smallest reproducible example", "shrink the failing input BEFORE fixing the bug (Unit 26's shrinker automates this). If you cannot reproduce it, you are not debugging — you are guessing."),
      law(3, "Determinism is debuggability", "seed every RNG and LOG the seed with the result. 'Failed once at 03:14' with a seed is a one-line repro; without it, it is folklore."),
      law(4, "Read the actual error message", "the compiler is right far more often than you are. The bug is usually in what you last touched — run git bisect before re-architecting."),
      law(5, "Uninitialized ≠ zero", "a fresh heap buffer in C++ holds whatever was there before. ASan/valgrind in CI, sentinel fills in tests (see wisdom.hpp)."),
      law(6, "Debug builds are not performance", "benchmarks on -O0 measure your code times 20. Benchmark release builds; keep asserts for debug; never ship -ffast-math to code that compares floats or expects NaN."),
      law(7, "Tolerance triage", "one absolute epsilon cannot serve all scales: 1e-9 is trivially passed at 1e-300 and hopeless at 1e12 (where 2 ulps ≈ 2.4e-4). Report abs/rel/ulp verdicts and choose knowingly."),
      law(8, "Data first, model second", "plot the data before fitting anything. Garbage in, correlated garbage out — and the tails of your data are where every model's assumptions die."),
      law(9, "Cache invalidation", "a cache keyed too coarsely serves stale data with NO error. Key by the full identity of the inputs; the price of correctness is a longer key."),
      law(10, "Make it work, make it right, make it fast", "in that order. Premature optimization buys complexity with correctness; the fastest code is the call you never make.")
    ]));
    root.appendChild(mathPanel(
      'S = ((…(a₁+a₂)+a₃)+…)  ·  1e8 + 1e-8 = 1e8  (ulp(1e8) ≈ 1.49e-8 > 1e-8)',
      "<b>Summation hygiene.</b> Naive accumulation loses every addend smaller than ulp(running sum) — n tiny " +
      "terms contribute exactly nothing. Kahan's compensation recovers them into a correction carry; pairwise " +
      "summation bounds the error depth at O(log n) instead of O(n) — but only Kahan's carry rescues terms lost " +
      "to an incommensurate accumulator. Rule: never accumulate into a magnitude incommensurate with the terms " +
      "— sort, chunk, compensate, or use extended precision."));

    /* 3 · IMPLEMENTATION */
    root.appendChild(el("h2", { "data-anchor": "impl" }, "3 · Implementation (C++)"));
    root.appendChild(codeBlock("include/wisdom.hpp", `#pragma once
// wisdom.hpp - field-tested utilities: hygiene, harnesses, guards
#include <algorithm>
#include <chrono>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <random>
#include <string>
#include <vector>

namespace wis {

// ---- summation hygiene ----
inline double naiveSum(const std::vector<double>& a) {
    double s = 0;
    for (double x : a) s += x;
    return s;
}
inline double kahanSum(const std::vector<double>& a) {
    double s = 0, c = 0;
    for (double x : a) { double y = x - c, t = s + y; c = (t - s) - y; s = t; }
    return s;
}
inline double pairwiseSum(const std::vector<double>& a, size_t lo, size_t hi) {
    if (hi - lo <= 16) { double s = 0; for (size_t i = lo; i < hi; ++i) s += a[i]; return s; }
    size_t m = (lo + hi) / 2;
    return pairwiseSum(a, lo, m) + pairwiseSum(a, m, hi);
}

// ---- benchmark harness: warmup, median, min ----
template <class F>
struct BenchResult { double median = 0, min = 0, max = 0, mean = 0; int runs = 0; };
template <class F>
BenchResult<F> bench(F&& fn, int runs = 30, int warmup = 5) {
    for (int i = 0; i < warmup; ++i) fn();
    std::vector<double> t;
    for (int i = 0; i < runs; ++i) {
        auto t0 = std::chrono::steady_clock::now();
        fn();
        auto t1 = std::chrono::steady_clock::now();
        t.push_back(std::chrono::duration<double, std::micro>(t1 - t0).count());
    }
    std::sort(t.begin(), t.end());
    BenchResult<F> r; r.runs = runs;
    r.median = t[t.size() / 2]; r.min = t.front(); r.max = t.back();
    for (double x : t) r.mean += x; r.mean /= double(runs);
    return r;
}

// ---- tolerance triage ----
struct Verdict { double diff, ulps; bool absOK, relOK; };
inline Verdict tolVerdict(double a, double b, double absTol, double relTol) {
    Verdict v;
    v.diff = std::abs(a - b);
    double scale = std::max({ std::abs(a), std::abs(b), 1e-300 });
    v.absOK = v.diff <= absTol;
    v.relOK = v.diff <= relTol * scale;
    std::int64_t ia, ib;
    std::memcpy(&ia, &a, 8); std::memcpy(&ib, &b, 8);
    std::int64_t ka = (ia >= 0) ? ia : (INT64_MIN - ia);
    std::int64_t kb = (ib >= 0) ? ib : (INT64_MIN - ib);
    v.ulps = double(ka > kb ? ka - kb : kb - ka);
    return v;
}

// ---- determinism: a run that carries its own reproduction recipe ----
struct LoggedRun {
    double value; std::uint64_t seed; std::string repr;
};
inline LoggedRun loggedRun(const std::function<double(std::mt19937_64&)>& fn,
                           std::uint64_t seed, const std::string& note = "") {
    std::mt19937_64 rng(seed);
    double v = fn(rng);
    return { v, seed, "seed=" + std::to_string(seed) + (note.empty() ? "" : " " + note)
                     + " -> " + std::to_string(v) };
}

// ---- sentinel guard: detect writes past the end of a buffer ----
inline bool bufferOverrunProbe() {
    const size_t n = 8;
    const double SENTINEL = -1.234567e89;         // implausible as computed data
    std::vector<double> buf(n + 4, SENTINEL);
    double* core = buf.data();
    for (size_t i = 0; i < n; ++i) core[i] = double(i);   // legit writes
    for (size_t i = n; i < n + 4; ++i)                     // guard band must survive
        if (buf[i] != SENTINEL) return true;               // something wrote past the end
    return false;
}

} // namespace wis`));
    root.appendChild(el("p", null,
      "The ", el("b", null, "sentinel guard band"), " is the cheapest memory debugger you will ever write: pad every " +
      "buffer you hand to untrusted code with four implausible values, check them afterwards. It catches off-by-one " +
      "writes long before they corrupt a heap header three allocations away — the classic 'crash far from the cause'."));

    /* 4 · LIVE LAB */
    root.appendChild(el("h2", { "data-anchor": "viz" }, "4 · Live Lab"));
    const viz = el("div", { class: "viz-stage" });
    viz.appendChild(el("div", { class: "viz-title" }, "Gotcha gallery (live) · summation error growth · benchmark harness"));
    const cv = el("canvas", { class: "viz-canvas", height: 300 });
    const readout = el("div", { class: "viz-readout" });
    viz.appendChild(cv); viz.appendChild(readout);
    root.appendChild(viz);

    // -- gotcha gallery --
    const gal = el("div", { class: "gotcha-gallery" });
    const gs = WI.gotchas();
    const show = (i) => {
      const g = gs[i];
      const got = g.run();
      readout.innerHTML = "<code>" + g.code + "</code> → <b>" + String(got) + "</b>" +
        (g.out ? " &nbsp;(actual: " + g.out() + ")" : "") +
        "<br><span style='color:#94A3B8'>expected: " + g.expect + "</span><br>" + g.why;
      Array.from(gal.children).forEach((b, j) => b.classList.toggle("active", j === i));
    };
    gs.forEach((g, i) => {
      gal.appendChild(el("button", { class: "btn btn-ghost gotcha-btn", type: "button", onclick: () => show(i) }, g.code));
    });
    viz.appendChild(gal);
    show(0);

    // -- summation error growth chart (deterministic) --
    const ns = [100, 1000, 10000, 100000, 1000000];
    const ks = ns.map(n => Math.log10(n)), en = [], ek = [], ep = [];
    for (const n of ns) { const c = WI.sumErrCurve(n); en.push(Math.log10(Math.max(c.naive, 1e-18))); ek.push(Math.log10(Math.max(c.kahan, 1e-18))); ep.push(Math.log10(Math.max(c.pairwise, 1e-18))); }
    const drawChart = () => MP.line(cv, {
      title: "relative error summing [1e8, then n × 1e-8] — naive loses every small term",
      xlabel: "log10 n (terms)", ylabel: "log10 rel error",
      series: [
        { x: ks, y: en, color: MP.PAL[3], width: 2, label: "naive (slope +1: err ∝ n)" },
        { x: ks, y: ek, color: MP.PAL[0], width: 2, label: "Kahan" },
        { x: ks, y: ep, color: MP.PAL[1], width: 2, dash: [4, 3], label: "pairwise" }
      ]
    });
    drawChart();

    // -- benchmark harness demo (teaches median vs mean vs min) --
    const big = new Array(200000).fill(1e-8);
    const bb = WI.bench(() => WI.kahanSum(big), { runs: 25, warmup: 3 });
    const bR = el("div", { class: "viz-readout" });
    bR.innerHTML = "<b>bench harness</b> (kahanSum over 2×10⁵ terms): median " + bb.median.toFixed(2) + " ms" +
      " · min " + bb.min.toFixed(2) + " · mean " + bb.mean.toFixed(2) + " · max " + bb.max.toFixed(2) +
      " — report the median; the min is closest to true cost; the mean is poisoned by outliers.";
    viz.appendChild(bR);

    /* 5 · EXERCISES */
    root.appendChild(el("h2", { "data-anchor": "ex" }, "5 · Exercises"));
    const ex = (n, q, sol) => el("div", { class: "exercise" },
      el("div", { class: "exercise-q" }, el("span", { class: "ex-num" }, "E" + n), q),
      el("details", null, el("summary", null, "Hint & solution"), el("div", { class: "sol", html: sol })));
    root.appendChild(ex(1,
      "Overnight batch summed 10⁷ coupon cash flows (≈1e-6 each) into a running total of 1e9. The books don't reconcile. Diagnose and fix.",
      "ulp(1e9) ≈ 1.2e-7 > 1e-6's low bits — each addition rounds most of the coupon away; the accumulated loss is " +
      "O(n·ε·S). Fix: sort terms by magnitude, chunk into blocks summed pairwise (O(log n) error), or use Kahan/extended " +
      "precision. Structural fix: accumulate per-account subtotals (small magnitudes) instead of one global accumulator. " +
      "Reconciliation tests should assert against pairwise summation, not naive."));
    root.appendChild(ex(2,
      "A colleague benchmarks two GEMM kernels in the debug build and concludes kernel A is faster. What went wrong?",
      "Debug builds (-O0) remove inlining/vectorization — the ranking reflects the compiler's unoptimized code, not the " +
      "kernels. Fix: benchmark release (-O2/-O3, NDEBUG so asserts stay out), warm the cache (first touch is cold), take " +
      "the median of many runs, pin frequency/affinity if possible, and report variance. If A only wins in debug, A is " +
      "probably the one that inlines worse — a completely different conclusion."));
    root.appendChild(ex(3,
      "Your Monte Carlo VaR failed once in production. Design the harness so the next failure costs minutes, not days.",
      "(1) Inject the seed from config and LOG it with the run id; (2) persist the input snapshot (or a hash of it) with " +
      "the output; (3) add a replay mode: run-id → seed + snapshot reproduces exactly; (4) in tests, fail loudly on any " +
      "unseeded global RNG. Then the 03:14 failure becomes 'replay seed 18347, shrink with Unit 26's harness, fix, add the " +
      "counterexample as a regression test' — the failure itself becomes an asset."));

    /* 6 · REFERENCES */
    root.appendChild(el("h2", { "data-anchor": "refs" }, "6 · References"));
    root.appendChild(refCard([
      ["Bentley — Programming Pearls (2nd ed.)", "Column on writing correct programs + the famous benchmarking column — the source of several field laws.", "https://www.cs.bell-labs.com/cm/cs/pearls/"],
      ["Kernighan & Pike — The Practice of Programming", "Debugging, testing and performance chapters: the closest thing to a textbook of field wisdom.", "https://www.pearson.com/en-us/9780131429035"],
      ["Goldberg — What Every Computer Scientist Should Know About Floating-Point Arithmetic", "The paper behind every gotcha in the gallery.", "https://docs.oracle.com/cd/E19957-01/806-3568/ncg_goldberg.html"],
      ["Random ASCII (Bruce Dawson)", "A career of real floating-point and benchmarking traps, with reproducible cases.", "https://randomascii.wordpress.com/category/floating-point/"]
    ]));
  }
};
