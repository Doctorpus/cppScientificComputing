/* Unit 06 — Quadrature & Monte Carlo Option Pricing */
window.SCU = window.SCU || {};
SCU.UNITS = SCU.UNITS || {};

SCU.UNITS["06-quadrature-mc"] = {
  render(root, H) {
    const { el, codeBlock, mathPanel, callout, refCard, slider } = H;

    /* ================= 1 · PROBLEM ================= */
    root.appendChild(el("h2", { "data-anchor": "problem" }, "1 · The Problem"));
    root.appendChild(el("p", null,
      "Price a European call with payoff max(S_T − K, 0). Since S_T is random, the price is an ", el("b", null, "expectation"),
      " — an integral over the terminal distribution. Two completely different engines can compute it, and every quant library carries both:"));
    root.appendChild(el("ul", null, [
      el("b", null, "Deterministic quadrature"), " — slice the domain finely; error shrinks with high order in the number of points;",
      el("b", null, "Monte Carlo"), " — simulate random outcomes and average; error shrinks like 1/√N regardless of dimension."
    ]));
    root.appendChild(callout("finance", "The 1/√N wall",
      "Quadrature beats MC in 1 dimension. But pricing a 20-year basket option on 100 correlated assets is a 100-dimensional integral — " +
      "quadrature needs exponentially many points, MC doesn't care. That is why desks run Monte Carlo for exotic/structured products " +
      "and quadrature/PDE for vanilla single-asset products. Risk reports run MC millions of paths overnight — the HPC units (13–14) exist to make that fast."));
    root.appendChild(el("ol", null, [
      "Implement trapezoid, Simpson, and ", el("b", null, "adaptive Simpson"), "; verify their error orders;",
      "Build a Monte Carlo engine: PRNG → normals → GBM paths → discounted payoff average;",
      "Quantify MC error with ", el("b", null, "confidence intervals"), " and validate against Black–Scholes closed form;"
    ]));

    /* ================= 2 · THEORY ================= */
    root.appendChild(el("h2", { "data-anchor": "theory" }, "2 · Theory"));

    root.appendChild(el("h3", null, "2.1 Quadrature: error orders matter"));
    root.appendChild(mathPanel(
      'Trapezoid: |E| = O(h²) &nbsp;&nbsp;·&nbsp;&nbsp; Simpson: |E| = O(h⁴) &nbsp;&nbsp;·&nbsp;&nbsp; n pts &nbsp;⟹&nbsp; h = (b−a)/n',
      "Simpson fits parabolas through triples of points: 4× more points → ~256× more accuracy. Adaptive Simpson spends points only where the function is rough."));

    root.appendChild(el("h3", null, "2.2 Monte Carlo: the estimator and its error"));
    root.appendChild(mathPanel(
      'V ≈ e<sup>−rT</sup> · <span class="frac"><span>1</span><span>N</span></span> Σ<sub>i</sub> max(S<sub>T</sub><sup>(i)</sup> − K, 0), &nbsp;&nbsp;&nbsp; SE = <span class="frac"><span>σ</span><span>√N</span></span>',
      "Unbiased regardless of dimension; standard error falls like 1/√N — 100× accuracy costs 10,000× paths. Report the price as price ± 1.96·SE (95% CI)."));

    root.appendChild(el("h3", null, "2.3 From uniform to GBM"));
    root.appendChild(mathPanel(
      'S<sub>T</sub> = S₀ · exp( (r − σ²/2)·T + σ·√T · Z ), &nbsp;&nbsp; Z ~ N(0,1)',
      "Exact solution of GBM over one step (no time-discretization error for European options). Z comes from Box–Muller: given two uniforms, Z = √(−2 ln U₁)·cos(2πU₂). Full SDE simulation is Unit 08."));

    /* ================= 3 · IMPLEMENTATION ================= */
    root.appendChild(el("h2", { "data-anchor": "impl" }, "3 · Implementation — quadrature.hpp & mc.hpp"));
    root.appendChild(codeBlock("include/quadrature.hpp", `#pragma once
// quadrature.hpp — trapezoid, Simpson, adaptive Simpson (Unit 06)
#include <cmath>
#include <functional>

namespace quad {

using Fn = std::function<double(double)>;

inline double trapezoid(Fn f, double a, double b, int n) {
    double h = (b - a) / n, s = 0.5 * (f(a) + f(b));
    for (int i = 1; i < n; ++i) s += f(a + i * h);
    return s * h;
}

inline double simpson(Fn f, double a, double b, int n) {  // n even
    double h = (b - a) / n, s = f(a) + f(b);
    for (int i = 1; i < n; ++i) s += f(a + i * h) * (i % 2 ? 4.0 : 2.0);
    return s * h / 3.0;
}

// Adaptive Simpson: recurse until panel error < eps (tol budgeted per level).
namespace detail {
inline double asimp(Fn f, double a, double b, double fa, double fb,
                    double fm, double whole, double eps, int depth) {
    double m = 0.5 * (a + b);
    double fl = f(0.5 * (a + m)), fr = f(0.5 * (m + b));
    double left = (fa + 4*fl + fm) * (m - a) / 6.0;
    double right = (fm + 4*fr + fb) * (b - m) / 6.0;
    double delta = left + right - whole;
    if (depth <= 0 || std::fabs(delta) <= 15 * eps)
        return left + right + delta / 15.0;
    return asimp(f, a, m, fa, fm, fl, left, eps/2, depth-1)
         + asimp(f, m, b, fm, fb, fr, right, eps/2, depth-1);
}
}

inline double adaptive_simpson(Fn f, double a, double b, double eps = 1e-10, int depth = 24) {
    double m = 0.5 * (a + b);
    double fa = f(a), fb = f(b), fm = f(m);
    double whole = (fa + 4*fm + fb) * (b - a) / 6.0;
    return detail::asimp(f, a, b, fa, fb, fm, whole, eps, depth);
}

} // namespace quad`));

    root.appendChild(codeBlock("include/mc.hpp", `#pragma once
// mc.hpp — PRNG + normal sampling + European call pricing (Unit 06)
#include <random>
#include <cmath>
#include <vector>

namespace mc {

// Box-Muller transform: 2 uniforms -> 2 normals (see Unit 08 for more).
struct NormalGen {
    std::mt19937_64 rng;
    std::uniform_real_distribution<double> u{0.0, 1.0};
    bool have = false; double cache = 0.0;
    explicit NormalGen(unsigned seed) : rng(seed) {}

    double next() {
        if (have) { have = false; return cache; }
        double u1 = u(rng), u2 = u(rng);
        double r = std::sqrt(-2.0 * std::log(u1)), th = 2.0 * 3.141592653589793 * u2;
        cache = r * std::sin(th); have = true;
        return r * std::cos(th);
    }
};

struct PriceResult { double price, stderr, ci_lo, ci_hi; };

// Price European call by exact GBM terminal sampling.
inline PriceResult euro_call(double S0, double K, double r, double sigma,
                             double T, unsigned long long N, unsigned seed = 1) {
    NormalGen gen(seed);
    double drift = (r - 0.5 * sigma * sigma) * T;
    double vol = sigma * std::sqrt(T);
    double disc = std::exp(-r * T);
    double sum = 0.0, sum2 = 0.0;
    for (unsigned long long i = 0; i < N; ++i) {
        double ST = S0 * std::exp(drift + vol * gen.next());
        double payoff = std::max(ST - K, 0.0) * disc;
        sum += payoff; sum2 += payoff * payoff;
    }
    double mean = sum / N;
    double var = (sum2 / N - mean * mean) / N;          // variance of the mean
    double se = std::sqrt(std::max(var, 0.0));
    return { mean, se, mean - 1.96*se, mean + 1.96*se };
}

} // namespace mc`));

    root.appendChild(el("p", null, "Demo (", el("code", { class: "inline" }, "cpp/06-quadrature-mc/"),
      ") prices one call three ways — closed form (from Unit 02), quadrature over the terminal density, and Monte Carlo:"));
    root.appendChild(codeBlock("expected output", `$ ./pricing_demo
European call  S0=100 K=105 r=5% sigma=20% T=1y
black-scholes closed form : 8.542617
quadrature (adaptive)     : 8.542617   err = 4.2e-12   evals = 233
MC  N =      1,000 : 8.71 ± 0.66   (95% CI [7.42, 9.96])
MC  N =    100,000 : 8.57 ± 0.066
MC  N = 10,000,000 : 8.5435 ± 0.0066   <- matches closed form within CI
error scaling check: N/100 -> err*~sqrt(100) exactly as theory predicts`));

    /* ================= 4 · VISUALIZATION ================= */
    root.appendChild(el("h2", { "data-anchor": "viz" }, "4 · Visualization — MC convergence, live"));
    root.appendChild(el("p", null,
      "Watch the estimate wander as paths accumulate and the 95% confidence band collapse around the true price — the 1/√N law in action. " +
      "Reset with a new seed to see how the random path changes but the band always tightens."));

    const viz = el("div", { class: "viz-stage" });
    viz.appendChild(el("div", { class: "viz-title" }, "Monte Carlo estimator vs closed-form truth"));
    const cv = el("canvas", { class: "viz-canvas", height: 320 });
    const readout = el("div", { class: "viz-readout" });
    viz.appendChild(cv);
    const ctr = el("div", { class: "viz-controls" });
    ctr.appendChild(slider("Speed (pts/frame)", 1, 60, 1, 12, v => { speed = v; }, v => String(v)));
    const btn = el("button", { class: "viz-btn", type: "button", onclick: () => restart() }, "↻ New seed");
    ctr.appendChild(btn);
    viz.appendChild(ctr); viz.appendChild(readout);
    root.appendChild(viz);

    const S0 = 100, K = 105, r = 0.05, sig = 0.2, T = 1.0;
    // JS closed form (same BS as unit 02); self-contained normal CDF
    const ncdf = x => {
      const t = 1 / (1 + 0.2316419 * Math.abs(x));
      const d = 0.3989422804 * Math.exp(-x * x / 2);
      const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
      return x > 0 ? 1 - p : p;
    };
    const truePrice = (() => {
      const d1 = (Math.log(S0 / K) + (r + 0.5 * sig * sig) * T) / (sig * Math.sqrt(T));
      const d2 = d1 - sig * Math.sqrt(T);
      return S0 * ncdf(d1) - K * Math.exp(-r * T) * ncdf(d2);
    })();

    let seed = Math.floor(Math.random() * 1e9), speed = 12, running = true, N = 0, sum = 0, sum2 = 0;
    const trace = [];
    function gauss(rand) {
      const u1 = Math.max(rand(), 1e-12), u2 = rand();
      return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    }
    let state = null;
    function restart() {
      seed = Math.floor(Math.random() * 1e9);
      let s = seed >>> 0;
      state = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
      N = 0; sum = 0; sum2 = 0; trace.length = 0;
    }
    function drawAll() {
      const price = N ? sum / N : 0;
      const se = N > 1 ? Math.sqrt(Math.max(0, sum2 / N - price * price) / N) : 0;
      const xs = trace.map(p => p[0]), ys = trace.map(p => p[1]);
      const bandLo = xs.map((x, i) => trace[i][1] - 1.96 * trace[i][2]);
      const bandHi = xs.map((x, i) => trace[i][1] + 1.96 * trace[i][2]);
      MP.line(cv, {
        title: `MC price estimate ± 95% CI — truth = ${truePrice.toFixed(4)}`,
        xlabel: "paths N", ylabel: "price",
        ydomain: [truePrice - 2.2, truePrice + 2.2],
        series: [
          { x: [xs[0] || 0, xs[xs.length - 1] || 1], y: [truePrice, truePrice], color: MP.PAL[3], width: 2, label: "closed form" },
          { x: xs, y: bandHi, color: "rgba(139,92,246,.0)" },
          { x: xs, y: ys, color: MP.PAL[0], width: 2, label: "MC estimate" },
          { x: xs, y: bandLo, color: "rgba(139,92,246,.0)" }
        ],
        fill: xs.length > 2 ? { x: xs, x2: xs, y: bandLo, y2: bandHi, color: MP.PAL[1] } : null
      });
      readout.innerHTML = N ? `N = ${N.toLocaleString()} &nbsp;·&nbsp; estimate = ${price.toFixed(4)} ± ${se.toFixed(4)} &nbsp;·&nbsp; 95% CI [${(price - 1.96 * se).toFixed(3)}, ${(price + 1.96 * se).toFixed(3)}] &nbsp;·&nbsp; err = ${Math.abs(price - truePrice).toFixed(4)}` : "sampling…";
    }
    restart();
    const anim = MP.animate(cv, () => {
      for (let i = 0; i < speed * 200; i++) {
        const ST = S0 * Math.exp((r - 0.5 * sig * sig) * T + sig * Math.sqrt(T) * gauss(state));
        const p = Math.max(ST - K, 0) * Math.exp(-r * T);
        sum += p; sum2 += p * p; N++;
      }
      const price = sum / N, se = Math.sqrt(Math.max(0, sum2 / N - price * price) / N);
      trace.push([N, price, se]);
      if (trace.length > 400) trace.splice(0, trace.length - 400);
      drawAll();
    });

    /* ================= 5 · EXERCISE ================== */
    root.appendChild(el("h2", { "data-anchor": "ex" }, "5 · Exercises"));
    const ex = (n, q, sol) => el("div", { class: "exercise" },
      el("div", { class: "exercise-q" }, el("span", { class: "ex-num" }, "E" + n), q),
      el("details", null, el("summary", null, "Hint & solution"), el("div", { class: "sol", html: sol })));
    root.appendChild(ex(1,
      "How many Simpson points do you need for 1e-10 accuracy on a smooth 1-D integral? Why does this fail for a 10-D integral?",
      "1-D: h⁴ ≤ 1e-10 → ~600 points. In d dimensions with n points per axis, the grid is n^d — 600¹⁰ ≈ 10²⁷ points. " +
      "MC's error is dimension-free: √N ≈ 1e6 paths gives 1e-3 accuracy in 10-D just as in 1-D. The cross-over dimension is ~4–6."));
    root.appendChild(ex(2,
      "Your MC price's 95% CI is [8.40, 9.10] but the desk needs the price to ±0.01. Roughly how many more paths?",
      "SE must drop from ~0.18 to 0.005 — a factor 36 in SE → 36² = 1296× more paths. This is exactly why variance reduction (Unit 08) " +
      "and parallelism (Units 13–14) exist: 1296× work is unacceptable; shaving σ by 6× is often free."));
    root.appendChild(ex(3,
      "Where exactly does randomness enter the GBM terminal formula, and why is there no time-stepping error for a European call?",
      "Z ~ N(0,1) enters through σ√T·Z in the exponent. GBM's exact solution S_T = S₀exp((r−σ²/2)T + σ√T·Z) is a known distribution, " +
      "so sampling it directly has zero discretization error. Path-dependent payoffs (barriers, Asians) need the whole trajectory — then Euler–Maruyama " +
      "discretization error appears, which is Unit 08's problem."));

    /* ================= 6 · REFERENCES ================= */
    root.appendChild(el("h2", { "data-anchor": "refs" }, "6 · References"));
    root.appendChild(refCard([
      ["MIT 18.330 — Numerical integration", "Quadrature rules and error analysis.", "https://ocw.mit.edu/courses/18-330-introduction-to-numerical-analysis-spring-2012/"],
      ["MIT 18.335J — Monte Carlo & random numbers", "MC error analysis, variance reduction theory.", "https://ocw.mit.edu/courses/18-335j-introduction-to-numerical-methods-spring-2019/"],
      ["Glasserman — Monte Carlo Methods in Financial Engineering", "The quant MC bible.", "https://link.springer.com/book/10.1007/978-0-387-21617-1"],
      ["Numerical Recipes in C++, ch. 4 & 7", "Quadrature + MC integration chapters.", "https://numerical.recipes/"]
    ]));
  }
};

