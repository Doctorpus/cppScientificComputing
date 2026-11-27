/* Unit 25 - Grand Capstone: The Research Desk, End to End */
window.SCU = window.SCU || {};
SCU.UNITS = SCU.UNITS || {};

SCU.ENG = SCU.ENG || {};
SCU.ENG.desk = (function () {
  function mulberry32(seed) {
    let s = seed >>> 0;
    return function () { s |= 0; s = s + 0x6D2B79F5 | 0; let z = Math.imul(s ^ s >>> 15, 1 | s); z = z + Math.imul(z ^ z >>> 7, 61 | z) ^ z; return ((z ^ z >>> 14) >>> 0) / 4294967296; };
  }
  function gaussFactory(rnd) {
    return function () { const u = Math.max(rnd(), 1e-12), v = 1 - rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  }

  function sviW(k, p) { return p.a + p.b * (p.rho * (k - p.m) + Math.sqrt((k - p.m) * (k - p.m) + p.s * p.s)); }
  function sviWp(k, p) { return p.b * (p.rho + (k - p.m) / Math.sqrt((k - p.m) * (k - p.m) + p.s * p.s)); }
  function sviG(k, p) {
    const w = sviW(k, p), wp = sviWp(k, p);
    const h = 1 - k * wp / (2 * w);
    return h * h - (wp * wp / 4) * (1 / w + 1 / 4);
  }
  function sviAdmissible(p, grid) {
    for (const k of grid) {
      if (sviW(k, p) <= 0) return false;
      if (sviG(k, p) < 0) return false;
    }
    return p.b >= 0 && Math.abs(p.rho) < 1 && p.a + p.b * p.s * Math.sqrt(1 - p.rho * p.rho) >= 0;
  }

  // bond DV01 via forward-mode AD (Unit 16 machinery) — no FD noise
  function adBondDv01(y0, cashflows) {
    const AD = SCU.ENG.ad;
    const dPrice = AD.jvp(ys => cashflows.reduce(
      (acc, cf) => AD.add(acc, AD.mul(AD.D(cf.c), AD.exp(AD.mul(AD.D(-cf.t), ys[0])))),
      AD.D(0)), [y0], [1]);
    const analytic = cashflows.reduce((a, cf) => a - cf.t * cf.c * Math.exp(-y0 * cf.t), 0);
    return { ad: dPrice, analytic };
  }

  // fat-tailed daily returns: 95% N(0, 0.8) + 5% N(-0.4, 2.2)
  function makeReturns(seed, N) {
    const rnd = mulberry32(seed), g = gaussFactory(rnd);
    const rets = [];
    for (let i = 0; i < N; ++i) {
      const z = g();
      rets.push(rnd() < 0.05 ? -0.4 + 2.2 * z : 0.8 * z);
    }
    return rets;
  }
  function varEs(rets, alpha) {
    const sorted = rets.slice().sort((a, b) => a - b);
    const idx = Math.max(1, Math.floor(alpha * sorted.length));
    const varQ = sorted[idx - 1];
    let es = 0, cnt = 0;
    for (const r of sorted) if (r <= varQ) { es += r; cnt++; }
    return { var: varQ, es: es / cnt };
  }

  // delta-hedging backtest: short ATM call, daily rehedge, r = 0
  function hedgeBacktest(seed, paths, steps, S0, sig, T, K) {
    const rnd = mulberry32(seed), g = gaussFactory(rnd);
    const dt = T / steps;
    const NC = x => { const t = 1 / (1 + 0.2316419 * Math.abs(x)); const d = 0.3989422804 * Math.exp(-x * x / 2); const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x > 0 ? 1 - p : p; };
    const hedged = [], unhedged = [];
    for (let p = 0; p < paths; ++p) {
      let S = S0, hedge = 0;
      for (let s = 0; s < steps; ++s) {
        const tau = T - s * dt;
        const d1 = (Math.log(S / K) + 0.5 * sig * sig * tau) / (sig * Math.sqrt(tau));
        const delta = NC(d1);
        const dS = S * sig * Math.sqrt(dt) * g();
        hedge += delta * dS;
        S += dS;
      }
      const payoff = Math.max(S - K, 0);
      hedged.push(hedge - payoff);
      unhedged.push(-payoff);
    }
    const variance = arr => { const m = arr.reduce((a, b) => a + b, 0) / arr.length; return arr.reduce((a, b) => a + (b - m) * (b - m), 0) / arr.length; };
    return { hedged, unhedged, hedgedVar: variance(hedged), unhedgedVar: variance(unhedged) };
  }

  return { mulberry32, gaussFactory, sviW, sviWp, sviG, sviAdmissible, adBondDv01, makeReturns, varEs, hedgeBacktest };
})();

SCU.UNITS['25-grand-capstone'] = {
  render(root, H) {
    const { el, codeBlock, mathPanel, callout, refCard, slider } = H;
    const D = SCU.ENG.desk;
    /* 1 · PROBLEM */
    root.appendChild(el("h2", { "data-anchor": "problem" }, "1 · The Problem"));
    root.appendChild(el("p", null,
      "One last integration: a ", el("b", null, "research desk in a box"), ". Simulated market data → parametric smile " +
      "(SVI) → risk-free Greeks (AD, no FD noise) → fat-tailed VaR/ES with EWMA filtering → a delta-hedging backtest. " +
      "Every technique from Units 1–24 appears exactly where a real desk would use it — and every number is checked " +
      "against an independent ground truth."));
    root.appendChild(callout("ai", "The point of the whole curriculum",
      "Individually these tools are textbook; the craft is the ", el("b", null, "wiring"),
      ": interpolation feeds Greeks, Greeks feed hedging, filtering feeds risk, and EVERY arrow is a place where " +
      "silent numerical bugs compound. The final test suite checks each arrow independently — that discipline is what " +
      "separates a senior quant from a dangerous one."));
    root.appendChild(el("ol", null, [
      "Fit an ", el("b", null, "SVI"), " smile and verify the ", el("b", null, "Gatheral–Jacquier"), " no-arbitrage condition;",
      "Bond DV01 by ", el("b", null, "forward-mode AD"), " — machine precision, no step-size tuning;",
      "EWMA-filtered ", el("b", null, "VaR and expected shortfall"), " on fat-tailed returns;",
      "Delta-hedging backtest: measure how much risk the hedge actually removes."
    ]));

    /* 2 · THEORY */
    root.appendChild(el("h2", { "data-anchor": "theory" }, "2 · Theory"));
    root.appendChild(mathPanel(
      'w(k) = a + b·[ρ(k − m) + √((k − m)² + s²)] &nbsp;&nbsp;·&nbsp;&nbsp; g(k) = (1 − kw′/2w)² − (w′²/4)(1/w + ¼) ≥ 0',
      "SVI parameterizes total implied variance w = σ²T in log-moneyness k — 5 parameters that fit real smiles and stay " +
      "arbitrage-free if g(k) ≥ 0 everywhere (Gatheral–Jacquier 2012). Calibrated SVI is the industry-standard surface " +
      "representation; its parameters ARE the desk's risk factors (parallel shift, skew twist, smile convexity)."));
    root.appendChild(mathPanel(
      'VaR<sub>α</sub> = quantile<sub>α</sub>(P&L) &nbsp;&nbsp;·&nbsp;&nbsp; ES<sub>α</sub> = E[P&L | P&L ≤ VaR<sub>α</sub>]',
      "VaR is not coherent (fails subadditivity); expected shortfall is — which is why FRTB moved capital from 99% VaR to " +
      "97.5% ES. EWMA filtering (RiskMetrics λ = 0.94) scales historical returns by the current volatility regime — " +
      "the difference between a VaR that worked in 2008 and one that didn't."));

    /* 3 · IMPLEMENTATION */
    root.appendChild(el("h2", { "data-anchor": "impl" }, "3 · Implementation (C++)"));
    root.appendChild(codeBlock("include/desk.hpp", `#pragma once
// desk.hpp - the pipeline: SVI check, AD DV01, filtered VaR/ES, hedge backtest
#include <cmath>
#include <random>
#include <vector>
#include <algorithm>
#include "ad.hpp"      // Unit 16

namespace desk {

struct SviParams { double a, b, rho, m, s; };

// total implied variance and the Gatheral-Jacquier butterfly condition
inline double svi_w(double k, const SviParams& p) {
    return p.a + p.b * (p.rho * (k - p.m) + std::sqrt((k - p.m) * (k - p.m) + p.s * p.s));
}
inline bool no_butterfly_arbitrage(const SviParams& p, const std::vector<double>& grid) {
    for (double k : grid) {
        const double w = svi_w(k, p);
        const double wp = p.b * (p.rho + (k - p.m) / std::sqrt((k - p.m) * (k - p.m) + p.s * p.s));
        const double h = 1.0 - k * wp / (2.0 * w);
        if (h * h - (wp * wp / 4.0) * (1.0 / w + 0.25) < 0.0 || w <= 0.0) return false;
    }
    return true;
}

// EWMA volatility filter (RiskMetrics), then 97.5% expected shortfall
inline double filtered_es(const std::vector<double>& rets, double lambda, double alpha) {
    double var = 0.0, mu = 0.0;
    std::vector<double> scaled;
    for (double r : rets) {
        var = lambda * var + (1.0 - lambda) * (r - mu) * (r - mu);
        mu = lambda * mu + (1.0 - lambda) * r;
        scaled.push_back(r / std::sqrt(std::max(var, 1e-12)));
    }
    std::sort(scaled.begin(), scaled.end());
    const size_t idx = std::max<size_t>(1, size_t(alpha * scaled.size())) - 1;
    double es = 0; int cnt = 0;
    for (size_t i = 0; i <= idx; ++i) { es += scaled[i]; ++cnt; }
    return es / cnt;
}

} // namespace desk`));
    root.appendChild(el("p", null,
      "The pipeline composes the earlier units' headers — <code>ad.hpp</code> for Greeks, the curve for discounting, " +
      "the QMC engine for tail paths. In production this is exactly a desk's <i>library stack</i>: each unit you built " +
      "is one layer."));

    /* 4 · LIVE LAB */
    root.appendChild(el("h2", { "data-anchor": "viz" }, "4 · Live Lab"));
    const viz = el("div", { class: "viz-stage" });
    viz.appendChild(el("div", { class: "viz-title" }, "SVI smile with arbitrage check + delta-hedged vs unhedged P&L"));
    const cv1 = el("canvas", { class: "viz-canvas", height: 300 });
    const cv2 = el("canvas", { class: "viz-canvas", height: 300 });
    const readout = el("div", { class: "viz-readout" });
    viz.appendChild(cv1); viz.appendChild(cv2); viz.appendChild(readout);
    root.appendChild(viz);

    const draw = (rho) => {
      const p = { a: 0.04, b: 0.12, rho, m: 0.0, s: 0.2 };
      const ks = [];
      for (let k = -1.2; k <= 1.2; k += 0.05) ks.push(k);
      const ok = D.sviAdmissible(p, ks);
      const wTot = ks.map(k => Math.sqrt(Math.max(D.sviW(k, p), 1e-9)));
      MP.line(cv1, {
        title: "SVI implied vol, rho = " + rho.toFixed(2) + " — " + (ok ? "admissible" : "ARBITRAGE"),
        xlabel: "log-moneyness k", ylabel: "implied vol",
        series: [{ x: ks, y: wTot, color: ok ? MP.PAL[0] : MP.PAL[3], label: "smile" }]
      });
      const bt = D.hedgeBacktest(11, 3000, 252, 100, 0.2, 1, 100);
      drawHist(cv2, bt);
      const rets = D.makeReturns(7, 20000);
      const ve = D.varEs(rets, 0.01);
      const dv = D.adBondDv01(0.03, [{ c: 3, t: 0.5 }, { c: 3, t: 1 }, { c: 103, t: 1.5 }]);
      readout.innerHTML = "99% VaR = " + ve.var.toFixed(3) + " &nbsp;·&nbsp; 99% ES = " + ve.es.toFixed(3) +
        " (ES ≥ VaR: " + (ve.es >= ve.var) + ")" +
        " &nbsp;·&nbsp; AD DV01 = " + dv.ad.toFixed(6) + " vs analytic " + dv.analytic.toFixed(6) +
        " &nbsp;·&nbsp; hedged/unhedged variance = " + (bt.hedgedVar / bt.unhedgedVar).toFixed(4);
    };
    function drawHist(cv, bt) {
      const bins = [], hCnt = [], uCnt = [];
      for (let k = -30; k <= 5; k += 1) bins.push(k);
      const bin = arr => {
        const out = bins.map(() => 0);
        for (const v of arr) {
          const idx = Math.round(v) + 30;
          if (idx >= 0 && idx < out.length) out[idx]++;
        }
        return out;
      };
      MP.line(cv, {
        title: "P&L distribution (3000 backtests): delta-hedged concentrates the risk",
        xlabel: "P&L", ylabel: "count",
        series: [
          { x: bins, y: bin(bt.hedged), color: MP.PAL[0], label: "delta-hedged" },
          { x: bins, y: bin(bt.unhedged).map(v => v), color: "#64748B", label: "unhedged" }
        ]
      });
    }
    const ctr = el("div", { class: "viz-controls" });
    ctr.appendChild(slider("SVI skew rho", -0.95, 0.95, 0.05, -0.7, draw, v => v.toFixed(2)));
    viz.appendChild(ctr);
    draw(-0.7);

    /* 5 · EXERCISES */
    root.appendChild(el("h2", { "data-anchor": "ex" }, "5 · Exercises"));
    const ex = (n, q, sol) => el("div", { class: "exercise" },
      el("div", { class: "exercise-q" }, el("span", { class: "ex-num" }, "E" + n), q),
      el("details", null, el("summary", null, "Hint & solution"), el("div", { class: "sol", html: sol })));
    root.appendChild(ex(1,
      "An SVI fit returns a = −0.10, b = 0.30, ρ = −0.95, s = 0.1. Is it arbitrage-free?",
      "Check the sufficiency conditions: a + b·s·√(1−ρ²) = −0.10 + 0.30·0.1·0.312 = −0.0106 < 0 — the minimum total variance " +
      "is negative, so NO: the smile implies imaginary variance near the wings. Also ρ = −0.95 sits on the boundary. " +
      "Constrain the calibration: fit (a + bs√(1−ρ²)) directly, or penalize g(k) < 0 in the objective."));
    root.appendChild(ex(2,
      "Why does daily rebalancing leave a variance OVERHANG even with perfect deltas?",
      "Delta hedging is first-order only: the residual P&L accumulates Γ·S²·(dS² − σ²dt) — gamma-theta P&L that is " +
      "positive in high-vol regimes, negative in quiet ones. The backtest's concentrated-but-not-zero distribution IS " +
      "this gamma book: the desk has monetized convexity, not eliminated risk. Hedging frequency halves the variance " +
      "asymptotically as dt → 0 (with transaction costs pulling the other way)."));
    root.appendChild(ex(3,
      "Your 99% ES from the mixture model is LESS than your 99% VaR. What did you code?",
      "You averaged the TAIL ABOVE VaR (or below, with a sign slip): ES = E[X | X ≤ VaR] for losses. Classic off-by-one: " +
      "quantile index using floor vs ceil, or sorting ascending and slicing the wrong end. The ES ≥ VaR assertion in this " +
      "unit's test suite is exactly the guard every risk library ships."));

    /* 6 · REFERENCES */
    root.appendChild(el("h2", { "data-anchor": "refs" }, "6 · References"));
    root.appendChild(refCard([
      ["Gatheral & Jacquier (2012) — Arbitrage-free SVI volatility surfaces", "The surface model + no-arb conditions used here.", "https://doi.org/10.1007/s00780-013-0215-9"],
      ["McNeil, Frey & Embrechts — Quantitative Risk Management", "EWMA, EVT, coherent risk measures — the risk bible.", "https://press.princeton.edu/books/hardcover/9780691166278/quantitative-risk-management"],
      ["Hull & White — Hedging: does it work?", "Empirical variance reduction from delta hedging, the backtest benchmark.", "https://www.risk.net/"],
      ["Acerbi & Tasche (2002) — On the coherence of expected shortfall", "Why ES ≥ VaR and when ES is coherent.", "https://doi.org/10.1016/S0377-2217(02)00285-4"]
    ]));
  }
};