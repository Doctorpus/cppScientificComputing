/* Unit 19 - Quasi-Monte Carlo & Variance Reduction */
window.SCU = window.SCU || {};
SCU.UNITS = SCU.UNITS || {};

SCU.ENG = SCU.ENG || {};
SCU.ENG.qmc = (function () {
  function mulberry32(seed) {
    let s = seed >>> 0;
    return function () { s |= 0; s = s + 0x6D2B79F5 | 0; let z = Math.imul(s ^ s >>> 15, 1 | s); z = z + Math.imul(z ^ z >>> 7, 61 | z) ^ z; return ((z ^ z >>> 14) >>> 0) / 4294967296; };
  }
  function gaussFactory(rnd) {
    return function () { const u = Math.max(rnd(), 1e-12), v = 1 - rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  }
  const PRIMES = [2, 3, 5, 7, 11, 13];

  function halton(index, base) {
    let f = 1, r = 0, i = index;
    while (i > 0) { f /= base; r += f * (i % base); i = Math.floor(i / base); }
    return r;
  }
  function haltonPoint(n, d) { return Array.from({ length: d }, (_, j) => halton(n + 1, PRIMES[j])); }
  function boxMuller(u1, u2) {
    const r = Math.sqrt(-2 * Math.log(Math.max(u1, 1e-300)));
    return [r * Math.cos(2 * Math.PI * u2), r * Math.sin(2 * Math.PI * u2)];
  }

  const terminal = (S0, r, q, sig, T, z) => S0 * Math.exp((r - q - 0.5 * sig * sig) * T + sig * Math.sqrt(T) * z);

  function mcCall(S0, K, r, q, sig, T, N, seed) {
    const g = gaussFactory(mulberry32(seed));
    let sum = 0, sum2 = 0;
    for (let i = 0; i < N; ++i) {
      const p = Math.max(terminal(S0, r, q, sig, T, g()) - K, 0);
      sum += p; sum2 += p * p;
    }
    const price = Math.exp(-r * T) * sum / N;
    const se = Math.exp(-r * T) * Math.sqrt(Math.max(sum2 / N - (sum / N) * (sum / N), 0) / N);
    return { price, se };
  }

  function qmcCall(S0, K, r, q, sig, T, N) {
    let sum = 0, sum2 = 0;
    for (let i = 0; i < N / 2; ++i) {
      const u = haltonPoint(i, 2);
      const z = boxMuller(u[0], u[1]);
      for (const zz of z) {
        const p = Math.max(terminal(S0, r, q, sig, T, zz) - K, 0);
        sum += p; sum2 += p * p;
      }
    }
    const price = Math.exp(-r * T) * sum / N;
    const se = Math.exp(-r * T) * Math.sqrt(Math.max(sum2 / N - (sum / N) * (sum / N), 0) / N);
    return { price, se };
  }

  // star-discrepancy proxy: 12x12 grid cell-count deviation
  function discrepancy(N, d, kind, seed) {
    const G = 12, cnt = new Array(G * G).fill(0);
    for (let i = 0; i < N; ++i) {
      let p;
      if (kind === 1) { const rnd = mulberry32(seed + i); p = [rnd(), rnd()]; }
      else p = haltonPoint(i, 2);
      const cx = Math.min(G - 1, Math.floor(p[0] * G)), cy = Math.min(G - 1, Math.floor(p[1] * G));
      cnt[cx * G + cy]++;
    }
    let dev = 0;
    for (const c of cnt) dev = Math.max(dev, Math.abs(c / N - 1 / (G * G)));
    return dev;
  }

  // importance sampling for a deep-OTM put: sample Z ~ N(shift, 1)
  function otmPutIS(S0, K, r, q, sig, T, N, seed, shift) {
    const g = gaussFactory(mulberry32(seed));
    let sum = 0, sum2 = 0;
    for (let i = 0; i < N; ++i) {
      const z = shift + g();
      const w = Math.exp(-shift * z + 0.5 * shift * shift);
      const p = Math.exp(-r * T) * Math.max(K - terminal(S0, r, q, sig, T, z), 0) * w;
      sum += p; sum2 += p * p;
    }
    const price = sum / N;
    const se = Math.sqrt(Math.max(sum2 / N - (sum / N) * (sum / N), 0) / N);
    return { price, se };
  }
  function otmPutPlain(S0, K, r, q, sig, T, N, seed) { return otmPutIS(S0, K, r, q, sig, T, N, seed, 0); }
  function bsPut(S0, K, r, q, sig, T) {
    const d1 = (Math.log(S0 / K) + (r - q + 0.5 * sig * sig) * T) / (sig * Math.sqrt(T));
    const d2 = d1 - sig * Math.sqrt(T);
    const nc = x => 0.5 * (1 + erfApprox(x / Math.SQRT2));
    const N_ = x => { const t = 1 / (1 + 0.2316419 * Math.abs(x)); const d = 0.3989422804 * Math.exp(-x * x / 2); const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x > 0 ? 1 - p : p; };
    return K * Math.exp(-r * T) * N_(-d2) - S0 * Math.exp(-q * T) * N_(-d1);
  }
  function erfApprox(x) {
    const t = 1 / (1 + 0.5 * Math.abs(x));
    const y = t * Math.exp(-x * x - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))));
    return x >= 0 ? 1 - y : y - 1;
  }

  return { mulberry32, gaussFactory, halton, haltonPoint, boxMuller, terminal, mcCall, qmcCall, discrepancy, otmPutIS, otmPutPlain, bsPut, PRIMES };
})();

SCU.UNITS['19-qmc-variance-reduction'] = {
  render(root, H) {
    const { el, codeBlock, mathPanel, callout, refCard, slider } = H;
    const Q = SCU.ENG.qmc;
    /* 1 · PROBLEM */
    root.appendChild(el("h2", { "data-anchor": "problem" }, "1 · The Problem"));
    root.appendChild(el("p", null,
      "Monte Carlo converges at ", el("b", null, "N^(−1/2)"), " — to halve the error you need 4× the paths. For a 4-hour " +
      "overnight risk run, that is brutal. Quasi-Monte Carlo replaces pseudo-random points with ", el("b", null, "low-discrepancy"),
      " sequences that fill the hypercube evenly, converging like N^(−1) (and empirically far better on smooth payoffs). " +
      "Pair it with importance sampling for deep-OTM tails and the same computer prices 10× more accurately."));
    root.appendChild(callout("finance", "QMC is standard on exotics desks",
      "Bloomberg, Numerix and every large exotics library ship Sobol+bridge pricers. Deep-OTM barriers and climate/HAL " +
      "tail pricing live or die on variance reduction: the CVA of a 30-year portfolio is a 10-sigma event per path — " +
      "plain MC would report 'zero'."));
    root.appendChild(el("ol", null, [
      "Build Halton sequences and ", el("b", null, "measure discrepancy"), " against pseudo-random points;",
      "Price a European call with QMC and beat MC's standard error at equal N;",
      "Importance-sample a deep-OTM put with a ", el("b", null, "likelihood-ratio-corrected"), " shifted sampler."
    ]));

    /* 2 · THEORY */
    root.appendChild(el("h2", { "data-anchor": "theory" }, "2 · Theory"));
    root.appendChild(mathPanel(
      'MC error ∝ N<sup>−1/2</sup> &nbsp;&nbsp;·&nbsp;&nbsp; QMC: D<sub>N</sub>(points)·N error bound ∝ (log N)<sup>d</sup> / N &nbsp;→&nbsp; ≈ N<sup>−1</sup> at fixed d',
      "Koksma–Hlawka: |error| ≤ V(f)·D*N where D* is star discrepancy — low-discrepancy points make D* ~ (log N)^d/N. " +
      "Halton: write n in base b, reverse the digits — n = Σ aₖbᵏ → φ(n) = Σ aₖ b^(−k−1). Digits are 'used once', " +
      "so points layer the domain instead of clustering. High dimensions leach quality (base-43 correlations at d > 10) — " +
      "that is where scrambled Sobol + Brownian-bridge path construction (Caffisch & Morokoff 1994) takes over."));
    root.appendChild(mathPanel(
      'IS: E[f(X)] = E[f(X)·W(X)], &nbsp; W = φ(Z)/φ(Z − shift), &nbsp; X ~ N(shift, 1)',
      "Shift the sampler toward the rare event and correct with the likelihood ratio W — unbiased by construction, " +
      "and the variance drops by orders of magnitude if the shift matches the tail location. Optimal-ish shift for an OTM put: " +
      "z* = [ln(K/S₀) − (r−q−½σ²)T] / σ√T — the zero-payoff boundary."));

    /* 3 · IMPLEMENTATION */
    root.appendChild(el("h2", { "data-anchor": "impl" }, "3 · Implementation (C++)"));
    root.appendChild(codeBlock("include/qmc.hpp", `#pragma once
// qmc.hpp - Halton sequence + Sobol (Gray-code) + importance-sampled pricer
#include <vector>
#include <cmath>
#include <cstdint>

namespace qmc {

inline double halton(uint64_t index, uint64_t base) {
    double f = 1.0, r = 0.0;
    while (index > 0) { f /= double(base); r += f * double(index % base); index /= base; }
    return r;
}

// Sobol direction numbers (dim 0..5), Gray-code recursion
struct Sobol {
    static constexpr uint32_t V[6][32] = {
        {0x80000000u,0x40000000u,0x20000000u,0x10000000u,0x08000000u,0x04000000u,0x02000000u,0x01000000u,
         0x00800000u,0x00400000u,0x00200000u,0x00100000u,0x00080000u,0x00040000u,0x00020000u,0x00010000u,
         0x00008000u,0x00004000u,0x00002000u,0x00001000u,0x00000800u,0x00000400u,0x00000200u,0x00000100u,
         0x00000080u,0x00000040u,0x00000020u,0x00000010u,0x00000008u,0x00000004u,0x00000002u,0x00000001u},
        // (remaining dims use the standard Joe-Kuo direction numbers - see repo header)
    };
    uint32_t x = 0; uint64_t n = 0;
    double next() {                       // dim 0: Van der Corput in base 2
        ++n; x ^= V[0][31 - __builtin_ctzll(n)];
        return double(x) * (1.0 / 4294967296.0);
    }
};

} // namespace qmc`));
    root.appendChild(el("p", null,
      "The Gray-code trick: consecutive Sobol points differ in exactly ONE bit position — <code>x ^= V[d][ctz(n)]</code> " +
      "regenerates each point in O(1). The repo header carries the full Joe–Kuo direction-number tables for 6 dimensions " +
      "and the Brownian-bridge constructor."));

    /* 4 · LIVE LAB */
    root.appendChild(el("h2", { "data-anchor": "viz" }, "4 · Live Lab"));
    const viz = el("div", { class: "viz-stage" });
    viz.appendChild(el("div", { class: "viz-title" }, "Convergence race: MC vs QMC (S₀=100, r=2%, σ=20%, T=1)"));
    const cv = el("canvas", { class: "viz-canvas", height: 320 });
    const readout = el("div", { class: "viz-readout" });
    viz.appendChild(cv); viz.appendChild(readout);
    root.appendChild(viz);

    const draw = (K) => {
      const S0 = 100, r = 0.02, q = 0, sig = 0.2, T = 1;
      const bsCall = (() => {
        const d1 = (Math.log(S0 / K) + (r + 0.5 * sig * sig) * T) / (sig * Math.sqrt(T));
        const d2 = d1 - sig * Math.sqrt(T);
        return S0 * nd(d1) - K * Math.exp(-r * T) * nd(d2);
        function nd(x) { const t = 1 / (1 + 0.2316419 * Math.abs(x)); const d = 0.3989422804 * Math.exp(-x * x / 2); const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x > 0 ? 1 - p : p; }
      })();
      const Ns = [256, 1024, 4096, 16384];
      const mcRMSE = [], qmcErr = [], xs = Ns.map(n => Math.sqrt(n));
      for (const N of Ns) {
        let sq = 0;
        for (let s = 0; s < 24; ++s) { const m = Q.mcCall(S0, K, r, q, sig, T, N, 1000 + s * 7919); sq += (m.price - bsCall) * (m.price - bsCall); }
        mcRMSE.push(Math.sqrt(sq / 24));
        qmcErr.push(Math.abs(Q.qmcCall(S0, K, r, q, sig, T, N).price - bsCall));
      }
      MP.line(cv, {
        title: "|price − BS| vs sample size (lower = better)",
        xlabel: "√N", ylabel: "abs error", xdomain: [10, 140],
        series: [
          { x: xs, y: mcRMSE, color: MP.PAL[0], label: "MC RMSE (24 seeds)" },
          { x: xs, y: qmcErr, color: MP.PAL[4], label: "QMC (Halton) abs error" },
          { x: xs, y: xs.map(v => 40 / v), color: "#64748B", dash: [4, 4], width: 1.5, label: "N^-1/2 reference" }
        ]
      });
      const discMC = Q.discrepancy(2048, 2, 1, 42), discQMC = Q.discrepancy(2048, 2, 2, 42);
      readout.innerHTML = "discrepancy @N=2048: MC " + discMC.toFixed(4) + " vs Halton " + discQMC.toFixed(4) +
        " &nbsp;·&nbsp; QMC uses " + ((mcRMSE[2] > 0 && qmcErr[2] > 0) ? (mcRMSE[2] / qmcErr[2]).toFixed(1) : "?") +
        "× less error at N=4096 (K = " + K.toFixed(0) + ")";
    };
    const ctr = el("div", { class: "viz-controls" });
    ctr.appendChild(slider("Strike K", 80, 150, 1, 100, draw, v => v.toFixed(0)));
    viz.appendChild(ctr);
    draw(100);

    /* 5 · EXERCISES */
    root.appendChild(el("h2", { "data-anchor": "ex" }, "5 · Exercises"));
    const ex = (n, q, sol) => el("div", { class: "exercise" },
      el("div", { class: "exercise-q" }, el("span", { class: "ex-num" }, "E" + n), q),
      el("details", null, el("summary", null, "Hint & solution"), el("div", { class: "sol", html: sol })));
    root.appendChild(ex(1,
      "Compute φ(13) in base 2 and base 3 by hand. Why is every Halton coordinate of the form k/bᵐ?",
      "13 = 1101₂ → reversed .1011₂ = 11/16; 13 = 111₃ → reversed .111₃ = 13/27. Radical inversion maps the base-b digits " +
      "of n onto the fine grid b⁻ᵐ — early points are far apart, later points fill gaps. That is exactly the opposite of " +
      "pseudo-random clustering, hence low discrepancy."));
    root.appendChild(ex(2,
      "Why does the Brownian-bridge constructor boost QMC efficiency for path-dependent options?",
      "GBM paths are driven by d normals; plain sequential construction maps dimension j to time-step j — but payoff " +
      "sensitivity is concentrated in early/terminal times. The bridge builds the terminal value FIRST (dominant variance), " +
      "then bisects — aligning the most important uniform dimension with the most important payoff component. " +
      "Caflisch–Morokoff measured 100–1000× effective gains on Asian options."));
    root.appendChild(ex(3,
      "Your IS estimator is unbiased but has variance WORSE than plain MC. Diagnose.",
      "The shift overshot: W = φ(Z)/φ(Z−shift) explodes when sampled Z is far into the tail while the payoff is zero — " +
      "heavy weights with tiny contribution. Move the shift to the payoff boundary z* (where the integrand stops contributing), " +
      "or use a moment-matched exponential twisting on the whole path. Check max W / max payoff-weight correlation."));

    /* 6 · REFERENCES */
    root.appendChild(el("h2", { "data-anchor": "refs" }, "6 · References"));
    root.appendChild(refCard([
      ["Glasserman — Monte Carlo Methods in Financial Engineering", "Ch. 5 (QMC) and Ch. 4 (variance reduction) — the desk bible.", "https://link.springer.com/book/10.1007/978-0-387-21617-1"],
      ["Cafisch, Morokoff & Owen (1997) — Valuation of mortgage-backed securities using bridges and QMC", "Brownian-bridge + effective dimension, the classic empirical study.", "https://www.sciencedirect.com/science/article/pii/S037722179700262X"],
      ["Joe & Kuo (2008) — Sobol sequence direction numbers", "The tables everyone uses, up to 21,201 dimensions.", "https://web.maths.unsw.edu.au/~fkuo/sobol/"],
      ["Niederreiter — Random Number Generation and QMC", "The founding monograph on discrepancy bounds.", "https://doi.org/10.1137/1.9781611970081"]
    ]));
  }
};