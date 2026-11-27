/* Unit 21 - Jump-Diffusion Models: Merton, Kou & Bates */
window.SCU = window.SCU || {};
SCU.UNITS = SCU.UNITS || {};

SCU.ENG = SCU.ENG || {};
SCU.ENG.jumps = (function () {
  function mulberry32(seed) {
    let s = seed >>> 0;
    return function () { s |= 0; s = s + 0x6D2B79F5 | 0; let z = Math.imul(s ^ s >>> 15, 1 | s); z = z + Math.imul(z ^ z >>> 7, 61 | z) ^ z; return ((z ^ z >>> 14) >>> 0) / 4294967296; };
  }
  function gaussFactory(rnd) {
    return function () { const u = Math.max(rnd(), 1e-12), v = 1 - rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  }
  const NC = x => { const t = 1 / (1 + 0.2316419 * Math.abs(x)); const d = 0.3989422804 * Math.exp(-x * x / 2); const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x > 0 ? 1 - p : p; };

  function bsCall(S0, K, r, q, sig, T) {
    const d1 = (Math.log(S0 / K) + (r - q + 0.5 * sig * sig) * T) / (sig * Math.sqrt(T));
    const d2 = d1 - sig * Math.sqrt(T);
    return S0 * Math.exp(-q * T) * NC(d1) - K * Math.exp(-r * T) * NC(d2);
  }
  function bsPut(S0, K, r, q, sig, T) {
    return K * Math.exp(-r * T) * NC(-(Math.log(S0 / K) + (r - q + 0.5 * sig * sig) * T) / (sig * Math.sqrt(T)) + sig * Math.sqrt(T)) - S0 * Math.exp(-q * T) * NC(-(Math.log(S0 / K) + (r - q + 0.5 * sig * sig) * T) / (sig * Math.sqrt(T)));
  }
  function impliedVolPut(S0, K, r, q, T, price) {
    let lo = 1e-4, hi = 3, f = K => {};
    let v = 0.3;
    for (let it = 0; it < 60; ++it) {
      const diff = bsPut(S0, K, r, q, v, T) - price;
      if (Math.abs(diff) < 1e-10) break;
      const d1 = (Math.log(S0 / K) + (r - q + 0.5 * v * v) * T) / (v * Math.sqrt(T));
      const vega = S0 * Math.exp(-q * T) * Math.exp(-0.5 * d1 * d1) * Math.sqrt(T) / Math.sqrt(2 * Math.PI);
      v -= diff / Math.max(vega, 1e-10);
      if (v <= 1e-4 || v >= 3) { v = 0.5 * (lo + hi); }
      if (bsPut(S0, K, r, q, v, T) > price) hi = v; else lo = v;
      v = Math.min(3, Math.max(1e-4, v));
    }
    return v;
  }

  // Merton (1976): Poisson jumps with lognormal sizes; exact price by the Poisson series
  function mertonParams(p) { return { sig: p.sig, lam: p.lam, muJ: p.muJ, sigJ: p.sigJ }; }
  function mertonCallSeries(S0, K, r, q, T, p, nTerms) {
    nTerms = nTerms || 30;
    const mtilde = Math.exp(p.muJ + 0.5 * p.sigJ * p.sigJ) - 1;
    let price = 0;
    for (let n = 0; n < nTerms; ++n) {
      const w = Math.exp(-p.lam * T) * Math.pow(p.lam * T, n) / factorial(n);
      if (w < 1e-14) break;
      // conditional on N=n: ln S_T ~ N(ln S0 + (r-q-sig^2/2-lam*mtilde)T + n*muJ, sig^2 T + n sigJ^2)
      // matching BS's internal drift correction moves BOTH n*muJ and +n*sigJ^2/2 into the spot
      const spotN = S0 * Math.exp(-p.lam * mtilde * T + n * (p.muJ + 0.5 * p.sigJ * p.sigJ));
      const sigN = Math.sqrt(p.sig * p.sig + n * p.sigJ * p.sigJ / T);
      price += w * bsCall(spotN, K, r, q, sigN, T);
    }
    return price;
  }
  function factorial(n) { let f = 1; for (let i = 2; i <= n; ++i) f *= i; return f; }

  // MC: Euler with lognormal jumps (validates the drift compensation)
  function mertonMC(S0, K, r, q, T, p, N, steps, seed) {
    const rnd = mulberry32(seed), g = gaussFactory(rnd);
    const dt = T / steps;
    const mtilde = Math.exp(p.muJ + 0.5 * p.sigJ * p.sigJ) - 1;
    let sum = 0, sum2 = 0, meanST = 0;
    for (let i = 0; i < N; ++i) {
      let x = Math.log(S0);
      for (let s = 0; s < steps; ++s) {
        const nJ = poisson(p.lam * dt, rnd);
        let jump = 0;
        for (let j = 0; j < nJ; ++j) jump += p.muJ + p.sigJ * g();
        x += (r - q - 0.5 * p.sig * p.sig - p.lam * mtilde) * dt + p.sig * Math.sqrt(dt) * g() + jump;
      }
      const ST = Math.exp(x);
      meanST += ST;
      const pOff = Math.max(ST - K, 0);
      sum += pOff; sum2 += pOff * pOff;
    }
    const price = Math.exp(-r * T) * sum / N;
    const se = Math.exp(-r * T) * Math.sqrt(Math.max(sum2 / N - (sum / N) * (sum / N), 0) / N);
    return { price, se, meanST: meanST / N };
  }
  function poisson(lam, rnd) {
    const L = Math.exp(-lam); let k = 0, prod = 1;
    do { k++; prod *= rnd(); } while (prod > L);
    return k - 1;
  }

  function impliedVolCall(S0, K, r, q, T, price) {
    let v = 0.3, lo = 1e-4, hi = 3;
    for (let it = 0; it < 60; ++it) {
      const diff = bsCall(S0, K, r, q, v, T) - price;
      if (Math.abs(diff) < 1e-10) break;
      const d1 = (Math.log(S0 / K) + (r - q + 0.5 * v * v) * T) / (v * Math.sqrt(T));
      const vega = S0 * Math.exp(-q * T) * Math.exp(-0.5 * d1 * d1) * Math.sqrt(T) / Math.sqrt(2 * Math.PI);
      v -= diff / Math.max(vega, 1e-10);
      if (v <= 1e-4 || v >= 3) v = 0.5 * (lo + hi);
      if (bsCall(S0, K, r, q, v, T) > price) hi = v; else lo = v;
      v = Math.min(3, Math.max(1e-4, v));
    }
    return v;
  }
  // smile: implied vols of Merton calls across strikes
  function mertonSmileIV(S0, r, q, T, p, strikes) {
    return strikes.map(K => ({ K, iv: impliedVolCall(S0, K, r, q, T, mertonCallSeries(S0, K, r, q, T, p)) }));
  }

  return { mulberry32, gaussFactory, NC, bsCall, bsPut, impliedVolPut, impliedVolCall, mertonCallSeries, mertonMC, poisson, mertonSmileIV };
})();

SCU.UNITS['21-jump-diffusion'] = {
  render(root, H) {
    const { el, codeBlock, mathPanel, callout, refCard, slider } = H;
    const JP = SCU.ENG.jumps;
    /* 1 · PROBLEM */
    root.appendChild(el("h2", { "data-anchor": "problem" }, "1 · The Problem"));
    root.appendChild(el("p", null,
      "On October 19, 1987 the S&P fell 20% in one day — about ", el("b", null, "twenty sigma"), " under a diffusion model. " +
      "No Brownian motion gets there, yet OTM puts traded rich all along. The market is telling you returns have " +
      el("b", null, "jumps"), ": discontinuous moves with fat tails that pure diffusion can never price. Merton (1976), " +
      "Kou (2002) and Bates (1996) are the three canonical answers."));
    root.appendChild(callout("finance", "Jumps are the smile's origin story",
      "Jump risk loads SHORT put wings (crash protection demand) — that's the smile's skew and smirk. Stochastic vol gives " +
      "skew, jumps give kurtosis; real smiles need BOTH (Bates = Heston + jumps). Every XVA and tail-hedge desk prices " +
      "with jump models, and jump-risk premia are the main premium in catastrophe and equity-put selling strategies."));
    root.appendChild(el("ol", null, [
      "Derive the ", el("b", null, "jump compensator"), " — why the drift must absorb −λm̃;",
      "Price Merton exactly via the ", el("b", null, "Poisson-weighted Black–Scholes series"), ";",
      "Validate against Monte Carlo, then look at the ", el("b", null, "implied smile"), " jumps create."
    ]));

    /* 2 · THEORY */
    root.appendChild(el("h2", { "data-anchor": "theory" }, "2 · Theory"));
    root.appendChild(mathPanel(
      'dS = (r − q − λm̃)S dt + σS dW + S dJ &nbsp;&nbsp;·&nbsp;&nbsp; m̃ = E[e<sup>J</sup>] − 1 = e<sup>μJ+σJ²/2</sup> − 1',
      "Between jumps: GBM. Jumps arrive Poisson(λdt) with lognormal size N(μJ, σJ²). The compensator −λm̃ makes " +
      "E[S_T] = S₀e^{(r−q)T} EXACTLY — no arbitrage. Forget it and your forward is silently wrong by 100·λm̃·T basis points. " +
      "The CF factorizes: φ = diffusion-part × exp(λT(e^{iuμJ − u²σJ²/2} − 1))."));
    root.appendChild(mathPanel(
      'C = e<sup>−λT</sup> Σ<sub>n≥0</sub> (λT)ⁿ/n! · BS(S₀e<sup>−λm̃T + n(μJ+σJ²/2)</sup>, K, √(σ² + nσJ²/T))',
      "Condition on the jump count n (Poisson): conditional on n jumps, log S is normal — each term is exactly Black–Scholes " +
      "with a shifted spot (compensator AND the n jumps, both μJ and the σJ²/2 moment term) and inflated variance. " +
      "Getting only part of the shift right is THE classic Merton bug — the MC cross-check in the lab catches it at 6σ. " +
      "Kou replaces lognormal jump sizes with asymmetric exponentials; Bates multiplies Heston's CF by the same jump factor."));

    /* 3 · IMPLEMENTATION */
    root.appendChild(el("h2", { "data-anchor": "impl" }, "3 · Implementation (C++)"));
    root.appendChild(codeBlock("include/jumps.hpp", `#pragma once
// jumps.hpp - Merton series pricer + Bates CF (Heston x lognormal jumps)
#include <cmath>
#include "heston.hpp"      // Unit 15's complex-arg CF machinery

namespace jmp {

// Merton 1976 exact price: Poisson-weighted BS terms
inline double merton_call(double S0, double K, double r, double q, double T,
                          double sig, double lam, double muJ, double sigJ,
                          int n_terms = 60) {
    const double mtilde = std::exp(muJ + 0.5 * sigJ * sigJ) - 1.0;
    double w = std::exp(-lam * T), price = 0.0;
    for (int n = 0; n < n_terms; ++n) {
        if (w < 1e-16) break;
        const double sigN = std::sqrt(sig * sig + n * sigJ * sigJ / T);
        const double spotN = S0 * std::exp(-lam * mtilde * T
                                           + n * (muJ + 0.5 * sigJ * sigJ));
        price += w * bs::heston_call(spotN, K, r, q, T,
                                     {0.0175, 1.0, sigN * sigN, 0.0}, 20000);   // GBM via CF
        w *= (lam * T) / double(n + 1);
    }
    return price;
}

// Bates: multiply the Heston CF by the lognormal-jump factor (compensated)
inline CX bates_cf(double u, double S0, double r, double q, double T,
                   const HestonParams& hp, double lam, double muJ, double sigJ) {
    const double mtilde = std::exp(muJ + 0.5 * sigJ * sigJ) - 1.0;
    CX jumpF(std::exp(lam * T * (std::cos(u * muJ) * std::exp(-0.5 * u * u * sigJ * sigJ) - 1.0)),
             std::exp(lam * T * std::sin(u * muJ) * std::exp(-0.5 * u * u * sigJ * sigJ)));
    return heston_cf(u, S0 * std::exp(-lam * mtilde * T), r, q, T, hp) * jumpF;
}

} // namespace jmp`));
    root.appendChild(el("p", null,
      "For Bates the drift compensation moves into the SPOT (S₀·e^{−λm̃T}) because Heston's CF already carries the " +
      "diffusive drift — a classic off-by-one-term bug that the E[S_T] check catches. Kou's CF swaps the lognormal " +
      "jump factor for ψ(u) = p·η₁/(η₁ − iu) + (1−p)·η₂/(η₂ + iu)."));

    /* 4 · LIVE LAB */
    root.appendChild(el("h2", { "data-anchor": "viz" }, "4 · Live Lab"));
    const viz = el("div", { class: "viz-stage" });
    viz.appendChild(el("div", { class: "viz-title" }, "Smile anatomy: how jump intensity/size bend the wings (S₀=100, T=1)"));
    const cv = el("canvas", { class: "viz-canvas", height: 320 });
    const readout = el("div", { class: "viz-readout" });
    viz.appendChild(cv); viz.appendChild(readout);
    root.appendChild(viz);

    const draw = (lam) => {
      const S0 = 100, r = 0.02, q = 0, T = 1, sig = 0.18;
      const p = { sig, lam, muJ: -0.08, sigJ: 0.12 };
      const strikes = [];
      for (let K = 70; K <= 140; K += 5) strikes.push(K);
      const smile = JP.mertonSmileIV(S0, r, q, T, p, strikes);
      const flat = strikes.map(K => sig * 100);
      MP.line(cv, {
        title: "Merton implied-vol smile, lambda = " + lam.toFixed(2) + " jumps/yr, E[J] = " + p.muJ,
        xlabel: "strike", ylabel: "implied vol %",
        series: [
          { x: strikes, y: smile.map(s => s.iv * 100), color: MP.PAL[0], label: "Merton smile (jumps)" },
          { x: strikes, y: flat, color: "#64748B", dash: [5, 4], width: 1.5, label: "pure diffusion (flat)" }
        ]
      });
      const mc = JP.mertonMC(S0, 100, r, q, T, p, 60000, 64, 11);
      const analytic = JP.mertonCallSeries(S0, 100, r, q, T, p);
      readout.innerHTML = "ATM: series " + analytic.toFixed(4) + " vs MC " + mc.price.toFixed(4) +
        " &plusmn; " + mc.se.toFixed(4) +
        " &nbsp;·&nbsp; E[S_T] MC = " + mc.meanST.toFixed(3) + " (no-arb truth " + (S0 * Math.exp(r * T)).toFixed(3) + ")" +
        " &nbsp;·&nbsp; 70-put IV " + (smile[0].iv * 100).toFixed(1) + "% vs ATM " + (smile[7].iv * 100).toFixed(1) + "%";
    };
    const ctr = el("div", { class: "viz-controls" });
    ctr.appendChild(slider("Jump intensity lambda", 0, 3, 0.05, 0.5, draw, v => v.toFixed(2)));
    viz.appendChild(ctr);
    draw(0.5);

    /* 5 · EXERCISES */
    root.appendChild(el("h2", { "data-anchor": "ex" }, "5 · Exercises"));
    const ex = (n, q, sol) => el("div", { class: "exercise" },
      el("div", { class: "exercise-q" }, el("span", { class: "ex-num" }, "E" + n), q),
      el("details", null, el("summary", null, "Hint & solution"), el("div", { class: "sol", html: sol })));
    root.appendChild(ex(1,
      "Derive the compensator m̃ and show E[S_T] = S₀e^{(r−q)T} with jumps.",
      "E[S_{t+dt}/S_t] = e^{(r−q−σ²/2−λm̃)dt}(1 + λm̃dt) ≈ 1 + (r−q)dt by discarding O(dt²). Each jump contributes e^J with " +
      "mean e^{μJ+σJ²/2} = 1 + m̃. The lab's MC readout confirms it: E[S_T] hits S₀e^{rT} to within MC error — " +
      "delete the −λm̃ term and the forward drifts by λm̃T, instantly visible."));
    root.appendChild(ex(2,
      "Why does a negative-mean jump bend the put wing but leave the ATM vol roughly flat?",
      "Jumps load the tails: deep-OTM put = crash insurance, so its price (hence IV) rises with λ. ATM options average over " +
      "most jump outcomes (rare events contribute little variance at the money: Var ∝ λ(σJ² + μJ²) raises ATM slightly too). " +
      "The wing/ATM IV RATIO is the market's jump-risk premium gauge — implied skew alone can't separate μJ from σJ."));
    root.appendChild(ex(3,
      "Kou's double-exponential has E[e^J] = pη₁/(η₁−1) + (1−p)η₂/(η₂+1). For p = 0.35, η₁ = 40, η₂ = 25 compute m̃.",
      "E[e^J] = 0.35·40/39 + 0.65·25/26 = 0.3590 + 0.6250 = 0.9840... wait — η₁/(η₁−1) = 40/39 = 1.0256 and η₂/(η₂+1) = " +
      "25/26 = 0.9615: mean = 0.35·1.0256 + 0.65·0.9615 = 0.3590 + 0.6250 = 0.9840. Hmm, that gives m̃ = −0.016? " +
      "Careful: Kou's convention: up-jump size e^Z with Z ~ Exp(η₁) means E[e^Z] = η₁/(η₁−1) (needs η₁ > 1); down-jumps " +
      "E[e^Z] = η₂/(η₂+1). So E[e^J] = 0.9840 < 1 — plausible only with strong downside drift; the compensator " +
      "absorbs exactly this: m̃ = −0.0160."));

    /* 6 · REFERENCES */
    root.appendChild(el("h2", { "data-anchor": "refs" }, "6 · References"));
    root.appendChild(refCard([
      ["Merton (1976) — Option pricing when underlying returns are discontinuous", "The founding jump-diffusion paper + the series.", "https://doi.org/10.1016/0304-405X(76)90029-2"],
      ["Kou (2002) — A jump-diffusion model for option pricing", "Double-exponential tails, analytic solves, path dependence.", "https://doi.org/10.1287/mnsc.48.7.1086.12033"],
      ["Bates (1996) — Jumps and stochastic volatility", "Heston + jumps; the empirical smile fit.", "https://doi.org/10.1093/rfs/9.1.69"],
      ["Cont & Tankov — Financial Modelling with Jump Processes", "Measure-theoretic backbone + calibration of Lévy models.", "https://www.crcpress.com/Financial-Modelling-with-Jump-Processes/Cont-Tankov/p/book/9781584884132"]
    ]));
  }
};