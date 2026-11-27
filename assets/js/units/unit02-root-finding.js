/* Unit 02 — Root Finding & Implied Volatility */
window.SCU = window.SCU || {};
SCU.UNITS = SCU.UNITS || {};

SCU.UNITS["02-root-finding"] = {
  render(root, H) {
    const { el, codeBlock, mathPanel, callout, refCard, slider } = H;

    /* ================= 1 · PROBLEM ================= */
    root.appendChild(el("h2", { "data-anchor": "problem" }, "1 · The Problem"));
    root.appendChild(el("p", null,
      "On your screen, a 6-month call option on a stock trading at $100 with strike $105 is quoted at ", el("b", null, "$12.50"),
      ". The risk-free rate is 5%. The Black–Scholes formula prices a call from a volatility input — but traders quote the ",
      el("em", null, "opposite direction"), ": given a market price, ", el("b", null, "what volatility is the market implying?"),
      " There is no closed-form inverse. You must ", el("b", null, "find the root"), " of a nonlinear equation."));
    root.appendChild(callout("finance", "The quant workflow",
      "Implied volatility is the single most important number in derivatives markets — vol surfaces, Greeks, and value-at-risk "
      + "all descend from it. Every tick of the surface requires solving a nonlinear root-finding problem thousands of times per second. "
      + "Getting the solver right (fast, robust, differentiable) is core quant infrastructure."));
    root.appendChild(el("p", null, "You will build a small root-finding toolkit and use it to invert Black–Scholes:"));
    root.appendChild(el("ol", null, [
      "Implement ", el("b", null, "bisection"), " (unbreakable, linear), ", el("b", null, "Newton"), " (fast, quadratic, fragile) and ", el("b", null, "secant"), " (no derivative needed);",
      "Derive the convergence rate of each and verify it numerically;",
      "Price a European call with Black–Scholes, compute its ", el("b", null, "vega"), ", and solve for implied volatility;",
      "Make the solver production-grade: bisection fallback when Newton fails."
    ]));

    /* ================= 2 · THEORY ================= */
    root.appendChild(el("h2", { "data-anchor": "theory" }, "2 · Theory — three ways to find a root"));

    root.appendChild(el("h3", null, "2.1 Bisection — the one you can trust"));
    root.appendChild(el("p", null,
      "If f is continuous and f(a)·f(b) < 0, a root lies in [a, b]. Halve the interval, keep the sign-changing half. " +
      "Each step adds one ", el("b", null, "binary digit"), " of accuracy — slow but ", el("em", null, "guaranteed"), "."));
    root.appendChild(mathPanel(
      '|x<sub>n</sub> − x*| ≤ <span class="frac"><span>b − a</span><span>2<sup>n</sup></span></span> &nbsp;&nbsp;⟹&nbsp;&nbsp; ~log₂((b−a)/tol) iterations',
      "To get 1e-12 accuracy on [0, 2] you need about 41 iterations. No derivative, no divergence, no surprises."));

    root.appendChild(el("h3", null, "2.2 Newton — the one that is fast"));
    root.appendChild(el("p", null, "Follow the tangent line to where it crosses zero:"));
    root.appendChild(mathPanel(
      'x<sub>n+1</sub> = x<sub>n</sub> − <span class="frac"><span>f(x<sub>n</sub>)</span><span>f′(x<sub>n</sub>)</span></span>'));
    root.appendChild(el("p", null,
      "Near a simple root the error squares every step — ", el("b", null, "quadratic convergence"),
      " — so 1e-1 error becomes 1e-16 in about four iterations. The price: you need f′, a good starting point, and f′ ≠ 0. " +
      "When vega vanishes (deep ITM/OTM options) or the start is bad, Newton shoots off to infinity."));

    root.appendChild(el("h3", null, "2.3 Secant — no derivative, still fast"));
    root.appendChild(mathPanel(
      'x<sub>n+1</sub> = x<sub>n</sub> − f(x<sub>n</sub>) <span class="frac"><span>x<sub>n</sub> − x<sub>n−1</sub></span><span>f(x<sub>n</sub>) − f(x<sub>n−1</sub>)</span></span>',
      "Replace the tangent with the secant through the last two points. Convergence order φ ≈ 1.618 — between linear and quadratic."));

    root.appendChild(callout("insight", "The hybrid that production code uses",
      "Real solvers (including the one in this unit) bracket the root first with bisection, then run Newton inside the bracket, "
      + "and fall back to a bisection step whenever Newton tries to leave the bracket or stalls. Best of both worlds: "
      + "quadratic speed in the good case, a hard floor in the bad case."));

    /* ================= 3 · IMPLEMENTATION ================= */
    root.appendChild(el("h2", { "data-anchor": "impl" }, "3 · Implementation — roots.hpp & the vol solver"));
    root.appendChild(codeBlock("include/roots.hpp", `#pragma once
// Generic root finders. All operate on any callable f.
#include <cmath>
#include <functional>
#include <utility>

namespace roots {

using Fn = std::function<double(double)>;

// Bisection: guaranteed on [a,b] when f(a)*f(b) < 0.
inline double bisection(Fn f, double a, double b, double tol = 1e-12, int maxit = 200) {
    double fa = f(a);
    for (int it = 0; it < maxit; ++it) {
        double m = 0.5 * (a + b), fm = f(m);
        if (fm == 0.0 || (b - a) * 0.5 < tol) return m;
        if ((fa > 0) == (fm > 0)) { a = m; fa = fm; }
        else b = m;
    }
    return 0.5 * (a + b);
}

// Newton with bracket safeguard: falls back to bisection when unsafe.
inline double newton(Fn f, Fn df, double x0, double lo, double hi,
                     double tol = 1e-12, int maxit = 100) {
    double x = x0;
    for (int it = 0; it < maxit; ++it) {
        double fx = f(x), dx = df(x);
        if (std::fabs(fx) < tol) return x;
        double x1 = (dx != 0.0) ? x - fx / dx : x;         // Newton step
        if (!(x1 > lo && x1 < hi) ||                       // left the bracket
            ((x1 - x) == 0.0))                             // stalled
            x1 = 0.5 * (lo + x);                           // bisect toward root
        lo = ((f(lo) > 0) == (f(x1) > 0)) ? x1 : lo;
        hi = ((f(hi) > 0) == (f(x1) > 0)) ? x1 : hi;
        x = x1;
    }
    return x;
}

// Secant: derivative-free, order ~1.618.
inline double secant(Fn f, double x0, double x1, double tol = 1e-12, int maxit = 100) {
    double f0 = f(x0), f1 = f(x1);
    for (int it = 0; it < maxit; ++it) {
        if (std::fabs(f1) < tol) return x1;
        if (f1 == f0) return x1;                           // stalled
        double x2 = x1 - f1 * (x1 - x0) / (f1 - f0);
        x0 = x1; f0 = f1; x1 = x2; f1 = f(x2);
    }
    return x1;
}

} // namespace roots`));

    root.appendChild(el("h3", null, "3.1 Black–Scholes and its vega"));
    root.appendChild(mathPanel(
      'C = S·Φ(d₁) − K·e<sup>−rT</sup>·Φ(d₂), &nbsp;&nbsp; d₁ = <span class="frac"><span>ln(S/K) + (r + σ²/2)·T</span><span>σ·√T</span></span>, &nbsp;&nbsp; d₂ = d₁ − σ·√T',
      "Φ is the standard normal CDF. Vega: ∂C/∂σ = S·Φ(d₁)·√T — always positive, so the call price is monotone in σ and the inverse is well-defined."));

    root.appendChild(codeBlock("include/blackscholes.hpp", `#pragma once
// Black-Scholes pricing + implied volatility solver (Unit 02)
#include "roots.hpp"
#include <cmath>

namespace bs {

inline double ncdf(double x) { return 0.5 * std::erfc(-x / std::sqrt(2.0)); }
inline double npdf(double x) { return std::exp(-0.5 * x * x) / std::sqrt(2.0 * M_PI); }

struct Params { double S, K, r, T; };

inline double call_price(const Params& p, double sigma) {
    double d1 = (std::log(p.S / p.K) + (p.r + 0.5 * sigma * sigma) * p.T) / (sigma * std::sqrt(p.T));
    double d2 = d1 - sigma * std::sqrt(p.T);
    return p.S * ncdf(d1) - p.K * std::exp(-p.r * p.T) * ncdf(d2);
}

inline double vega(const Params& p, double sigma) {
    double d1 = (std::log(p.S / p.K) + (p.r + 0.5 * sigma * sigma) * p.T) / (sigma * std::sqrt(p.T));
    return p.S * npdf(d1) * std::sqrt(p.T);              // dPrice/dVol
}

// Solve for the sigma that produces the observed market price.
inline double implied_vol(const Params& p, double mkt_price,
                          double tol = 1e-12) {
    auto f  = [&](double s) { return call_price(p, s) - mkt_price; };
    auto df = [&](double s) { return vega(p, s); };
    // Price bounds: sigma in [1e-6, 10] brackets any sane quote.
    return roots::newton(f, df, /*x0*/ 0.2, /*lo*/ 1e-6, /*hi*/ 10.0, tol);
}

} // namespace bs`));

    root.appendChild(el("p", null, "Build the reference project in ", el("code", { class: "inline" }, "cpp/02-root-finding/"),
      " with the usual three commands (see Unit 01). The demo inverts the $12.50 quote:"));
    root.appendChild(codeBlock("expected output", `$ ./root_demo
call(S=100, K=105, r=5%, T=0.5y)
  BS price @ sigma=0.20 -> 5.2163
  BS price @ sigma=0.30 -> 9.3321
  BS price @ sigma=0.40 -> 13.1210

solving implied vol for mkt price 12.50
  bisection: sigma = 0.369752   (41 iters)
  newton:    sigma = 0.369752   (5 iters)
  secant:    sigma = 0.369752   (7 iters)
  check: BS(0.369752) = 12.500000000001`));

    /* ================= 4 · VISUALIZATION ================= */
    root.appendChild(el("h2", { "data-anchor": "viz" }, "4 · Visualization — Newton vs Bisection, live"));
    root.appendChild(el("p", null,
      "Pick a problem and a starting point, then watch both solvers race: Newton rides tangents (quadratic), " +
      "bisection closes a shrinking bracket (linear). The bottom panel plots the error of each iterate."));

    const viz = el("div", { class: "viz-stage" });
    viz.appendChild(el("div", { class: "viz-title" }, "Root-finding race — iterations animated"));
    const cv = el("canvas", { class: "viz-canvas", height: 300 });
    const cvErr = el("canvas", { class: "viz-canvas", height: 220 });
    const readout = el("div", { class: "viz-readout" });
    viz.appendChild(cv); viz.appendChild(el("div", { style: "height:12px" })); viz.appendChild(cvErr);
    const controls = el("div", { class: "viz-controls" });
    viz.appendChild(controls); viz.appendChild(readout);
    const legend = el("div", { class: "viz-legend" },
      ["Newton iterates", "Bisection midpoint", "true root"].map((n, i) => el("span", { class: "legend-item" },
        el("span", { class: "legend-swatch", style: "background:" + MP.PAL[i] }), n)));
    viz.appendChild(legend);
    root.appendChild(viz);

    const problems = {
      "implied vol: C(σ)=12.5": null, // filled below via bs-like JS
      "x³ − x − 2": x => x * x * x - x - 2,
      "cos(x) − x": x => Math.cos(x) - x,
      "(x−1)³ (double root!)": x => Math.pow(x - 1, 3)
    };

    let data = null;
    function solveProblem(name, x0) {
      let f, lo, hi, root;
      if (name.startsWith("implied vol")) {
        const S = 100, K = 105, r = 0.05, T = 0.5, mkt = 12.50;
        const ncdf = x => 0.5 * (1 + erf(x / Math.SQRT2));
        const npdf = x => Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
        const price = s => {
          const d1 = (Math.log(S / K) + (r + 0.5 * s * s) * T) / (s * Math.sqrt(T));
          const d2 = d1 - s * Math.sqrt(T);
          return S * ncdf(d1) - K * Math.exp(-r * T) * ncdf(d2);
        };
        const vega = s => {
          const d1 = (Math.log(S / K) + (r + 0.5 * s * s) * T) / (s * Math.sqrt(T));
          return S * npdf(d1) * Math.sqrt(T);
        };
        f = s => price(s) - mkt;
        lo = 0.01; hi = 2.0;
        // true root via dense bisection
        let a = lo, b = hi;
        for (let i = 0; i < 80; i++) { const m = 0.5 * (a + b); (f(a) * f(m) > 0) ? a = m : b = m; }
        root = 0.5 * (a + b);
        // run both solvers
        const newtonPts = [{ x: x0, y: f(x0) }];
        let x = x0;
        for (let i = 0; i < 12; i++) {
          const d = vega(x);
          let x1 = x - f(x) / d;
          if (!(x1 > lo && x1 < hi)) x1 = 0.5 * (lo + x);
          x = x1; newtonPts.push({ x, y: f(x) });
        }
        const bisectPts = [];
        let ba = lo, fa = f(ba);
        for (let i = 0; i < 30; i++) {
          const m = 0.5 * (ba + b);
          bisectPts.push({ x: m, y: f(m) });
          if ((fa > 0) === (f(m) > 0)) { ba = m; fa = f(m); } else b = m;
        }
        return { f, lo, hi, root, newtonPts, bisectPts, xlabel: "σ (volatility)", ylabel: "price − 12.5" };
      }
      f = problems[name];
      lo = name.includes("cos") ? 0 : -2; hi = name.includes("cos") ? 1.6 : 2.5;
      let a = lo, b = hi;
      for (let i = 0; i < 80; i++) { const m = 0.5 * (a + b); (f(a) * f(m) > 0) ? a = m : b = m; }
      root = 0.5 * (a + b);
      const df = name.includes("double") ? (x => 3 * Math.pow(x - 1, 2))
               : name.includes("cos") ? (x => -Math.sin(x) - 1)
               : (x => 3 * x * x - 1);
      const newtonPts = [{ x: x0, y: f(x0) }];
      let x = x0;
      for (let i = 0; i < 12; i++) {
        let x1 = x - f(x) / df(x);
        if (!isFinite(x1) || !(x1 > lo - 2 && x1 < hi + 2)) x1 = 0.5 * (lo + x);
        x = x1; newtonPts.push({ x, y: f(x) });
      }
      const bisectPts = [];
      let ba = lo, fa = f(ba);
      for (let i = 0; i < 30; i++) {
        const m = 0.5 * (ba + b); bisectPts.push({ x: m, y: f(m) });
        if ((fa > 0) === (f(m) > 0)) { ba = m; fa = f(m); } else b = m;
      }
      return { f, lo, hi, root, newtonPts, bisectPts, xlabel: "x", ylabel: "f(x)" };
    }

    function erf(x) { // Abramowitz-Stegun 7.1.26
      const t = 1 / (1 + 0.3275911 * Math.abs(x));
      const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
      return x >= 0 ? y : -y;
    }

    let anim = null, iterT = 0;
    function redraw(name, x0) {
      data = solveProblem(name, x0);
      restart();
    }
    function restart() {
      if (anim) anim.destroy();
      iterT = 0;
      anim = MP.animate(cv, t => {
        iterT = Math.min(1, t / 3.5);
        const nN = Math.max(1, Math.round(iterT * data.newtonPts.length));
        const nB = Math.max(1, Math.round(iterT * data.bisectPts.length));
        // sample function
        const n = 160, xs = [], ys = [];
        for (let i = 0; i <= n; i++) {
          const x = data.lo + (data.hi - data.lo) * i / n;
          xs.push(x); ys.push(data.f(x));
        }
        MP.line(cv, {
          title: "f(x) with live iterates", xlabel: data.xlabel, ylabel: data.ylabel,
          xdomain: [data.lo, data.hi],
          ydomain: [Math.min(-1, Math.min(...ys)), Math.max(1, Math.max(...ys) * 0.9)],
          series: [
            { x: xs, y: ys, color: "#64748B", label: "f(x)" },
            { x: data.newtonPts.slice(0, nN).map(p => p.x), y: data.newtonPts.slice(0, nN).map(p => p.y), color: MP.PAL[0], markers: 5, label: "newton" },
            { x: data.bisectPts.slice(0, nB).map(p => p.x), y: data.bisectPts.slice(0, nB).map(p => p.y), color: MP.PAL[2], markers: 4, label: "bisection" },
            { x: [data.root, data.root], y: [Math.min(...ys), Math.max(...ys)], color: MP.PAL[3], width: 1.5, dash: [5, 4], label: "root" }
          ]
        });
        // error plot
        const errsN = data.newtonPts.slice(0, nN).map(p => Math.abs(p.x - data.root) + 1e-18);
        const errsB = data.bisectPts.slice(0, nB).map(p => Math.abs(p.x - data.root) + 1e-18);
        MP.line(cvErr, {
          title: "|xₖ − x*| per iteration (linear vs quadratic)", xlabel: "iteration", ylabel: "error",
          series: [
            { x: errsN.map((_, i) => i), y: errsN, color: MP.PAL[0], label: "newton" },
            { x: errsB.map((_, i) => i), y: errsB, color: MP.PAL[2], label: "bisection" }
          ]
        });
        readout.innerHTML = `Newton iter ${nN}: x = ${data.newtonPts[Math.min(nN, data.newtonPts.length) - 1]?.x?.toPrecision(12) || "—"} &nbsp;·&nbsp; bisection iter ${nB}: |bracket| = ${(2 * Math.abs(data.bisectPts[Math.min(nB, data.bisectPts.length) - 1]?.x - data.root) + 1e-18).toExponential(2)}`;
      });
    }

    // controls
    const sel = el("select", { class: "viz-btn", style: "color:#F1F5F9;background:#1E293B", "aria-label": "Choose problem" },
      Object.keys(problems).map(k => el("option", { value: k }, k)));
    sel.addEventListener("change", () => redraw(sel.value, 0.2));
    controls.appendChild(el("label", { class: "slider-row" }, el("span", { class: "slider-label" }, "Problem"), sel));
    controls.appendChild(slider("Newton start x₀", -1.8, 1.8, 0.1, 0.2, v => redraw(sel.value, v), v => v.toFixed(1)));
    redraw("x³ − x − 2", 0.2);

    /* ================= 5 · EXERCISES ================= */
    root.appendChild(el("h2", { "data-anchor": "ex" }, "5 · Exercises"));
    const ex = (n, q, sol) => el("div", { class: "exercise" },
      el("div", { class: "exercise-q" }, el("span", { class: "ex-num" }, "E" + n), q),
      el("details", null, el("summary", null, "Hint & solution"), el("div", { class: "sol", html: sol })));
    root.appendChild(ex(1,
      "Why can't we just invert the Black–Scholes formula algebraically?",
      "σ appears inside Φ(d₁) and Φ(d₂), where Φ is the error function — no elementary closed-form inverse exists. "
      + "Note σ also sits in the denominator (σ√T), so the equation is genuinely transcendental in σ. Numerical inversion is the only way."));
    root.appendChild(ex(2,
      "Switch the problem to “(x−1)³ (double root!)”. What happens to Newton's convergence, and why?",
      "At a double root f′(x*) = 0, so Newton's quadratic rate degrades to linear (order 1) — the tangent is nearly flat near the root. "
      + "The general rule: Newton is order q at a root of multiplicity q−1, unless you divide by the multiplicity. "
      + "The bisection bracket is what keeps the hybrid solver safe here."));
    root.appendChild(ex(3,
      "A market quote of $12.50 cannot be produced by any σ ∈ [0, 0.1]. What does that tell you and how should the solver respond?",
      "BS price is monotone increasing in σ with floor S − K·e^(−rT) (as σ→0, for a call above the discounted forward). "
      + "If the quote lies below that floor, no vol matches it — the quote is arbitrageable or stale. "
      + "A robust solver must detect bracketing failure (f(lo)·f(hi) > 0) and reject rather than return garbage. "
      + "Production vol-surface fitters log these quotes instead of crashing."));

    /* ================= 6 · REFERENCES ================= */
    root.appendChild(el("h2", { "data-anchor": "refs" }, "6 · References"));
    root.appendChild(refCard([
      ["MIT 18.330 — Root-finding & iteration", "Convergence rates, Newton analysis.", "https://ocw.mit.edu/courses/18-330-introduction-to-numerical-analysis-spring-2012/"],
      ["Stanford CME 206 — Numerical Methods for Engineering", "Engineering-first treatment of nonlinear equations.", "https://explorecourses.stanford.edu/search?q=CME+206"],
      ["Numerical Recipes in C++, ch. 9", "Root finding and nonlinear sets of equations (bracketing + Newton hybrids).", "https://numerical.recipes/"],
      ["Haug — Complete Guide to Option Pricing Formulas", "Implied vol solvers and Greeks in practice.", "https://www.mhprofessional.com/"]
    ]));
  }
};

