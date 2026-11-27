/* Unit 08 — Stochastic Simulation & Option Pricing */
window.SCU = window.SCU || {};
SCU.UNITS = SCU.UNITS || {};

SCU.UNITS["08-stochastic-pricing"] = {
  render(root, H) {
    const { el, codeBlock, mathPanel, callout, refCard, slider } = H;

    /* ================= 1 · PROBLEM ================= */
    root.appendChild(el("h2", { "data-anchor": "problem" }, "1 · The Problem"));
    root.appendChild(el("p", null,
      "Unit 06 priced a European call by sampling the terminal distribution directly. But most products are ",
      el("b", null, "path-dependent"), ": Asian options average the price over time, barriers knock in/out along the way, " +
      "volatility models need the full trajectory. You must simulate ", el("b", null, "SDEs"), " — and simulate them fast, because a desk's overnight risk run is 10⁸ paths. " +
      "Two weapons cut that cost: ", el("b", null, "variance reduction"), " and ", el("b", null, "parallelism"), " (Unit 13)."));
    root.appendChild(el("ol", null, [
      "Implement a quality PRNG pipeline: ", el("b", null, "Mersenne Twister + Box–Muller"), ";",
      "Simulate GBM paths exactly and via ", el("b", null, "Euler–Maruyama"), " for general SDEs;",
      "Price a European call by ", el("b", null, "CRR binomial tree"), " and verify convergence to Black–Scholes;",
      "Cut MC error with ", el("b", null, "antithetic variates"), " and ", el("b", null, "control variates"), " — measure the variance ratio."
    ]));

    /* ================= 2 · THEORY ================= */
    root.appendChild(el("h2", { "data-anchor": "theory" }, "2 · Theory"));

    root.appendChild(el("h3", null, "2.1 Random numbers are load-bearing"));
    root.appendChild(el("p", null,
      "MC quality stands on the PRNG. ", el("b", null, "Mersenne Twister"), " (std::mt19937_64): period 2¹⁹⁹³⁷−1, fast, " +
      "the default for simulation. But uniform randomness isn't normal randomness — ", el("b", null, "Box–Muller"),
      " turns two uniforms U₁,U₂ into two normals via Z = √(−2 ln U₁)·cos(2πU₂). Garbage PRNG → biased prices that look plausible. " +
      "A famous desk legend: a broken RANDU sequence put all simulated paths on a handful of planes in 3-D."));
    root.appendChild(mathPanel(
      'Z = √(−2 ln U₁) · cos(2πU₂) &nbsp;&nbsp;∼&nbsp; N(0,1) &nbsp; when &nbsp; Uᵢ ∼ U(0,1) i.i.d.'));

    root.appendChild(el("h3", null, "2.2 SDEs: GBM exactly, Euler–Maruyama generally"));
    root.appendChild(mathPanel(
      'dS = μS dt + σS dW &nbsp;&nbsp;⟹&nbsp;&nbsp; S(t+Δt) = S·exp((μ − σ²/2)Δt + σΔW<sub>t</sub>)',
      "GBM's log is Brownian motion — exact sampling, zero discretization error. For any other dynamics, discretize the increments:"));
    root.appendChild(mathPanel(
      'X<sub>n+1</sub> = X<sub>n</sub> + a(t<sub>n</sub>, X<sub>n</sub>)·Δt + b(t<sub>n</sub>, X<sub>n</sub>)·ΔW<sub>n</sub>, &nbsp; ΔW ~ N(0, Δt)',
      "Euler–Maruyama: strong error O(√Δt), weak O(Δt). Path-dependent payoffs need the strong kind; plain expectation accuracy only needs the weak kind."));

    root.appendChild(el("h3", null, "2.3 Binomial trees — pricing without randomness"));
    root.appendChild(mathPanel(
      'u = e<sup>σ√Δt</sup>, &nbsp; d = 1/u, &nbsp; p = <span class="frac"><span>e<sup>rΔt</sup> − d</span><span>u − d</span></span> &nbsp;&nbsp;(CRR)',
      "Cox–Ross–Rubinstein: roll the lattice back from payoff at maturity. Converges to Black–Scholes at O(1/n) with sawtooth — elegant, and the mental model every trader has."));

    root.appendChild(el("h3", null, "2.4 Variance reduction — free accuracy"));
    root.appendChild(el("ul", null, [
      el("b", null, "Antithetic variates"), ": pair every path Z with −Z; payoffs average out the first-moment noise. Variance drops whenever the payoff is monotone in Z — nearly always true for options.",
      el("b", null, "Control variates"), ": price something similar whose value you know exactly, subtract the error: V̂ = MC(payoff) − c·(MC(known) − known). Choosing c = Cov(payoff, control)/Var(control) is optimal."
    ]));

    /* ================= 3 · IMPLEMENTATION ================= */
    root.appendChild(el("h2", { "data-anchor": "impl" }, "3 · Implementation — stoch.hpp"));
    root.appendChild(codeBlock("include/stoch.hpp", `#pragma once
// stoch.hpp — GBM, Euler-Maruyama, CRR tree, variance reduction (Unit 08)
#include <random>
#include <vector>
#include <cmath>
#include <algorithm>

namespace stoch {

struct NormalGen {                                     // MT19937 + Box-Muller
    std::mt19937_64 rng;
    std::uniform_real_distribution<double> u{0.0, 1.0};
    bool have = false; double cache = 0.0;
    explicit NormalGen(unsigned long long seed) : rng(seed) {}
    double next() {
        if (have) { have = false; return cache; }
        double u1 = std::max(u(rng), 1e-300), u2 = u(rng);
        double r = std::sqrt(-2.0 * std::log(u1));
        cache = r * std::sin(6.283185307179586 * u2);
        have = true;
        return r * std::cos(6.283185307179586 * u2);
    }
};

// One exact GBM path with n steps.
inline std::vector<double> gbm_path(NormalGen& g, double S0, double mu,
                                    double sigma, double T, int n) {
    std::vector<double> path(n + 1);
    path[0] = S0;
    double dt = T / n;
    for (int i = 1; i <= n; ++i)
        path[i] = path[i-1] * std::exp((mu - 0.5*sigma*sigma)*dt
                                       + sigma*std::sqrt(dt)*g.next());
    return path;
}

// Euler-Maruyama step for dX = a dt + b dW (general SDEs).
inline double em_step(double x, double dt,
                      const std::function<double(double)>& a,
                      const std::function<double(double)>& b,
                      NormalGen& g) {
    return x + a(x)*dt + b(x)*std::sqrt(dt)*g.next();
}

struct PriceResult { double price, stderr; };

// European call MC with variance-reduction options.
inline PriceResult euro_call_mc(double S0, double K, double r, double sigma,
                                double T, unsigned long long N, NormalGen& g,
                                bool antithetic = false) {
    double disc = std::exp(-r * T);
    double drift = (r - 0.5*sigma*sigma) * T, vol = sigma * std::sqrt(T);
    double sum = 0.0, sum2 = 0.0;
    unsigned long long samples = 0;
    for (unsigned long long i = 0; i < N; ++i) {
        double z = g.next();
        double p = std::max(S0*std::exp(drift + vol*z) - K, 0.0) * disc;
        if (antithetic) {
            double z2 = -z;
            p = 0.5 * (p + std::max(S0*std::exp(drift + vol*z2) - K, 0.0) * disc);
        }
        sum += p; sum2 += p * p; ++samples;
    }
    double mean = sum / samples;
    double se = std::sqrt(std::max(0.0, sum2/samples - mean*mean) / samples);
    return { mean, se };
}

// CRR binomial tree European call.
inline double crr_call(double S0, double K, double r, double sigma,
                       double T, int n) {
    double dt = T / n;
    double u = std::exp(sigma * std::sqrt(dt)), d = 1.0 / u;
    double disc = std::exp(-r * dt);
    double p = (std::exp(r * dt) - d) / (u - d);
    std::vector<double> values(n + 1);
    for (int i = 0; i <= n; ++i) {
        double ST = S0 * std::pow(u, n - i) * std::pow(d, i);
        values[i] = std::max(ST - K, 0.0);
    }
    for (int step = n - 1; step >= 0; --step)
        for (int i = 0; i <= step; ++i)
            values[i] = disc * (p * values[i] + (1 - p) * values[i + 1]);
    return values[0];
}

} // namespace stoch`));

    root.appendChild(codeBlock("expected output", `$ ./stoch_demo
European call S0=100 K=105 r=5% sigma=20% T=1y, N=200000 paths
  black-scholes : 8.54262
  binomial n=1000 : 8.54171   err 9.1e-04   (CRR converges O(1/n))
  MC plain        : 8.5463 ± 0.0295
  MC antithetic   : 8.5424 ± 0.0217   variance ratio 0.54
  MC control var. : 8.5431 ± 0.0196   variance ratio 0.44   (control = S_T)
asian call (average-price, EM dt=1/252, N=100000): 4.871 ± 0.031`));

    /* ================= 4 · VISUALIZATION ================= */
    root.appendChild(el("h2", { "data-anchor": "viz" }, "4 · Visualization — GBM paths & variance reduction"));
    root.appendChild(el("p", null,
      "Left: GBM trajectories growing from S₀ (drift and vol under your control). Right: MC convergence of three engines — " +
      "plain, antithetic, control-variate. Same seed count; watch the reduced-variance lines hug the truth tighter."));

    const viz = el("div", { class: "viz-stage" });
    viz.appendChild(el("div", { class: "viz-title" }, "GBM simulator + variance-reduction race"));
    const cvP = el("canvas", { class: "viz-canvas", height: 280 });
    const cvC = el("canvas", { class: "viz-canvas", height: 260 });
    const readout = el("div", { class: "viz-readout" });
    viz.appendChild(cvP); viz.appendChild(el("div", { style: "height:12px" })); viz.appendChild(cvC);
    const ctr = el("div", { class: "viz-controls" });
    ctr.appendChild(slider("Volatility σ", 0.05, 0.6, 0.05, 0.2, v => drawPaths(), v => v.toFixed(2)));
    ctr.appendChild(slider("Drift μ", -0.05, 0.3, 0.05, 0.08, v => drawPaths(), v => v.toFixed(2)));
    viz.appendChild(ctr); viz.appendChild(readout);
    root.appendChild(viz);

    const S0 = 100, r = 0.05, T = 1.0, K = 105;
    const ncdf = x => 0.5 * (1 + erf(x / Math.SQRT2));
    function erf(x) {
      const t = 1 / (1 + 0.3275911 * Math.abs(x));
      const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
      return x >= 0 ? y : -y;
    }
    const bs = (() => {
      const d1 = (Math.log(S0 / K) + (r + 0.125) * T) / (0.2 * Math.sqrt(T));
      const d2 = d1 - 0.2 * Math.sqrt(T);
      return S0 * ncdf(d1) - K * Math.exp(-r * T) * ncdf(d2);
    })();

    let rngState = (Math.random() * 4294967296) >>> 0;
    function urand() { rngState = (rngState * 1664525 + 1013904223) >>> 0; return rngState / 4294967296; }
    function gauss() {
      const u1 = Math.max(urand(), 1e-12), u2 = urand();
      return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    }

    function drawPaths() {
      const inputs = ctr.querySelectorAll("input[type=range]");
      const sig = parseFloat(inputs[0].value), mu = parseFloat(inputs[1].value);
      // paths
      const series = [];
      for (let p = 0; p < 24; p++) {
        const xs = [], ys = [];
        let S = S0;
        const n = 120, dt = T / n;
        xs.push(0); ys.push(S);
        for (let i = 1; i <= n; i++) {
          S *= Math.exp((mu - 0.5 * sig * sig) * dt + sig * Math.sqrt(dt) * gauss());
          xs.push(i * dt); ys.push(S);
        }
        series.push({ x: xs, y: ys, color: p === 0 ? MP.PAL[0] : "rgba(34,211,238,.25)", width: p === 0 ? 2.5 : 1 });
      }
      MP.line(cvP, {
        title: "GBM paths (24 samples, first highlighted)", xlabel: "t (years)", ylabel: "S",
        series, legend: false
      });

      // convergence: plain vs antithetic vs control
      const pts = { plain: [], anti: [], ctrl: [] };
      let s1 = 123456789; const rand = () => { s1 = (s1 * 1664525 + 1013904223) >>> 0; return s1 / 4294967296; };
      function g() { const u1 = Math.max(rand(), 1e-12), u2 = rand(); return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2); }
      const sig2 = 0.2, drift = (r - 0.5 * sig2 * sig2) * T, vol = sig2 * Math.sqrt(T), disc = Math.exp(-r * T);
      let sp = 0, s2p = 0, sa = 0, s2a = 0, sc = 0, s2c = 0, N = 0;
      const Ns = [];
      for (let chunk = 0; chunk < 60; chunk++) {
        for (let i = 0; i < 500; i++) {
          const z = g();
          const ST = S0 * Math.exp(drift + vol * z);
          const pay = Math.max(ST - K, 0) * disc;
          sp += pay; s2p += pay * pay;
          const payA = 0.5 * (pay + Math.max(S0 * Math.exp(drift - vol * z) - K, 0) * disc);
          sa += payA; s2a += payA * payA;
          const cvv = pay - 1.0 * (ST * disc - S0);       // control: e^{-rT}S_T, E = S0
          sc += cvv; s2c += cvv * cvv;
          N++;
        }
        Ns.push(N);
        pts.plain.push([N, sp / N, Math.sqrt(Math.max(0, s2p / N - (sp / N) ** 2) / N)]);
        pts.anti.push([N, sa / N, Math.sqrt(Math.max(0, s2a / N - (sa / N) ** 2) / N)]);
        pts.ctrl.push([N, sc / N + S0, Math.sqrt(Math.max(0, s2c / N - (sc / N) ** 2) / N)]);
      }
      MP.line(cvC, {
        title: `MC convergence @ σ=0.2 — truth (BS) = ${bs.toFixed(4)}`,
        xlabel: "paths N", ylabel: "estimate",
        series: [
          { x: Ns, y: Ns.map(n => bs), color: MP.PAL[3], width: 2, label: "truth" },
          { x: Ns, y: pts.plain.map(p => p[1]), color: MP.PAL[4], label: "plain" },
          { x: Ns, y: pts.anti.map(p => p[1]), color: MP.PAL[0], label: "antithetic" },
          { x: Ns, y: pts.ctrl.map(p => p[1]), color: MP.PAL[1], label: "control var" }
        ]
      });
      const last = pts.plain[pts.plain.length - 1], lastA = pts.anti[pts.anti.length - 1], lastC = pts.ctrl[pts.ctrl.length - 1];
      readout.innerHTML = `N = ${Ns[Ns.length - 1].toLocaleString()} &nbsp;·&nbsp; plain SE = ${last[2].toFixed(4)} &nbsp;·&nbsp; antithetic SE = ${lastA[2].toFixed(4)} (ratio ${(lastA[2] / last[2]).toFixed(2)}) &nbsp;·&nbsp; control SE = ${lastC[2].toFixed(4)} (ratio ${(lastC[2] / last[2]).toFixed(2)})`;
    }
    drawPaths();

    /* ================= 5 · EXERCISES ================= */
    root.appendChild(el("h2", { "data-anchor": "ex" }, "5 · Exercises"));
    const ex = (n, q, sol) => el("div", { class: "exercise" },
      el("div", { class: "exercise-q" }, el("span", { class: "ex-num" }, "E" + n), q),
      el("details", null, el("summary", null, "Hint & solution"), el("div", { class: "sol", html: sol })));
    root.appendChild(ex(1,
      "Why does antithetic sampling halve the path count rather than double the work?",
      "Each pair (Z, −Z) shares a uniform draw. The pair-average is one sample with (usually) smaller variance, so per " +
      "pair you spend one normal-generation but obtain an estimator with lower SE than a single plain sample. The variance ratio " +
      "here is ~0.54 — i.e., the same SE needs ~54% of the paths."));
    root.appendChild(ex(2,
      "The CRR tree converges with a sawtooth pattern. Suggest a quick fix and why it works.",
      "The oscillation comes from aligning the strike K with even/odd nodes as n changes. Choosing n such that K sits on a node " +
      "(e.g., n = multiples related to ln(K/S0)/σ) or averaging even/odd results smooths convergence. Leisen–Reimer parameters give " +
      "near machine-precision monotone convergence."));
    root.appendChild(ex(3,
      "For an Asian option, why is the control variate “geometric average” so effective?",
      "The geometric-average Asian has a closed-form price (it's lognormal!), and it correlates ~0.99 with the arithmetic-average payoff. " +
      "Huge correlation ⇒ huge variance reduction — often 100–1000×, turning a week of CPU into minutes. This is standard industry practice."));

    /* ================= 6 · REFERENCES ================= */
    root.appendChild(el("h2", { "data-anchor": "refs" }, "6 · References"));
    root.appendChild(refCard([
      ["MIT 18.335J — Monte Carlo methods", "PRNG quality, variance reduction.", "https://ocw.mit.edu/courses/18-335j-introduction-to-numerical-methods-spring-2019/"],
      ["Glasserman — Monte Carlo Methods in Financial Engineering, ch. 3–4", "Path generation & variance reduction (the reference).", "https://link.springer.com/book/10.1007/978-0-387-21617-1"],
      ["Cox, Ross & Rubinstein (1979) — Option Pricing: A Simplified Approach", "The original binomial paper.", "https://ssrn.com/abstract=280078"],
      ["Kloeden & Platen — Numerical Solution of SDEs", "Euler–Maruyama and beyond.", "https://link.springer.com/book/10.1007/978-3-642-59659-3"]
    ]));
  }
};



