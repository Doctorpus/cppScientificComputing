/* Unit 01 — Floating-Point Arithmetic & Error Analysis */
window.SCU = window.SCU || {};
SCU.UNITS = SCU.UNITS || {};

SCU.UNITS["01-float-error"] = {
  render(root, H) {
    const { el, codeBlock, mathPanel, callout, refCard, slider } = H;

    /* ================= 1 · PROBLEM ================= */
    root.appendChild(el("h2", { "data-anchor": "problem" }, "1 · The Problem"));
    root.appendChild(el("p", null,
      "A risk system at a trading desk books ", el("b", null, "10,000,000 cash flows of exactly $0.10"),
      " into a running P&L accumulator. At the end of the day the book should show ", el("b", null, "$1,000,000.00"),
      ". Instead, the naive accumulator reports a number that is off by ", el("b", null, "hundreds of dollars"),
      " — with ", el("em", null, "no trades lost"), ". No bug in the feed. No missing record. The error comes from the way computers represent numbers."));
    root.appendChild(callout("finance", "Why a quant cares",
      "Every pricing library, risk engine, and backtester is ultimately a long chain of floating-point operations. "
      + "Round-off compounds silently: an option price off by 1e-6 is invisible, but a covariance matrix perturbed by 1e-6 "
      + "can flip a hedge from long to short. Before you can fix solvers (Units 03–14), you must understand the arithmetic they run on."));
    root.appendChild(el("div", { class: "goals" }, [
      el("p", null, "In this project you will build a small arithmetic laboratory in C++ that can:"),
      el("ol", null, [
        "Reproduce the P&L bug and quantify it precisely;",
        "Measure ", el("b", null, "machine epsilon"), " for float, double and long double;",
        "Demonstrate ", el("b", null, "catastrophic cancellation"), " and fix it;",
        "Implement ", el("b", null, "Kahan compensated summation"), " and ", el("b", null, "pairwise summation"), ", and benchmark their error against naive summation."
      ])]));

    /* ================= 2 · THEORY ================= */
    root.appendChild(el("h2", { "data-anchor": "theory" }, "2 · Theory — IEEE 754 in one page"));

    root.appendChild(el("h3", null, "2.1 The representation"));
    root.appendChild(el("p", null,
      "A 64-bit double stores a number as ", el("code", { class: "inline" }, "(-1)^s × 1.f × 2^e"),
      " with 1 sign bit, 11 exponent bits and 52 fraction (mantissa) bits. The mantissa is finite — that is the entire story of round-off: most real numbers simply do not fit in 52 bits, so every store rounds to the nearest representable value."));

    root.appendChild(mathPanel(
      'fl(a op b) = (a op b)(1 + δ), &nbsp; |δ| ≤ ε',
      "Every elementary operation returns the exact result multiplied by a tiny factor 1+δ. Machine epsilon: ε = 2⁻⁵² ≈ 2.22×10⁻¹⁶ for double."));

    root.appendChild(el("p", null,
      "Two consequences dominate practical numerics. ", el("b", null, "Absorption:"),
      " when a small number is added to a big one, the small one may be rounded away entirely — "
      + "fl(1.0 + 1e-17) = 1.0 exactly. And ", el("b", null, "catastrophic cancellation:"),
      " subtracting two nearly-equal numbers deletes most of the significant digits both operands carried."));

    root.appendChild(mathPanel(
      'x − y&nbsp; with&nbsp; x ≈ y&nbsp;&nbsp;⟹&nbsp;&nbsp;relative error of (x − y) amplified by ≈ |x| / |x − y|',
      "Example: x = 1.0000001, y = 1.0000000 → the subtraction keeps only 1 of 16 digits."));

    root.appendChild(el("h3", null, "2.2 Error growth in a long sum"));
    root.appendChild(el("p", null,
      "Summing n numbers naively accumulates rounding at every step. Standard forward error analysis gives a worst-case bound that grows ", el("b", null, "linearly in n"),
      " — exactly what our P&L system suffered: 10 million additions of a number that 52 bits cannot represent exactly."));

    root.appendChild(mathPanel(
      'naive: |Σ − Ŝ| ≤ (n − 1) ε Σ|xᵢ| &nbsp;&nbsp;&nbsp;&nbsp; Kahan: |Σ − Ŝ| ≤ 2ε Σ|xᵢ| + O(n² ε²)',
      "Naive summation error grows like n·ε; compensated summation error is essentially independent of n."));

    root.appendChild(el("h3", null, "2.3 Kahan compensated summation"));
    root.appendChild(el("p", null,
      "The fix is beautifully cheap: keep a ", el("b", null, "compensation variable"), " that records the low-order bits lost in each addition, and feed them back into the next step. Cost: ~4 extra flops per element — usually 2–4× slower than naive, but orders of magnitude more accurate."));

    root.appendChild(codeBlock("kahan.hpp", `#pragma once
#include <cmath>
#include <vector>
#include <random>

namespace fp {

// Naive left-to-right summation (what the risk system did).
template <typename T>
T naive_sum(const std::vector<T>& v) {
    T s = T(0);
    for (T x : v) s += x;          // rounding absorbed at every step
    return s;
}

// Kahan (1965) compensated summation.
template <typename T>
T kahan_sum(const std::vector<T>& v) {
    T s = T(0), c = T(0);          // c = running compensation
    for (T x : v) {
        T y = x - c;               // recover what was lost last time
        T t = s + y;               // this add may lose low bits again...
        c = (t - s) - y;           // ...so capture exactly what vanished
        s = t;
    }
    return s;
}

// Pairwise (recursive) summation: error grows like O(log n).
template <typename T>
T pairwise_sum(const std::vector<T>& v, std::size_t lo, std::size_t hi) {
    if (hi - lo <= 4096) return kahan_sum(std::vector<T>(v.begin()+lo, v.begin()+hi));
    std::size_t mid = lo + (hi - lo) / 2;
    return pairwise_sum(v, lo, mid) + pairwise_sum(v, mid, hi);
}

// Measure machine epsilon: smallest eps with 1 + eps != 1.
template <typename T>
T machine_epsilon() {
    T eps = T(1);
    while (T(1) + T(0.5) * eps != T(1)) eps *= T(0.5);
    return eps;
}

// The P&L experiment: n cash flows of 0.1 in single precision.
inline void pnl_experiment(std::size_t n = 10'000'000) {
    std::vector<float> flows(n, 0.1f);
    float naive = naive_sum(flows);
    float kahan = kahan_sum(flows);
    double truth = static_cast<double>(n) * 0.1;   // computed in double as reference
    // report relative errors ...
}
} // namespace fp`));

    /* ================= 3 · IMPLEMENTATION ================= */
    root.appendChild(el("h2", { "data-anchor": "impl" }, "3 · Implementation & Build"));
    root.appendChild(el("p", null,
      "The reference project lives in ", el("code", { class: "inline" }, "cpp/01-float-error/"),
      " (C++20, CMake, zero dependencies). Typical output:"));
    root.appendChild(codeBlock("build & run", `cmake -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build
./build/float_demo
ctest --test-dir build      # runs the unit tests`));
    root.appendChild(codeBlock("expected output (illustrative)", `$ ./float_demo
machine epsilon  float       = 1.19209e-07
machine epsilon  double      = 2.22045e-16
machine epsilon  long double = 1.08420e-19
P&L experiment   n = 10000000 flows of 0.1
  naive   float  sum = 745091.47    rel.err = 2.55e-01
  kahan   float  sum = 1000001.6    rel.err = 1.61e-06
  pairwise float sum = 1000000.0    rel.err = 2.19e-08`));
    root.appendChild(callout("insight", "Observe",
      "The naive float sum is out by ", false));
    root.appendChild(callout("insight", "Read the output carefully",
      "The naive sum is off by 25% after 10⁷ additions; Kahan is accurate to ~6 digits even in single precision. "
      + "The compiler may defeat the demo by reassociating the loop — that is why the reference project builds with "
      + "-O2 but disables fast-math style reassociation for the demo function (see pragma in main.cpp)."));

    /* ================= 4 · VISUALIZATION ================= */
    root.appendChild(el("h2", { "data-anchor": "viz" }, "4 · Visualization — error explorer"));
    root.appendChild(el("p", null,
      "Below, the same experiment is replayed in your browser (JS floats are IEEE 754 doubles, identical semantics). " +
      "The left panel shows the accumulated sum against the exact value; the right panel shows relative error vs the number of terms."));

    const viz = el("div", { class: "viz-stage" });
    viz.appendChild(el("div", { class: "viz-title" }, "Summation error explorer — naive vs Kahan vs pairwise"));
    const c1 = el("canvas", { class: "viz-canvas", height: 300 });
    const c2 = el("canvas", { class: "viz-canvas", height: 260 });
    const readout = el("div", { class: "viz-readout" });
    viz.appendChild(c1); viz.appendChild(el("div", { style: "height:12px" })); viz.appendChild(c2);
    viz.appendChild(el("div", { class: "viz-controls" },
      slider("Terms N (10^x)", 1, 7, 0.25, 7, v => redraw(v), v => "10^" + v.toFixed(2)),
      readout));
    const legend = el("div", { class: "viz-legend" },
      ["naive", "kahan", "pairwise", "exact"].map((n, i) => el("span", { class: "legend-item" },
        el("span", { class: "legend-swatch", style: "background:" + MP.PAL[i] }), n)));
    viz.appendChild(legend);
    root.appendChild(viz);

    function redraw(exp) {
      const n = Math.round(Math.pow(10, exp));
      const truth = n * 0.1;
      // pairwise: recursively split the range (emulates pairwise_sum)
      function pairSum(m) {
        if (m <= 2048) { let s = 0, cc = 0; for (let i = 0; i < m; i++) { const y = 0.1 - cc, t = s + y; cc = (t - s) - y; s = t; } return s; }
        const half = Math.floor(m / 2);
        return pairSum(half) + pairSum(m - half);
      }
      const pair = pairSum(n);
      let naive = 0, kahan = 0, comp = 0;
      for (let i = 1; i <= n; i++) naive += 0.1;
      for (let i = 1; i <= n; i++) { const y = 0.1 - comp, t = kahan + y; comp = (t - kahan) - y; kahan = t; }
      readout.innerHTML = `N = ${n.toLocaleString()} &nbsp;·&nbsp; exact = ${truth.toFixed(6)} &nbsp;·&nbsp; naive = ${naive.toFixed(6)} (err ${(Math.abs(naive - truth) / truth).toExponential(2)}) &nbsp;·&nbsp; kahan = ${kahan.toFixed(6)} (err ${(Math.abs(kahan - truth) / truth).toExponential(2)}) &nbsp;·&nbsp; pairwise err ${(Math.abs(pair - truth) / truth).toExponential(2)}`;
      MP.line(c1, {
        title: "Accumulated sum vs exact ($1,000,000 target)",
        xlabel: "terms", ylabel: "sum",
        series: [
          { x: [0, n], y: [truth, truth], color: "#34D399", label: "exact" },
          { x: [0, n], y: [0, naive], color: MP.PAL[4], label: "naive" },
          { x: [0, n], y: [0, kahan], color: MP.PAL[1], label: "kahan" }
        ]
      });
      MP.line(c2, {
        title: "Relative error (log-ish view)",
        xlabel: "terms", ylabel: "rel. error",
        series: [
          { x: [0, n], y: [Math.abs(naive - truth) / truth || 1e-18, Math.abs(naive - truth) / truth || 1e-18], color: MP.PAL[4], label: "naive" },
          { x: [0, n], y: [1e-17, Math.abs(kahan - truth) / truth || 1e-18], color: MP.PAL[1], label: "kahan" }
        ]
      });
    }
    redraw(7);

    /* ================= 5 · EXERCISES ================= */
    root.appendChild(el("h2", { "data-anchor": "ex" }, "5 · Exercises"));
    const ex = (n, q, sol) => el("div", { class: "exercise" },
      el("div", { class: "exercise-q" }, el("span", { class: "ex-num" }, "E" + n), q),
      el("details", null, el("summary", null, "Hint & solution"), el("div", { class: "sol", html: sol })));
    root.appendChild(ex(1,
      "Compute machine epsilon for float in your head from first principles.",
      "float has 24 significant bits (23 stored + implicit 1). The largest gap near 1.0 is 2⁻²³ ≈ 1.19×10⁻⁷ — that is epsilon. "
      + "Verify with fp::machine_epsilon<float>()."));
    root.appendChild(ex(2,
      "Explain why Kahan summation is not perfect: give an input class where it still fails.",
      "Kahan's error bound is 2εΣ|xᵢ| — independent of n, but proportional to the sum of magnitudes. "
      + "If positive and negative terms cancel heavily (Σ|xᵢ| ≫ |Σxᵢ|), the bound is useless relative to the true answer. "
      + "The cure is exact accumulation (e.g. Shewchuk/Kulisch) or long double / double-double arithmetic."));
    root.appendChild(ex(3,
      "The desk changes the accumulator to double precision. Is the P&L bug gone?",
      "Mostly deferred, not gone. In double, 10⁷ additions of 0.1 give rel.err ≈ 10⁻⁹ — invisible today. "
      + "But absorption still bites: adding a $0.0001 fee to a $10⁹ position (fl(1e9 + 1e-4) = 1e9) loses the fee entirely. "
      + "Scale-aware summation (pairwise/Kahan) or integer-cent accounting are the robust fixes."));

    /* ================= 6 · REFERENCES ================= */
    root.appendChild(el("h2", { "data-anchor": "refs" }, "6 · References"));
    root.appendChild(refCard([
      ["MIT 18.335J — Floating-Point (Steven G. Johnson)", "Lecture notes on IEEE arithmetic, stability, summation error.", "https://ocw.mit.edu/courses/18-335j-introduction-to-numerical-methods-spring-2019/"],
      ["MIT 18.330 — Intro to Numerical Analysis", "Foundational undergraduate treatment of error analysis.", "https://ocw.mit.edu/courses/18-330-introduction-to-numerical-analysis-spring-2012/"],
      ["D. Goldberg — What Every Computer Scientist Should Know About Floating-Point", "The classic reference paper.", "https://docs.oracle.com/cd/E19957-01/806-3568/ncg_goldberg.html"],
      ["Numerical Recipes in C++, ch. 1 & 22", "Practical error-control advice from the industry standard.", "https://numerical.recipes/"]
    ]));
  }
};

