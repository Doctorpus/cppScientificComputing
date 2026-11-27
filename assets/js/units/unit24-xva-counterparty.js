/* Unit 24 - Counterparty Risk: Exposure, CVA & Collateral */
window.SCU = window.SCU || {};
SCU.UNITS = SCU.UNITS || {};

SCU.ENG = SCU.ENG || {};
SCU.ENG.xva = (function () {
  function mulberry32(seed) {
    let s = seed >>> 0;
    return function () { s |= 0; s = s + 0x6D2B79F5 | 0; let z = Math.imul(s ^ s >>> 15, 1 | s); z = z + Math.imul(z ^ z >>> 7, 61 | z) ^ z; return ((z ^ z >>> 14) >>> 0) / 4294967296; };
  }
  function gaussFactory(rnd) {
    return function () { const u = Math.max(rnd(), 1e-12), v = 1 - rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  }

  // OU short rate; 5Y payer swap MTM: V(t) = (k - r_t) * annuity(t)
  function simulate(o) {
    const rnd = mulberry32(o.seed), g = gaussFactory(rnd);
    const dt = o.T / o.steps;
    const EE = new Array(o.steps + 1).fill(0);
    const PFE = [];
    const grid = [];
    for (let s = 0; s <= o.steps; ++s) grid.push(new Array(o.paths));
    for (let pth = 0; pth < o.paths; ++pth) {
      let r = o.r0;
      grid[0][pth] = 0;
      for (let s = 1; s <= o.steps; ++s) {
        r += o.a * (o.b - r) * dt + o.sig * Math.sqrt(dt) * g();
        const t = s * dt;
        let ann = 0;
        for (let i = s + 1; i <= o.steps; ++i) ann += dt * Math.exp(-r * (i - s) * dt);
        const V = (o.k - r) * ann * 100;      // notional 100
        grid[s][pth] = V;
      }
    }
    const ee = [], pfe = [], surv = [];
    for (let s = 0; s <= o.steps; ++s) {
      const vs = grid[s];
      const pos = vs.filter(v => v > 0);
      ee.push(pos.reduce((a, b) => a + b, 0) / o.paths);
      const sorted = vs.slice().sort((a, b) => a - b);
      pfe.push(sorted[Math.min(sorted.length - 1, Math.floor(0.95 * o.paths))]);
      surv.push(Math.exp(-o.h * s * dt));
    }
    return { ee, pfe, surv, grid, dt };
  }

  // CVA = (1-R) * sum EE_theta(t) * hazard * dt * survival(t) * DF(t)
  // theta = Infinity -> uncollateralized; else exposure above the margin threshold
  function cva(res, o, theta) {
    let total = 0;
    for (let s = 0; s < res.ee.length; ++s) {
      const ee = (theta === Infinity) ? res.ee[s] : eeAfter(res, s, theta, o.paths);
      const df = Math.exp(-o.b * s * res.dt);
      total += (1 - o.R) * ee * o.h * res.dt * res.surv[s] * df;
    }
    return total;
  }
  function eeAfter(res, s, theta, paths) {
    let sum = 0;
    for (let p = 0; p < paths; ++p) { const v = res.grid[s][p]; sum += Math.max(v - theta, 0); }
    return sum / paths;
  }

  return { mulberry32, gaussFactory, simulate, cva, eeAfter };
})();

SCU.UNITS['24-xva-counterparty'] = {
  render(root, H) {
    const { el, codeBlock, mathPanel, callout, refCard, slider } = H;
    const X = SCU.ENG.xva;
    /* 1 · PROBLEM */
    root.appendChild(el("h2", { "data-anchor": "problem" }, "1 · The Problem"));
    root.appendChild(el("p", null,
      "A trade's P&L is not the only number that matters — there is the P&L of the trade DYING wrong. If the counterparty " +
      "defaults while they owe you, you recover only R cents on the dollar. ", el("b", null, "CVA"),
      " prices that risk: expected exposure × default probability × loss, integrated over the life of the book. " +
      "Since Basel III it is a capital charge; since 2008 it is why perfectly 'profitable' trades get killed."));
    root.appendChild(callout("finance", "XVA changed the desk",
      "CVA, DVA, FVA, MVA — the XVA alphabet costs banks billions in capital and drives trade decisions. Margining (CSA " +
      "thresholds) cuts CVA dramatically — the lab shows exactly how. The 'wrong-way risk' subtlety: exposure and default " +
      "probability are NOT independent (a counterparty in distress has adverse exposures — Lehman 2008)."));
    root.appendChild(el("ol", null, [
      "Simulate exposure profiles of a 5Y swap under an OU rate model;",
      "Compute ", el("b", null, "expected exposure (EE)"), " and the 95% PFE profile;",
      "Integrate the ", el("b", null, "CVA default leg"), " and watch margining crush it."
    ]));

    /* 2 · THEORY */
    root.appendChild(el("h2", { "data-anchor": "theory" }, "2 · Theory"));
    root.appendChild(mathPanel(
      'CVA = (1 − R) ∫<sub>0</sub><sup>T</sup> EE(t) · dPD(t) &nbsp;=&nbsp; (1 − R) Σᵢ EE(tᵢ) · q(tᵢ) · S(tᵢ) · DF(tᵢ)',
      "EE(t) = E[max(V(t), 0)] — only the POSITIVE part hurts (if the counterparty owes you nothing at default, " +
      "you lose nothing). q = hazard·dt is the marginal default probability; S(t) = e^{−h·t} the survival factor; " +
      "DF discounts the loss. Constant hazard h is the toy case — real desks calibrate h to the counterparty's CDS curve."));
    root.appendChild(mathPanel(
      'Margined: EE<sub>θ</sub>(t) = E[max(V(t) − θ, 0)] &nbsp;&nbsp;— collateral above threshold θ is returned',
      "Under a CSA the counterparty posts collateral whenever the mark-to-market exceeds the threshold; only exposure " +
      "ABOVE θ remains at risk (plus the margin period of risk — 10 business days of uncollateralized drift, which is " +
      "where 'MVA' comes from). Zero threshold ⟹ exposure ≈ 0 (the liquidity cost of that perfection is FVA/MVA)."));

    /* 3 · IMPLEMENTATION */
    root.appendChild(el("h2", { "data-anchor": "impl" }, "3 · Implementation (C++)"));
    root.appendChild(codeBlock("include/xva.hpp", `#pragma once
// xva.hpp - exposure simulation + CVA default leg
#include <cmath>
#include <random>
#include <vector>

namespace xva {

struct Exposure {
    std::vector<double> ee;       // E[max(V,0)] per grid time
    std::vector<double> pfe;      // 95th percentile per grid time
    double dt;
};

// OU short-rate driver + payer-swap MTM, quarterly grid
inline Exposure simulate(int paths, int steps, double T,
                         double r0, double a, double b, double sig, double k) {
    std::mt19937_64 rng{42};
    std::normal_distribution<double> g(0.0, 1.0);
    const double dt = T / steps;
    std::vector<std::vector<double>> V(steps + 1, std::vector<double>(paths, 0.0));
    for (int p = 0; p < paths; ++p) {
        double r = r0;
        for (int s = 1; s <= steps; ++s) {
            r += a * (b - r) * dt + sig * std::sqrt(dt) * g(rng);
            double ann = 0;
            for (int i = s + 1; i <= steps; ++i) ann += dt * std::exp(-r * (i - s) * dt);
            V[s][p] = (k - r) * ann * 100.0;
        }
    }
    Exposure out; out.dt = dt;
    for (int s = 0; s <= steps; ++s) {
        double sum = 0;
        std::vector<double> vs = V[s];
        for (double v : vs) sum += std::max(v, 0.0);
        out.ee.push_back(sum / paths);
        std::nth_element(vs.begin(), vs.begin() + (int)(0.95 * paths), vs.end());
        out.pfe.push_back(vs[(int)(0.95 * paths)]);
    }
    return out;
}

// default leg with constant hazard, recovery R, flat DF at rate b
inline double cva(const Exposure& ex, double R, double hazard, double b) {
    double total = 0, surv = 1.0;
    for (size_t s = 0; s < ex.ee.size(); ++s) {
        total += (1.0 - R) * ex.ee[s] * hazard * ex.dt * surv * std::exp(-b * s * ex.dt);
        surv *= std::exp(-hazard * ex.dt);
    }
    return total;
}

} // namespace xva`));
    root.appendChild(el("p", null,
      "Production CVA runs this loop over 100,000 paths × every netting set × 1000+ counterparties, with ADJOINT " +
      "sensitivities on top (Unit 16 is why AAD-XVA became a hiring war). The structure — simulate, aggregate, integrate — " +
      "is identical; only the models and the portfolio differ."));

    /* 4 · LIVE LAB */
    root.appendChild(el("h2", { "data-anchor": "viz" }, "4 · Live Lab"));
    const viz = el("div", { class: "viz-stage" });
    viz.appendChild(el("div", { class: "viz-title" }, "5Y payer swap: expected exposure with and without margining"));
    const cv = el("canvas", { class: "viz-canvas", height: 320 });
    const readout = el("div", { class: "viz-readout" });
    viz.appendChild(cv); viz.appendChild(readout);
    root.appendChild(viz);

    const BASE = { r0: 0.03, a: 0.3, b: 0.03, sig: 0.015, k: 0.035, T: 5, steps: 20, paths: 4000, h: 0.02, R: 0.4, seed: 42 };
    const draw = (theta) => {
      const res = X.simulate(BASE);
      const ts = res.ee.map((_, s) => s * res.dt);
      const eeM = ts.map((_, s) => theta === Infinity ? res.ee[s] : X.eeAfter(res, s, theta, BASE.paths));
      MP.line(cv, {
        title: "expected exposure profile (theta = " + (theta === Infinity ? "none" : theta.toFixed(2) + "% of notional") + ")",
        xlabel: "time (y)", ylabel: "EE (% notional)",
        series: [
          { x: ts, y: res.ee.map(v => v / 100 * 100), color: MP.PAL[0], label: "uncollateralized EE" },
          { x: ts, y: eeM.map(v => v / 100 * 100), color: MP.PAL[4], label: theta === Infinity ? "" : "margined EE" },
          { x: ts, y: res.pfe.map(v => v / 100 * 100), color: "#64748B", dash: [5, 4], width: 1.5, label: "95% PFE (uncoll.)" }
        ].filter(s2 => s2.label)
      });
      const c0 = X.cva(res, BASE, Infinity);
      const c1 = theta === Infinity ? c0 : X.cva(res, BASE, theta);
      readout.innerHTML = "CVA (uncollateralized) = " + (c0 * 100).toFixed(3) + " bps of notional" +
        (theta === Infinity ? "" : " &nbsp;·&nbsp; CVA (margined) = " + (c1 * 100).toFixed(3) +
        " bps &nbsp;·&nbsp; margin benefit " + (100 * (1 - c1 / c0)).toFixed(1) + "%") +
        " &nbsp;·&nbsp; EE peak at t = " + (ts[res.ee.indexOf(Math.max(...res.ee))]).toFixed(2) + "y";
    };
    const ctr = el("div", { class: "viz-controls" });
    ctr.appendChild(slider("CSA threshold (%)", 0.5, 8, 0.5, Infinity, draw, v => v === Infinity ? "none" : v.toFixed(1)));
    viz.appendChild(ctr);
    draw(Infinity);

    /* 5 · EXERCISES */
    root.appendChild(el("h2", { "data-anchor": "ex" }, "5 · Exercises"));
    const ex = (n, q, sol) => el("div", { class: "exercise" },
      el("div", { class: "exercise-q" }, el("span", { class: "ex-num" }, "E" + n), q),
      el("details", null, el("summary", null, "Hint & solution"), el("div", { class: "sol", html: sol })));
    root.appendChild(ex(1,
      "Why does a payer swap's EE peak BEFORE maturity, while a European option's EE peaks AT expiry?",
      "The swap's MTM = (k − r_t)·annuity: early on the annuity is long but rates have had little time to drift from k; " +
      "near expiry rates may have moved a lot but the annuity (the sensitivity) has shrunk to zero. The product of the two " +
      "effects peaks around mid-life — the universal 'hump' shape that any exposure report shows."));
    root.appendChild(ex(2,
      "A CSA has threshold θ but margin is exchanged only quarterly. What does this break in the lab's formula?",
      "The formula E[max(V(t) − θ, 0)] assumes collateral is posted CONTINUOUSLY. With quarterly remargining, up to 3 months " +
      "of drift is uncollateralized — the 'margin period of risk'. Correct exposure: E[max(V(t) − C(t − ΔMPR), 0)] where " +
      "C is the collateral set at the LAST remargin date — the counterparty defaults BETWEEN remargins. This gap is exactly " +
      "why MVA (funding the initial margin) exists and why MPoR assumptions are heavily regulated."));
    root.appendChild(ex(3,
      "Wrong-way risk: the counterparty is an oil producer and the trade is a payer swap on oil. Explain the CVA implication.",
      "Oil price up ⟹ payer swap MTM up ⟹ exposure up; simultaneously, oil up is GOOD for the producer ⟹ lower default " +
      "hazard. Exposure and hazard are NEGATIVELY correlated — CVA is OVERSTATED by the independent formula. The fix: " +
      "simulate hazard as a function of the exposure driver (stochastic default intensity) — this trade is actually a " +
      "GOOD credit risk; the desk should charge less CVA than the naive model suggests."));

    /* 6 · REFERENCES */
    root.appendChild(el("h2", { "data-anchor": "refs" }, "6 · References"));
    root.appendChild(refCard([
      ["Gregory — The xVA Challenge (4th ed.)", "CVA/DVA/FVA/MVA with regulator context; the practitioner standard.", "https://www.wiley.com/en-us/The+xVA+Challenge-p-9781119474317"],
      ["Green, Kenyon & Dennis — XVA: Derivatives Pricing, Netting and Collateral", "Funding and capital at portfolio level.", "https://www.risk.net/"],
      ["Pykhtin & Zhu (2007) — A Guide to Modeling Counterparty Credit Risk", "The exposure-profile methodology this unit implements.", "https://doi.org/10.3905/var.2007.673838"],
      ["Basel Committee — SA-CCR standard", "How regulators compute counterparty capital from the same profiles.", "https://www.bis.org/bcbs/publ/d324.htm"]
    ]));
  }
};