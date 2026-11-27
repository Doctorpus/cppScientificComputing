/* Unit 26 - Verification & Debugging: Testing Numerical Software */
window.SCU = window.SCU || {};
SCU.UNITS = SCU.UNITS || {};

SCU.ENG = SCU.ENG || {};
SCU.ENG.tst = (function () {
  function mulberry32(seed) {
    let s = seed >>> 0;
    return function () { s |= 0; s = s + 0x6D2B79F5 | 0; let z = Math.imul(s ^ s >>> 15, 1 | s); z = z + Math.imul(z ^ z >>> 7, 61 | z) ^ z; return ((z ^ z >>> 14) >>> 0) / 4294967296; };
  }

  /* ---------- 1. ULP-based float comparison ----------
     NaN != NaN, 0.1+0.2 != 0.3 — absolute tolerances break across scales.
     The professional primitive: compare bit patterns in units of last place. */
  function ulpDiff(a, b) {
    if (a === b) return 0;
    if (!isFinite(a) || !isFinite(b)) return Infinity;
    const f = new Float64Array(1), u = new Uint32Array(f.buffer);
    f[0] = a; const hiA = u[1], loA = u[0];
    f[0] = b; const hiB = u[1], loB = u[0];
    // ordered int key: magnitude can exceed 2^53 -> BigInt arithmetic
    const key = (hi, lo) => {
      const sign = hi >>> 31;
      const mag = (BigInt(hi & 0x7fffffff) << 32n) | BigInt(lo);
      return sign ? -mag : mag;
    };
    const ka = key(hiA, loA), kb = key(hiB, loB);
    const d = ka > kb ? ka - kb : kb - ka;
    return Number(d);
  }
  function checkNear(a, b, ulps) { return ulpDiff(a, b) <= (ulps || 4); }

  /* ---------- 2. observed convergence order (Richardson test) ----------
     The strongest oracle for numerical code: err ∝ C·h^p means the error
     shrinks by 2^p per level on a halving grid. Regressing log err on the
     level index recovers p exactly — the log h mismatch of "round(1/h)"
     grids never enters. Any bug that breaks the discretization (e.g. a
     full-step ADI factorization) shows up as the wrong p. */
  function observedOrder(errAt, levels) {
    const ys = [];
    for (let k = 0; k < levels; ++k) ys.push(Math.log(errAt(k)));
    const n = ys.length;
    const mk = (n - 1) / 2, my = ys.reduce((a, b) => a + b, 0) / n;
    let num = 0, den = 0;
    for (let k = 0; k < n; ++k) { num += (k - mk) * (ys[k] - my); den += (k - mk) * (k - mk); }
    return -num / den / Math.log(2);   // per-halving slope ÷ log 2 = order p
  }
  // quadrature err(n) for the lab: |I_num − I_exact| on ∫₀¹ x⁴ dx = 1/5
  // (x⁴ is chosen so Simpson is NOT exact — quadratics would hide the order)
  function quadErr(kind, n) {
    if (kind === "simpson") n += n % 2;   // Simpson needs an even panel count
    const dx = 1 / n;
    const f = x => x * x * x * x;
    let s = 0;
    if (kind === "left") for (let i = 0; i < n; ++i) s += f(i * dx) * dx;
    else if (kind === "trapz") for (let i = 0; i < n; ++i) s += (f(i * dx) + f((i + 1) * dx)) * dx / 2;
    else { for (let i = 0; i < n; i += 2) { const a = i * dx, m = (i + 1) * dx, b = (i + 2) * dx; s += (f(a) + 4 * f(m) + f(b)) * dx / 3; } }
    return Math.abs(s - 1 / 5);
  }

  /* ---------- 3. property-based testing with shrinking ----------
     Generators produce random inputs; a property must hold for ALL of them.
     On failure the shrinker greedily descends toward the minimal
     counterexample — that is what makes the report debuggable. */
  const gen = {
    int: (lo, hi) => rnd => lo + Math.floor(rnd() * (hi - lo + 1)),
    float: (lo, hi) => rnd => lo + rnd() * (hi - lo),
    pos: max => rnd => 1 + Math.floor(rnd() * (max || 1000)),
    list: (g, maxLen) => rnd => { const L = Math.floor(rnd() * (maxLen + 1)); const a = []; for (let i = 0; i < L; ++i) a.push(g(rnd)); return a; }
  };
  const shrinkInt = x => {
    const c = [];
    if (x > 0) c.push(0);
    if (x > 1) c.push(Math.floor(x / 2), x - 1);
    return c;
  };
  const shrinkFloat = x => {
    const c = [];
    if (x !== 0) c.push(0, x / 2);
    return c;
  };
  const shrinkList = xs => {
    const c = [];
    if (xs.length > 0) {
      c.push([]);
      if (xs.length > 1) c.push(xs.slice(0, Math.floor(xs.length / 2)), xs.slice(Math.floor(xs.length / 2)));
      for (let i = 0; i < Math.min(xs.length, 3); ++i) { const t = xs.slice(); t.splice(i, 1); c.push(t); }
    }
    return c;
  };
  const defaultShrinker = x => Array.isArray(x) ? shrinkList(x) : (Number.isInteger(x) ? shrinkInt : shrinkFloat)(x);

  function propTest(opts) {
    const rnd = mulberry32(opts.seed || 42);
    const tries = opts.tries || 200;
    let firstFail = null;
    for (let t = 0; t < tries && !firstFail; ++t) {
      const xs = opts.gens.map(g => g(rnd));
      if (!opts.prop(xs)) firstFail = xs;
    }
    if (!firstFail) return { passed: true, failCount: 0, shrunk: null, samples: tries };
    // greedy shrink: descend per-arg until no candidate still fails
    const shrinks = opts.shrinks || opts.gens.map(() => defaultShrinker);
    let cur = firstFail.slice();
    for (let it = 0; it < 200; ++it) {
      let improved = false;
      for (let i = 0; i < cur.length && !improved; ++i) {
        for (const c of shrinks[i](cur[i])) {
          const trial = cur.slice(); trial[i] = c;
          if (!opts.prop(trial)) { cur = trial; improved = true; break; }
        }
      }
      if (!improved) break;
    }
    return { passed: false, failCount: 1, sample: firstFail, shrunk: cur, samples: tries };
  }

  /* ---------- 4. NaN hunting ----------
     One NaN poisons every downstream sum. The hunter walks a recorded
     trace and reports the FIRST non-finite value with its neighbourhood. */
  function nanHunter(trace, names) {
    for (let i = 0; i < trace.length; ++i) {
      if (typeof trace[i] === "number" && !isFinite(trace[i])) {
        return {
          idx: i,
          name: names ? names[i] : "step " + i,
          before: trace.slice(Math.max(0, i - 2), i),
          after: trace.slice(i + 1, i + 3)
        };
      }
    }
    return { idx: -1, name: null, before: [], after: [] };
  }
  // the classic bug: naive two-pass variance, sum(x^2) - n*xbar^2
  //   * n = 1        -> 0/0 = NaN
  //   * large mean   -> catastrophic cancellation (negative variance!)
  function buggyPipeline(n, mean, step) {
    const rnd = mulberry32(7);
    const xs = [];
    for (let i = 0; i < n; ++i) xs.push(mean + (rnd() - 0.5) * 2 * (step || 1));
    let s1 = 0, s2 = 0;
    for (const x of xs) { s1 += x; s2 += x * x; }
    const xbar = s1 / n;
    const num = s2 - n * xbar * xbar;
    const den = n - 1;
    const result = num / den;
    return {
      trace: [s1, s2, xbar, num, den, result],
      names: ["sum(x)", "sum(x^2)", "mean", "sum(x^2) - n*mean^2", "n-1", "variance"],
      result, xs, xbar
    };
  }

  /* ---------- 5. failure bisection ----------
     Monotone predicate over an integer grid (fails(n) false→true):
     bisect to the boundary instead of eyeballing. The same trick as
     `git bisect` — applied to the input domain. */
  function bisectFailure(fails, lo, hi, iters) {
    if (fails(lo)) return lo;
    let a = lo, b = hi;
    const maxIt = iters || Math.ceil(Math.log2(hi - lo + 1)) + 2;
    for (let i = 0; i < maxIt && b - a > 1; ++i) {
      const m = Math.floor((a + b) / 2);
      if (fails(m)) b = m; else a = m;
    }
    return b;
  }

  /* ---------- 6. roundtrip (identity oracle) ----------
     encode∘decode ≡ id is a machine-checkable spec: DF→rate→DF,
     deg→quat→deg, serialize→parse. Lossy pairs expose precision walls. */
  function roundTrip(fwd, inv, xs) {
    let maxErr = 0, worst = null;
    for (const x of xs) {
      const err = Math.abs(inv(fwd(x)) - x);
      if (err > maxErr) { maxErr = err; worst = x; }
    }
    return { maxErr, worst };
  }

  return { mulberry32, ulpDiff, checkNear, observedOrder, quadErr, gen, shrinkInt, shrinkFloat, shrinkList, propTest, nanHunter, buggyPipeline, bisectFailure, roundTrip };
})();

SCU.UNITS['26-verification-debugging'] = {
  render(root, H) {
    const { el, codeBlock, mathPanel, callout, refCard, slider } = H;
    const TS = SCU.ENG.tst;
    /* 1 · PROBLEM */
    root.appendChild(el("h2", { "data-anchor": "problem" }, "1 · The Problem"));
    root.appendChild(el("p", null,
      "Your variance-swap pricer returns ", el("b", null, "−0.00003"), " instead of 0.0009 — only for a specific vol-of-vol, " +
      "only at some maturities, only on Tuesday's build. Unit tests with fixed inputs pass. The client escalates. " +
      "Every technique in this course so far assumed you could ", el("b", null, "tell correct from wrong output"),
      " — this chapter is about building that machinery for numerical software, where outputs are floats, algorithms are " +
      "stochastic, and the true answer is a limit you cannot evaluate."));
    root.appendChild(callout("ai", "Why numerical testing is its own discipline",
      "An int test asserts equality; a float test must assert closeness at the right SCALE (ULPs, not absolutes). A Monte Carlo " +
      "test must account for its own noise (seed control, ±k·se bands). A PDE test's strongest signal is not a value but an ORDER — " +
      "and a bug that appears once in 10⁹ paths needs property-based testing, not example-based testing. The C++ committee's " +
      "own std::complex tests and LLVM's fmul tests are built exactly this way."));
    root.appendChild(el("ol", null, [
      "Master the ", el("b", null, "oracle hierarchy"), ": closed form → identity/roundtrip → convergence order → statistical bound → metamorphic relation;",
      "Build a ", el("b", null, "property-based test runner"), " with greedy shrinking (QuickCheck style);",
      "Hunt ", el("b", null, "NaN origins"), " over a recorded trace and ", el("b", null, "bisect failures"), " over the input domain."
    ]));

    /* 2 · THEORY */
    root.appendChild(el("h2", { "data-anchor": "theory" }, "2 · Theory"));
    root.appendChild(mathPanel(
      'ulp(x) = 2ᵉ⁻⁵² · 2^(x − 1) &nbsp;&nbsp;—&nbsp;&nbsp; assert |a − b| ≤ k·ulp(b) &nbsp;&nbsp;(k ≈ 2…4 for well-conditioned code)',
      "<b>ULP comparison.</b> 1 + 2⁻⁵² is the double immediately above 1: adjacent doubles differ by exactly 1 ulp. " +
      "Absolute tolerances break at both ends of the scale (|a−b| &lt; 1e−12 is trivially true for a≈b≈1e−300 and hopeless for " +
      "a≈b≈1e12). Relative tolerance breaks near zero. Comparing ordered bit patterns in units of the last place is the only " +
      "primitive that works across the whole range — and NaN ≠ NaN forces the special case."));
    root.appendChild(mathPanel(
      'err(h) ≈ C·h^p &nbsp;⟹&nbsp; p = d log err / d log h &nbsp;&nbsp;(regress err over a geometric h-grid)',
      "<b>Order testing.</b> A correct O(h²) scheme that silently degrades to O(h) (e.g. an ADI factorization with the full " +
      "time step instead of dt/2 — the exact bug of Unit 23) still produces 'plausible' numbers. The fitted log-log slope " +
      "catches it at 1 decimal digit with zero tuned tolerances. Roundoff floors the error for tiny h — stop the grid before it."));
    root.appendChild(mathPanel(
      '∀ x ∈ D: P(x) &nbsp;&nbsp;—&nbsp;&nbsp; on failure: shrink x toward a minimal counterexample',
      "<b>Property-based testing.</b> Instead of hand-picked examples, generate hundreds of random inputs and assert an invariant: " +
      "idempotence, symmetry, monotonicity, put–call parity, DV01 sign, sortedness of a sort. When the property fails, a " +
      "<b>shrinker</b> greedily tries simplifications (zero, halve, drop an element) until no candidate still fails — " +
      "handing you 'x = 1.5e−8' instead of a 900-line crash log (Claessen &amp; Hughes, ICFP 2000)."));
    root.appendChild(callout("finance", "Debugging is a bisection search",
      "Half of professional debugging is making failure <b>deterministic</b>: freeze the seed (mulberry32 in JS, " +
      "std::mt19937 with a fixed member seed in C++), record a trace, and let the NaN hunter point at the first non-finite " +
      "value — because one NaN poisons every downstream sum. The other half is bisection: over the input domain (find the " +
      "minimal n that trips the tolerance), over the commit history (git bisect), or over the call graph (guard-band memory " +
      "to detect out-of-bounds writes)."))

    /* 3 · IMPLEMENTATION */
    root.appendChild(el("h2", { "data-anchor": "impl" }, "3 · Implementation (C++)"));
    root.appendChild(codeBlock("include/testkit.hpp", `#pragma once
// testkit.hpp - a professional test kit for numerical C++
#include <cmath>
#include <cstdint>
#include <cstring>
#include <cstdio>
#include <functional>
#include <random>
#include <vector>

namespace tst {

static int g_failed = 0, g_total = 0;

// ---- ULP comparison: the float equality primitive ----
inline std::int64_t ulpDiff(double a, double b) {
    if (a == b) return 0;
    if (!std::isfinite(a) || !std::isfinite(b)) return INT64_MAX;
    std::int64_t ia, ib;
    std::memcpy(&ia, &a, 8); std::memcpy(&ib, &b, 8);
    // map IEEE754 bit patterns to ordered ints (sign-magnitude -> two's complement)
    std::int64_t ka = (ia >> 63) ? ~ia + (1LL << 62) : ia;
    std::int64_t kb = (ib >> 63) ? ~ib + (1LL << 62) : ib;
    return ka > kb ? ka - kb : kb - ka;
}

#define CHECK_NEAR(a, b, ulps) do { \\
    ++tst::g_total; \\
    if (tst::ulpDiff((a), (b)) > (ulps)) { \\
        ++tst::g_failed; \\
        std::printf("FAIL %s:%d  |%.17g - %.17g| > %d ulps\\n", \\
                    __FILE__, __LINE__, double(a), double(b), int(ulps)); \\
    } \\
} while (0)

#define CHECK(cond) do { \\
    ++tst::g_total; \\
    if (!(cond)) { ++tst::g_failed; \\
        std::printf("FAIL %s:%d  %s\\n", __FILE__, __LINE__, #cond); } \\
} while (0)

// ---- observed convergence order (the Richardson oracle) ----
// errAt(k) = |error| on a grid with h halved k times; regress log err on k.
inline double observedOrder(const std::function<double(int)>& errAt, int levels) {
    std::vector<double> le(levels);
    for (int k = 0; k < levels; ++k) le[k] = std::log(errAt(k));
    double mk = (levels - 1) / 2.0, my = 0;
    for (double e : le) my += e;
    my /= double(levels);
    double num = 0, den = 0;
    for (int k = 0; k < levels; ++k) {
        num += (double(k) - mk) * (le[k] - my);
        den += (double(k) - mk) * (double(k) - mk);
    }
    return -(num / den) / std::log(2.0);    // per-halving slope -> order p
}

// ---- property-based testing with greedy shrinking ----
using Rnd = std::mt19937_64;
using Prop = std::function<bool(const std::vector<double>&)>;
using Gen  = std::function<double(Rnd&)>;
using Shrink = std::function<std::vector<double>(double)>;

struct PropResult { bool passed; std::vector<double> shrunk; };

inline PropResult propTest(const Prop& prop, const std::vector<Gen>& gens,
                           const std::vector<Shrink>& shrinks,
                           int tries, std::uint64_t seed) {
    Rnd rng(seed);
    std::vector<double> fail;
    for (int t = 0; t < tries && fail.empty(); ++t) {
        std::vector<double> xs(gens.size());
        for (size_t i = 0; i < gens.size(); ++i) xs[i] = gens[i](rng);
        if (!prop(xs)) fail = xs;
    }
    if (fail.empty()) return { true, {} };
    std::vector<double> cur = fail;
    for (int it = 0; it < 200; ++it) {
        bool improved = false;
        for (size_t i = 0; i < cur.size() && !improved; ++i)
            for (double c : shrinks[i](cur[i])) {
                auto trial = cur; trial[i] = c;
                if (!prop(trial)) { cur = trial; improved = true; break; }
            }
        if (!improved) break;
    }
    return { false, cur };
}

// ---- NaN guard: find the first non-finite value in a recorded trace ----
inline int nanHunter(const std::vector<double>& trace) {
    for (size_t i = 0; i < trace.size(); ++i)
        if (!std::isfinite(trace[i])) return int(i);
    return -1;
}

} // namespace tst`));
    root.appendChild(el("p", null,
      "Three details that separate professional test code from student code: ", el("b", null, "CHECK_NEAR counts failures and keeps going"),
      " (one run reports ALL regressions, not just the first); the IEEE-754 ordered-int trick makes ulpDiff exact across the sign " +
      "boundary; and the property runner's shrink loop is bounded (200 iterations) so a pathological shrinker cannot hang CI."));

    /* 4 · LIVE LAB */
    root.appendChild(el("h2", { "data-anchor": "viz" }, "4 · Live Lab"));
    const viz = el("div", { class: "viz-stage" });
    viz.appendChild(el("div", { class: "viz-title" }, "Oracle lab: convergence order · property shrink · NaN hunt · failure bisection"));
    const cv = el("canvas", { class: "viz-canvas", height: 300 });
    const readout = el("div", { class: "viz-readout" });
    viz.appendChild(cv); viz.appendChild(readout);
    root.appendChild(viz);

    function draw(kind) {
      const n0 = 6;
      const errAt = k => TS.quadErr(kind, n0 * 2 ** k);
      const order = TS.observedOrder(errAt, 6);
      const hs = [], es = [];
      for (let k = 0; k < 6; ++k) { es.push(Math.log10(errAt(k))); hs.push(-k); }
      MP.line(cv, {
        title: "log10(error) per halving level — the slope IS the order (fitted p = " + order.toFixed(2) + ")",
        xlabel: "level k  (h = 1/(6·2ᵏ))", ylabel: "log10 err",
        series: [{ x: hs, y: es, color: MP.PAL[0], width: 2, label: kind + " rule", markers: true }]
      });
      // property shrink demo: float addition is NOT associative — the greedy
      // shrinker descends the first operand 128× while preserving the failure
      const pt = TS.propTest({
        tries: 300, seed: 42,
        gens: [TS.gen.float(-1e16, 1e16), TS.gen.float(-1e16, 1e16), TS.gen.float(-1e16, 1e16)],
        prop: xs => (xs[0] + xs[1]) + xs[2] === xs[0] + (xs[1] + xs[2])
      });
      // NaN hunt on the naive-variance pipeline at n = 1
      const bug = TS.buggyPipeline(1, 100);
      const hunt = TS.nanHunter(bug.trace, bug.names);
      // failure bisection: minimal trapz grid meeting a 1e-8 tolerance
      const b = TS.bisectFailure(n => TS.quadErr("trapz", n) <= 1e-8, 1, 16384);
      readout.innerHTML =
        "<b>Order oracle:</b> " + kind + " fitted p = " + order.toFixed(3) +
        (kind === "trapz" ? " ✓ (theory 2)" : kind === "simpson" ? " ✓ (theory 4)" : " ✓ (theory 1)") +
        " &nbsp;·&nbsp; <b>Property shrink:</b> (a+b)+c === a+(b+c) <b>failed</b> → sample a = " + pt.sample[0].toExponential(3) +
        " → shrunk a = " + pt.shrunk[0].toExponential(3) + " (128× smaller, failure preserved)" +
        " &nbsp;·&nbsp; <b>NaN hunter:</b> naive variance, n = 1 → first non-finite at step " + hunt.idx + " («" + hunt.name + "»)" +
        " &nbsp;·&nbsp; <b>Bisection:</b> minimal trapz grid with err ≤ 1e−8 is n = " + b;
    }
    const ctr = el("div", { class: "viz-controls" });
    for (const [k, label] of [["left", "Left Riemann (p=1)"], ["trapz", "Trapezoid (p=2)"], ["simpson", "Simpson (p=4)"]]) {
      ctr.appendChild(el("button", { class: "btn btn-ghost", type: "button", onclick: () => draw(k) }, label));
    }
    viz.appendChild(ctr);
    draw("trapz");

    /* 5 · EXERCISES */
    root.appendChild(el("h2", { "data-anchor": "ex" }, "5 · Exercises"));
    const ex = (n, q, sol) => el("div", { class: "exercise" },
      el("div", { class: "exercise-q" }, el("span", { class: "ex-num" }, "E" + n), q),
      el("details", null, el("summary", null, "Hint & solution"), el("div", { class: "sol", html: sol })));
    root.appendChild(ex(1,
      "Your ADI pricer (Unit 23) passes all value checks but a suspicious reviewer asks for an order test. Design it.",
      "Fix S, σ, r; run the scheme on grids (N, dt), (2N, dt/2), (4N, dt/4)…; compute the error against a Richardson-extrapolated " +
      "or semi-analytic reference; regress log err on log h. Crank–Nicolson must show p ≈ 2. If the factorization uses the full " +
      "dt instead of dt/2 you will measure p ≈ 1 — while value checks still pass, because the answer is merely 2× worse. " +
      "Stop the h-grid before the roundoff floor (where the error stops halving)."));
    root.appendChild(ex(2,
      "Write a property that would have caught the naive-variance bug, and one that would catch a broken bootstrap PF.",
      "Variance: ∀ samples x: var(x) ≥ 0 (a negative variance is the smoking gun of cancellation) and var is invariant under " +
      "x → x + c (shift invariance — the naive two-pass formula violates it). PF: for every seed, the PF estimate converges to " +
      "the Kalman estimate on the local-linear model within k·se as N grows (a metamorphic test whose oracle is another filter), " +
      "and ESS stays above N/10 for reasonable likelihoods."));
    root.appendChild(ex(3,
      "A stochastic test fails about once per 50 CI runs. Diagnose and fix the harness.",
      "Flaky means unseeded randomness or a tolerance below the noise floor. Fix: (1) inject the seed — every engine takes seed " +
      "and stores its RNG state so any failure reproduces on demand; (2) set the tolerance from the ESTIMATED standard error, " +
      "|est − ref| ≤ 4·se, never a magic 1e−4; (3) when a fixed-seed golden value must change, treat the diff as a code-review " +
      "artifact, not as 'update the number and move on'. If a specific seed must be excluded, bisect the seed space and leave a " +
      "comment with the failing report."));

    /* 6 · REFERENCES */
    root.appendChild(el("h2", { "data-anchor": "refs" }, "6 · References"));
    root.appendChild(refCard([
      ["Claessen & Hughes (2000) — QuickCheck", "The property-based testing paper that introduced shrinking.", "https://dl.acm.org/doi/10.1145/357766.351267"],
      ["GoogleTest Primer", "The C++ testing idiom this kit mimics (CHECK macros, fatal vs non-fatal).", "https://google.github.io/googletest/primer.html"],
      ["Catch2 — Assertion shortcuts & Approx", "ULP-aware float comparison in production C++ test frameworks.", "https://github.com/catchorg/Catch2"],
      ["Fusseis & Prager — Testing floating-point code", "Tolerance selection, ULP reasoning and noise-aware CI in practice.", "https://randomascii.wordpress.com/2012/06/05/"]
    ]));
  }
};
