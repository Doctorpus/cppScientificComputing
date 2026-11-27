/* Unit 20 - Yield Curve Construction & Fixed Income Analytics */
window.SCU = window.SCU || {};
SCU.UNITS = SCU.UNITS || {};

SCU.ENG = SCU.ENG || {};
SCU.ENG.curve = (function () {
  function nsZero(t) { return 0.02 + 0.018 * (1 - Math.exp(-t / 3)) / Math.max(t / 3, 1e-9); }
  function nsDF(t) { return Math.exp(-nsZero(t) * t); }

  function makeMarket() {
    const q = [];
    for (const T of [0.25, 0.5, 1.0]) q.push({ T, type: 'dep', rate: nsZero(T) });
    for (let n = 2; n <= 10; ++n) {
      let ann = 0;
      for (let i = 1; i <= n; ++i) ann += nsDF(i);
      q.push({ T: n, type: 'swap', rate: (1 - nsDF(n)) / ann, freq: 1 });
    }
    return q;
  }

  function bootstrap(market) {
    const pillars = [{ T: 0, df: 1 }];
    for (const inst of market) {
      if (inst.type === 'dep') {
        pillars.push({ T: inst.T, df: Math.exp(-inst.rate * inst.T) });
      } else {
        const n = Math.round(inst.T);
        let sum = 0;
        for (let i = 1; i < n; ++i) sum += dfInterp(pillars, i);
        pillars.push({ T: inst.T, df: (1 - inst.rate * sum) / (1 + inst.rate) });
      }
    }
    return pillars;
  }
  function dfInterp(pillars, t) {
    for (let i = 1; i < pillars.length; ++i) {
      if (t <= pillars[i].T) {
        const a = pillars[i - 1], b = pillars[i];
        const w = (t - a.T) / (b.T - a.T);
        return Math.exp((1 - w) * Math.log(a.df) + w * Math.log(b.df));
      }
    }
    const a = pillars[pillars.length - 2], b = pillars[pillars.length - 1];
    const w = (t - a.T) / (b.T - a.T);
    return Math.exp((1 - w) * Math.log(a.df) + w * Math.log(b.df));
  }

  function swapRate(pillars, n) {
    let sum = 0;
    for (let i = 1; i <= n; ++i) sum += dfInterp(pillars, i);
    return (1 - dfInterp(pillars, n)) / sum;
  }
  function zeroFromDF(pillars, t) { return -Math.log(dfInterp(pillars, t)) / t; }
  function forward(pillars, t1, t2) {
    return dfInterp(pillars, t1) / dfInterp(pillars, t2) - 1;
  }
  function dv01(pillars, n, bp) {
    const shifted = pillars.map(p => ({ T: p.T, df: p.df * Math.exp(-(bp / 1e4) * p.T) }));
    return swapRate(pillars, n) - swapRate(shifted, n);
  }

  return { nsZero, nsDF, makeMarket, bootstrap, dfInterp, swapRate, zeroFromDF, forward, dv01 };
})();

SCU.UNITS['20-curve-building'] = {
  render(root, H) {
    const { el, codeBlock, mathPanel, callout, refCard, slider } = H;
    const CV = SCU.ENG.curve;
    /* 1 · PROBLEM */
    root.appendChild(el("h2", { "data-anchor": "problem" }, "1 · The Problem"));
    root.appendChild(el("p", null,
      "A swap desk quotes 200 instruments; the risk system needs a ", el("b", null, "discount curve"), " behind every one of them. " +
      "The curve is not observed — it is ", el("b", null, "solved"), ": bootstrap discount factors so that every input instrument " +
      "reprices EXACTLY. Get the interpolation wrong and your DV01s are wrong; get it wrong differently at each pillar and " +
      "your curve has kinks that arbitrage desks will find before lunch."));
    root.appendChild(callout("finance", "The curve is the desk's spine",
      "Every valuation, every hedge, every XVA number multiplies by a discount factor built here. Multi-curve reality " +
      "(post-2008): one curve for discounting (OIS), another for projecting forwards — same bootstrapping mechanics, " +
      "twice. The repricing check in this unit is the actual first test run on any production curve build."));
    root.appendChild(el("ol", null, [
      "Bootstrap deposits + swaps with ", el("b", null, "log-linear DF interpolation"), ";",
      "Verify: every input instrument reprices to ", el("b", null, "machine precision"), ";",
      "Read off zero rates, forwards, and compute a swap's ", el("b", null, "DV01"), " by curve bump."
    ]));

    /* 2 · THEORY */
    root.appendChild(el("h2", { "data-anchor": "theory" }, "2 · Theory"));
    root.appendChild(mathPanel(
      'Deposit: DF(T) = e<sup>−r·T</sup> &nbsp;&nbsp;·&nbsp;&nbsp; Par swap: r<sub>par</sub> = (1 − DF(T<sub>n</sub>)) / Σ τᵢ·DF(Tᵢ)',
      "Bootstrap sequentially: short instruments first (deposits), then swaps one pillar at a time — the only unknown at " +
      "pillar n is DF(n), everything shorter is already solved. Log-linear interpolation on DFs (equivalently piecewise-constant " +
      "instantaneous forwards) keeps forward rates continuous — linear DF interpolation does NOT."));
    root.appendChild(mathPanel(
      'DV01 = ∂V/∂(1bp) &nbsp;≈&nbsp; V(+1bp) − V(−1bp) &nbsp;&nbsp;·&nbsp;&nbsp; duration ≈ −(1/V)·dV/dy',
      "Bump the whole curve by 1bp, rebuild, reprice — the 'bump-and-revalue' discipline that underlies every first-order " +
      "risk number. Second-order: convexity = (V⁺ + V⁻ − 2V)/bp². For a receiver swap DV01 < 0 (gains when rates fall); " +
      "a payer swap gains when rates rise."));

    /* 3 · IMPLEMENTATION */
    root.appendChild(el("h2", { "data-anchor": "impl" }, "3 · Implementation (C++)"));
    root.appendChild(codeBlock("include/curve.hpp", `#pragma once
// curve.hpp - sequential bootstrap with log-linear DF interpolation
#include <vector>
#include <cmath>
#include <algorithm>
#include <stdexcept>

namespace fi {

struct Instrument { double T; double rate; bool isSwap; int freq = 1; };

class Curve {
public:
    explicit Curve(const std::vector<Instrument>& mkt) { bootstrap(mkt); }

    double df(double t) const {                 // log-linear in DF
        auto it = std::upper_bound(pts_.begin(), pts_.end(), t,
            [](double v, const Pt& p) { return v < p.T; });
        if (it == pts_.end()) --it;
        if (it == pts_.begin()) return std::exp(-zeroAt(it->T) * t);   // extrapolate flat
        const Pt& b = *it; const Pt& a = *(it - 1);
        double w = (t - a.T) / (b.T - a.T);
        return std::exp((1 - w) * std::log(a.df) + w * std::log(b.df));
    }
    double zero(double t) const { return -std::log(df(t)) / t; }
    double forward(double t1, double t2) const { return df(t1) / df(t2) - 1.0; }

    // par rate of an n-year annual swap on this curve
    double swapRate(double n) const {
        double ann = 0;
        for (int i = 1; i <= (int)n; ++i) ann += df(double(i));
        return (1.0 - df(n)) / ann;
    }

private:
    struct Pt { double T, df; };
    std::vector<Pt> pts_ { {0.0, 1.0} };

    void bootstrap(const std::vector<Instrument>& mkt) {
        for (const auto& inst : mkt) {
            if (!inst.isSwap) {
                pts_.push_back({inst.T, std::exp(-inst.rate * inst.T)});
            } else {
                const int n = (int)inst.T;
                double ann = 0;
                for (int i = 1; i < n; ++i) ann += df(double(i));   // known pillars only
                pts_.push_back({inst.T, (1.0 - inst.rate * ann) / (1.0 + inst.rate)});
            }
        }
    }
    double zeroAt(double t) const { return 0.02; }  // stub for pre-first extrapolation
};

} // namespace fi`));
    root.appendChild(el("p", null,
      "One subtlety the lab reproduces exactly: during bootstrap, <code>df()</code> must interpolate using only already-solved " +
      "pillars — interpolation 'knowing the future' is a classic curve bug that repricing will catch instantly."));

    /* 4 · LIVE LAB */
    root.appendChild(el("h2", { "data-anchor": "viz" }, "4 · Live Lab"));
    const viz = el("div", { class: "viz-stage" });
    viz.appendChild(el("div", { class: "viz-title" }, "Bootstrapped curve vs the market's Nelson-Siegel truth + repricing errors"));
    const cv = el("canvas", { class: "viz-canvas", height: 320 });
    const readout = el("div", { class: "viz-readout" });
    viz.appendChild(cv); viz.appendChild(readout);
    root.appendChild(viz);

    const draw = (bp) => {
      const mkt = CV.makeMarket();
      let pillars = CV.bootstrap(mkt);
      if (bp !== 0) pillars = pillars.map(p => ({ T: p.T, df: p.df * Math.exp(-(bp / 1e4) * p.T) }));
      const ts = [];
      for (let t = 0.1; t <= 10; t += 0.1) ts.push(t);
      MP.line(cv, {
        title: "zero curve (bootstrapped) — shock " + bp.toFixed(0) + "bp",
        xlabel: "maturity (y)", ylabel: "zero rate",
        series: [
          { x: ts, y: ts.map(t => CV.zeroFromDF(pillars, t)), color: MP.PAL[0], label: "bootstrap zero" },
          { x: ts, y: ts.map(t => CV.nsZero(t)), color: "#64748B", dash: [5, 4], width: 1.5, label: "NS truth" }
        ]
      });
      let maxErr = 0;
      for (const inst of mkt) {
        if (inst.type === "dep") maxErr = Math.max(maxErr, Math.abs(inst.rate - CV.zeroFromDF(pillars, inst.T)));
        else maxErr = Math.max(maxErr, Math.abs(inst.rate - CV.swapRate(pillars, Math.round(inst.T))));
      }
      readout.innerHTML = "max repricing error across ALL inputs = " + maxErr.toExponential(2) +
        " &nbsp;·&nbsp; 5Y forward (4Y→5Y) = " + (100 * CV.forward(pillars, 4, 5)).toFixed(3) + "%" +
        " &nbsp;·&nbsp; 5Y payer DV01 = " + (CV.dv01(pillars, 5, 1) * 1e4).toFixed(4);
    };
    const ctr = el("div", { class: "viz-controls" });
    ctr.appendChild(slider("Parallel shock (bp)", -100, 100, 5, 0, draw, v => v.toFixed(0)));
    viz.appendChild(ctr);
    draw(0);

    /* 5 · EXERCISES */
    root.appendChild(el("h2", { "data-anchor": "ex" }, "5 · Exercises"));
    const ex = (n, q, sol) => el("div", { class: "exercise" },
      el("div", { class: "exercise-q" }, el("span", { class: "ex-num" }, "E" + n), q),
      el("details", null, el("summary", null, "Hint & solution"), el("div", { class: "sol", html: sol })));
    root.appendChild(ex(1,
      "Why must interpolation during bootstrap use only solved pillars, and what goes wrong otherwise?",
      "The swap's annuity Σ DF(tᵢ) for i < n needs DFs at years already solved; if interpolation sneaks in the not-yet-solved " +
      "pillar, the system becomes implicit and the sequential solution is silently wrong — usually visible as repricing errors " +
      "of order 1e−4 that 'mysteriously' vanish at full re-solve. Iterative bootstrap (solving all pillars jointly) is the " +
      "general fix when instruments span pillars irregularly."));
    root.appendChild(ex(2,
      "A 10Y swap has par rate 3.10% and the 9.5Y→10Y forward jumps 40bp on the last pillar. What interpolation choice caused this?",
      "Linear interpolation on ZERO rates (piecewise-constant forward has jumps at pillars; linear zero has continuous forwards " +
      "but discontinuous forward DERIVATIVES; log-DF linear = piecewise-constant forwards — bumps only at quotes). The 40bp jump " +
      "signature means someone interpolated linearly in DF or zero where the market implied a forward gap. Choose interpolation " +
      "to match the desk's forward view; document it — the choice moves swap DV01s by several percent."));
    root.appendChild(ex(3,
      "Derive why log-linear DF interpolation equals piecewise-constant instantaneous forwards.",
      "DF(t) = exp(−∫₀ᵗ f(s)ds). Between pillars, log DF is linear ⟹ its derivative (the instantaneous forward f) is constant. " +
      "So 'log-linear DF' and 'piecewise-constant forward' are the same curve — and both are arbitrage-consistent. " +
      "Linear DF interpolation instead implies NEGATIVE forward spikes between pillars: impossible to finance."));

    /* 6 · REFERENCES */
    root.appendChild(el("h2", { "data-anchor": "refs" }, "6 · References"));
    root.appendChild(refCard([
      ["Hagan & West (2006) — Interpolation Methods for Curve Construction", "The interpolation zoo, with forward-continuity analysis.", "https://doi.org/10.21314/JFI.2006.091"],
      ["Andersen & Piterbarg — Interest Rate Modeling", "Ch. 8: multi-curve bootstrapping done properly.", "https://andersenpiterbarg-book.com/"],
      ["Hull — Options, Futures and Other Derivatives, Ch. 4-7", "Day counts, duration, convexity — the fundamentals.", "https://www.pearson.com/"],
      ["QuantLib — TermStructures module", "Production bootstrap + every interpolation variant, open source.", "https://www.quantlib.org/"]
    ]));
  }
};