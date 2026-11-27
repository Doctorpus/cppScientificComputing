/* Unit 18 - Bayesian Inference: MCMC, Gibbs & Hamiltonian Monte Carlo */
window.SCU = window.SCU || {};
SCU.UNITS = SCU.UNITS || {};

SCU.ENG = SCU.ENG || {};
SCU.ENG.mcmc = (function () {
  function mulberry32(seed) {
    let s = seed >>> 0;
    return function () { s |= 0; s = s + 0x6D2B79F5 | 0; let z = Math.imul(s ^ s >>> 15, 1 | s); z = z + Math.imul(z ^ z >>> 7, 61 | z) ^ z; return ((z ^ z >>> 14) >>> 0) / 4294967296; };
  }
  function gaussFactory(rnd) {
    return function () { const u = Math.max(rnd(), 1e-12), v = 1 - rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  }

  function gibbsBivariate(rho, iters, burn, seed) {
    const rnd = mulberry32(seed), g = gaussFactory(rnd);
    let x = 0, y = 0;
    const sx = [], sxy = [], trace = [];
    const sd = Math.sqrt(1 - rho * rho);
    for (let i = 0; i < iters; ++i) {
      x = rho * y + sd * g();
      y = rho * x + sd * g();
      if (i >= burn) { sx.push(x); sxy.push(x * y); trace.push(x); }
    }
    const n = sx.length;
    return { mean: sx.reduce((a,b)=>a+b,0)/n, varx: sx.reduce((a,b)=>a+b*b,0)/n, cov: sxy.reduce((a,b)=>a+b,0)/n, trace };
  }

  function mhAr1(y, iters, burn, propSd, seed) {
    const rnd = mulberry32(seed), g = gaussFactory(rnd);
    const logPost = phi => {
      if (phi <= -0.995 || phi >= 0.995) return -1e18;
      let s = 0;
      for (let t = 1; t < y.length; ++t) { const e = y[t] - phi * y[t - 1]; s += e * e; }
      return -s / 2;
    };
    let phi = 0, lp = logPost(phi);
    const chain = []; let acc = 0;
    for (let i = 0; i < iters; ++i) {
      const prop = phi + propSd * g();
      const lpp = logPost(prop);
      if (Math.log(rnd()) < lpp - lp) { phi = prop; lp = lpp; acc++; }
      if (i >= burn) chain.push(phi);
    }
    return { chain, acc: acc / iters, mean: chain.reduce((a,b)=>a+b,0) / chain.length };
  }
  function olsAr1(y) {
    let sxy = 0, sxx = 0;
    for (let t = 1; t < y.length; ++t) { sxy += y[t] * y[t - 1]; sxx += y[t - 1] * y[t - 1]; }
    return sxy / sxx;
  }

  function hmcGaussian(S, iters, L, eps, seed) {
    const rnd = mulberry32(seed), g = gaussFactory(rnd);
    const det = S[0][0] * S[1][1] - S[0][1] * S[1][0];
    const Si = [[S[1][1] / det, -S[0][1] / det], [-S[1][0] / det, S[0][0] / det]];
    const grad = q => [Si[0][0] * q[0] + Si[0][1] * q[1], Si[1][0] * q[0] + Si[1][1] * q[1]];
    const U = q2 => 0.5 * (Si[0][0] * q2[0] * q2[0] + 2 * Si[0][1] * q2[0] * q2[1] + Si[1][1] * q2[1] * q2[1]);
    let q = [0, 0];
    const chain = []; let acc = 0;
    for (let i = 0; i < iters; ++i) {
      const p0 = [g(), g()];
      let qn = q.slice(); const p = [p0[0], p0[1]];
      let gr = grad(qn);
      p[0] -= 0.5 * eps * gr[0]; p[1] -= 0.5 * eps * gr[1];
      for (let l = 0; l < L; ++l) {
        qn = [qn[0] + eps * p[0], qn[1] + eps * p[1]];
        gr = grad(qn);
        if (l < L - 1) { p[0] -= eps * gr[0]; p[1] -= eps * gr[1]; }
      }
      gr = grad(qn);
      p[0] -= 0.5 * eps * gr[0]; p[1] -= 0.5 * eps * gr[1];
      const H0 = U(q) + 0.5 * (p0[0] * p0[0] + p0[1] * p0[1]);
      const H1 = U(qn) + 0.5 * (p[0] * p[0] + p[1] * p[1]);
      if (Math.log(rnd()) < H0 - H1) { q = qn; acc++; }
      chain.push(q.slice());
    }
    const n = chain.length;
    const mean = [chain.reduce((a, c) => a + c[0], 0) / n, chain.reduce((a, c) => a + c[1], 0) / n];
    const cov = [[0, 0], [0, 0]];
    for (const c of chain) { cov[0][0] += c[0] * c[0]; cov[0][1] += c[0] * c[1]; cov[1][1] += c[1] * c[1]; }
    cov[0][0] /= n; cov[0][1] /= n; cov[1][1] /= n; cov[1][0] = cov[0][1];
    return { samples: chain, acc: acc / iters, mean, cov };
  }
  return { gibbsBivariate, mhAr1, olsAr1, hmcGaussian };
})();

SCU.UNITS['18-bayes-mcmc'] = {
  render(root, H) {
    const { el, codeBlock, mathPanel, callout, refCard, slider } = H;
    const MC = SCU.ENG.mcmc;
    /* 1 · PROBLEM */
    root.appendChild(el("h2", { "data-anchor": "problem" }, "1 · The Problem"));
    root.appendChild(el("p", null,
      "A point estimate hides the risk. 'Our AR(1) persistence is 0.7' is not a number you can hedge — you need the " +
      el("b", null, "posterior distribution"), ", i.e., the full state of knowledge given the data. Analytic posteriors exist " +
      "only for textbook models; everything real (Heston, regime-switching, SVI priors) needs ", el("b", null, "MCMC"),
      ": sample from any posterior you can write down, up to a normalizing constant you never compute."));
    root.appendChild(callout("ai", "MCMC is the 'M' in every serious Bayesian workflow",
      "RW-Metropolis powers classic Bayes; Gibbs is the conjugate workhorse; HMC (what Stan and PyMC call NUTS) uses gradient " +
      "information to propose distant moves with high acceptance — exactly the AD machinery from Unit 16 applied to " +
      "log-posterior gradients. Stan, PyMC, NumPyro: same three ideas."));
    root.appendChild(el("ol", null, [
      "Gibbs-sample a correlated Gaussian and check the ", el("b", null, "empirical covariance"), " against the target;",
      "RW-Metropolis an AR(1) persistence parameter; compare with ", el("b", null, "OLS"), " and study the acceptance tradeoff;",
      "HMC on a correlated 2D target — gradients turn random walks into ", el("b", null, "directed flights"), "."
    ]));

    /* 2 · THEORY */
    root.appendChild(el("h2", { "data-anchor": "theory" }, "2 · Theory"));
    root.appendChild(mathPanel(
      'Metropolis: accept log α = log π(proposed) − log π(current) &nbsp;&nbsp;·&nbsp;&nbsp; detailed balance ⟹ π is the stationary law',
      "Asymptotically exact but serially correlated. The proposal scale is the whole art: too small → sticky chains " +
      "(high acceptance, huge autocorrelation); too big → almost every proposal rejected. Rule of thumb for 1-D targets: " +
      "tune to ≈ 44% acceptance; high dimensions: ≈ 23.4% (Roberts, Gelman & Gilks 1997)."));
    root.appendChild(mathPanel(
      'HMC: q&#770; = q + εp/2 → p&#770; = p − ε∇U(q&#770;) → (L times) → Metropolis on the TOTAL energy H = U + ½pᵀp',
      "Leapfrog preserves phase-space volume exactly (symplectic); the only accept/reject error is O(ε³) per trajectory. " +
      "Result: proposals move across the whole posterior in one go — ESS per iteration ~10–100× better than random walk. " +
      "The price: you need ∇U, i.e., automatic differentiation (Unit 16)."));

    /* 3 · IMPLEMENTATION */
    root.appendChild(el("h2", { "data-anchor": "impl" }, "3 · Implementation (C++)"));
    root.appendChild(codeBlock("include/mcmc.hpp", `#pragma once
// mcmc.hpp - RW Metropolis, Gibbs, and HMC (leapfrog)
#include <vector>
#include <cmath>
#include <random>

namespace mc {

struct Chain {
    std::vector<double> x; int accepted = 0;
    void push(double v) { x.push_back(v); }
    double mean() const { double s = 0; for (double v : x) s += v; return s / x.size(); }
};

// random-walk Metropolis on a 1-D log-posterior (support-rejected)
inline Chain metropolis(const std::function<double(double)>& logPost,
                        double x0, int iters, int burn, double sd, unsigned seed = 42) {
    std::mt19937 rng(seed);
    std::normal_distribution<double> g(0.0, 1.0);
    std::uniform_real_distribution<double> u(0.0, 1.0);
    Chain c; double x = x0, lp = logPost(x);
    for (int i = 0; i < iters; ++i) {
        double prop = x + sd * g(rng);
        double lpp = logPost(prop);
        if (std::log(u(rng)) < lpp - lp) { x = prop; lp = lpp; ++c.accepted; }
        if (i >= burn) c.push(x);
    }
    return c;
}

// Hamiltonian Monte Carlo step (leapfrog), generic U and grad
template <class U, class Grad>
inline bool hmcStep(double* q, int dim, U u, Grad grad, int L, double eps, std::mt19937& rng) {
    std::vector<double> p(dim), q0(q, q + dim), qn(q, q + dim);
    std::normal_distribution<double> g(0.0, 1.0);
    for (double& v : p) v = g(rng);
    double H0 = u(q0) + 0.5 * std::inner_product(p.begin(), p.end(), p.begin(), 0.0);
    auto gp = p;
    for (int l = 0; l < L; ++l) {
        auto gr = grad(qn);
        for (int d = 0; d < dim; ++d) gp[d] -= (l == 0 ? 0.5 : 1.0) * eps * gr[d];
        for (int d = 0; d < dim; ++d) qn[d] += eps * gp[d];
        gr = grad(qn);
        if (l < L - 1) for (int d = 0; d < dim; ++d) gp[d] -= eps * gr[d];
    }
    auto grE = grad(qn);
    for (int d = 0; d < dim; ++d) gp[d] -= 0.5 * eps * grE[d];
    double H1 = u(qn) + 0.5 * std::inner_product(gp.begin(), gp.end(), gp.begin(), 0.0);
    if (std::log(std::uniform_real_distribution<double>(0.0, 1.0)(rng)) < H0 - H1) {
        for (int d = 0; d < dim; ++d) q[d] = qn[d];
        return true;
    }
    return false;
}

} // namespace mc`));
    root.appendChild(el("p", null,
      "Notice the half-steps at both ends of the leapfrog — omitting them silently biases the chain (energy drift masquerading " +
      "as 'a different posterior'). Numerical rigor here is not pedantry: it changes your credible intervals."));

    /* 4 · LIVE LAB */
    root.appendChild(el("h2", { "data-anchor": "viz" }, "4 · Live Lab"));
    const viz = el("div", { class: "viz-stage" });
    viz.appendChild(el("div", { class: "viz-title" }, "RW-Metropolis on the AR(1) persistence parameter — proposal scale vs acceptance"));
    const cv = el("canvas", { class: "viz-canvas", height: 320 });
    const readout = el("div", { class: "viz-readout" });
    viz.appendChild(cv); viz.appendChild(readout);
    root.appendChild(viz);

    const data = MC.olsAr1 ? (() => {
      const rnd = MC.gibbsBivariate ? null : null; return null;
    })() : null;
    const mkSeries = (seed, phi) => {
      let s = seed >>> 0;
      const rnd = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let z = Math.imul(s ^ s >>> 15, 1 | s); z = z + Math.imul(z ^ z >>> 7, 61 | z) ^ z; return ((z ^ z >>> 14) >>> 0) / 4294967296; };
      const g = () => { const u = Math.max(rnd(), 1e-12), v = 1 - rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
      const y = [0];
      for (let t = 1; t < 300; ++t) y.push(phi * y[t - 1] + g());
      return y;
    };
    const draw = (sd) => {
      const y = mkSeries(11, 0.7);
      const m = MC.mhAr1(y, 8000, 1000, sd, 5);
      const tt = m.chain.map((_, i) => i);
      MP.line(cv, {
        title: "posterior trace of phi (RW-MH, proposal sd = " + sd.toFixed(2) + ")",
        xlabel: "iteration (post burn-in)", ylabel: "phi",
        series: [{ x: tt, y: m.chain, color: MP.PAL[0], width: 1, label: "chain" }]
      });
      readout.innerHTML = "OLS point estimate = " + MC.olsAr1(y).toFixed(3) +
        " &nbsp;·&nbsp; posterior mean = " + m.mean.toFixed(3) +
        " &nbsp;·&nbsp; acceptance = " + (m.acc * 100).toFixed(1) + "%";
    };
    const ctr = el("div", { class: "viz-controls" });
    ctr.appendChild(slider("Proposal sd", 0.02, 1.2, 0.01, 0.15, draw, v => v.toFixed(2)));
    viz.appendChild(ctr);
    draw(0.15);

    /* 5 · EXERCISES */
    root.appendChild(el("h2", { "data-anchor": "ex" }, "5 · Exercises"));
    const ex = (n, q, sol) => el("div", { class: "exercise" },
      el("div", { class: "exercise-q" }, el("span", { class: "ex-num" }, "E" + n), q),
      el("details", null, el("summary", null, "Hint & solution"), el("div", { class: "sol", html: sol })));
    root.appendChild(ex(1,
      "For the correlated-Gaussian Gibbs sampler, derive x | y and confirm the lab's covariance converges to the target.",
      "x | y ~ N(ρy, 1−ρ²). Each sweep mixes the marginals toward stationarity; the empirical cov converges to ρ at rate " +
      "O(1/√N) but with an autocorrelation penalty of factor (1+ρ)/(1−ρ) — at ρ = 0.8 that is 9× slower than iid. " +
      "This is why ESS, not N, is the honest sample size."));
    root.appendChild(ex(2,
      "Explain why HMC's acceptance stays high even for distant proposals, while RW-MH's collapses.",
      "RW proposals overshoot the target scale: P(accept) decays geometrically in the step size. HMC moves along level sets " +
      "of H — the trajectory itself respects the geometry, so the Metropolis correction only needs to absorb O(ε³/L) energy " +
      "error. Distant moves, same acceptance. This is the entire reason Stan scales to 1000+ dimensions."));
    root.appendChild(ex(3,
      "Your MH chain's trace shows the 'fuzzy caterpillar' pattern. What does it diagnose, and what do you change?",
      "Sticky random walk: acceptance ~95%+, proposal too small — the chain inches along. Raise the proposal sd toward the " +
      "posterior's scale (or adapt: sd ≈ 2.4·σ_post/√d). Then re-check ESS: you want independent-looking swings, not a caterpillar."));

    /* 6 · REFERENCES */
    root.appendChild(el("h2", { "data-anchor": "refs" }, "6 · References"));
    root.appendChild(refCard([
      ["Gelman et al. — Bayesian Data Analysis (3rd ed.)", "The canonical text: MCMC diagnostics, hierarchies, model checking.", "http://www.stat.columbia.edu/~gelman/book/"],
      ["Roberts, Gelman & Gilks (1997) — Optimal scaling of Metropolis", "Why 23.4% acceptance in high dimensions.", "https://doi.org/10.1214/aoap/1034625254"],
      ["Neal (2011) — MCMC using Hamiltonian dynamics", "THE HMC paper: leapfrog, step-size and L selection, pitfalls.", "https://arxiv.org/abs/1206.1901"],
      ["Stan User Guide — HMC/NUTS", "Production HMC: adaptation, R-hat, divergences.", "https://mc-stan.org/docs/"]
    ]));
  }
};