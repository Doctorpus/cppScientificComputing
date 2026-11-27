/* Unit 17 - State Estimation: Kalman Filters & Particle Filters */
window.SCU = window.SCU || {};
SCU.UNITS = SCU.UNITS || {};

SCU.ENG = SCU.ENG || {};
SCU.ENG.kf = (function () {
  function mulberry32(seed) {
    let s = seed >>> 0;
    return function () { s |= 0; s = s + 0x6D2B79F5 | 0; let z = Math.imul(s ^ s >>> 15, 1 | s); z = z + Math.imul(z ^ z >>> 7, 61 | z) ^ z; return ((z ^ z >>> 14) >>> 0) / 4294967296; };
  }
  function gaussFactory(rnd) {
    return function () { const u = Math.max(rnd(), 1e-12), v = 1 - rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  }

  // local-level model: x_t = x_{t-1} + N(0,Q);  y_t = x_t + N(0,R)
  function kalman(y, Q, R) {
    let x = 0, P = 1, ll = 0, K = 0;
    const est = [];
    for (const obs of y) {
      const Pp = P + Q;
      const S = Pp + R, Kn = Pp / S;
      const innov = obs - x;
      ll += -0.5 * (Math.log(2 * Math.PI * S) + innov * innov / S);
      x = x + Kn * innov;
      P = (1 - Kn) * Pp;
      K = Kn; est.push(x);
    }
    return { est, loglik: ll, lastGain: K };
  }
  // closed-form steady-state gain for the local-level model
  function steadyGain(Q, R) {
    let P = 1;
    for (let i = 0; i < 800; ++i) { const Pp = P + Q; const K = Pp / (Pp + R); P = (1 - K) * Pp; }
    return (P + Q) / (P + Q + R);
  }

  function systematicResample(w, N, rnd) {
    const cum = []; let c = 0;
    for (const wi of w) { c += wi; cum.push(c); }
    const u0 = rnd() / N, idx = [];
    let j = 0;
    for (let i = 0; i < N; ++i) {
      const u = u0 + i / N;
      while (j < N - 1 && cum[j] < u) ++j;
      idx.push(j);
    }
    return idx;
  }

  function bootstrapPF(y, N, Q, R, seed) {
    const rnd = mulberry32(seed), g = gaussFactory(rnd);
    let particles = new Array(N).fill(0);
    const est = [], ess = [];
    for (const obs of y) {
      for (let i = 0; i < N; ++i) particles[i] += Math.sqrt(Q) * g();
      const lw = particles.map(p => -0.5 * (obs - p) * (obs - p) / R);
      const mx = Math.max(...lw);
      const w = lw.map(v => Math.exp(v - mx));
      const W = w.reduce((a, b) => a + b, 0);
      const wn = w.map(v => v / W);
      est.push(wn.reduce((a, wi, i) => a + wi * particles[i], 0));
      ess.push(1 / wn.reduce((a, wi) => a + wi * wi, 0));
      const idx = systematicResample(wn, N, rnd);
      particles = idx.map(i => particles[i]);
    }
    return { est, ess };
  }

  function makeData(seed, Q, R, T) {
    const rnd = mulberry32(seed), g = gaussFactory(rnd);
    const truth = [], obs = [];
    let x = 0;
    for (let t = 0; t < T; ++t) { x += Math.sqrt(Q) * g(); truth.push(x); obs.push(x + Math.sqrt(R) * g()); }
    return { truth, obs };
  }

  return { mulberry32, gaussFactory, kalman, steadyGain, systematicResample, bootstrapPF, makeData };
})();

SCU.UNITS['17-kalman-particle'] = {
  render(root, H) {
    const { el, codeBlock, mathPanel, callout, refCard, slider } = H;
    const KF = SCU.ENG.kf;
    /* 1 · PROBLEM */
    root.appendChild(el("h2", { "data-anchor": "problem" }, "1 · The Problem"));
    root.appendChild(el("p", null,
      "GPS, radar, option microstructure — every real system gives you ", el("b", null, "noisy observations of a hidden state"),
      ". You cannot average the noise away with a lag: you need a ", el("b", null, "filter"), " that fuses prediction with measurement, " +
      "recursively, in real time. Linear-Gaussian problems have an exact answer (Kalman, 1960); everything else gets a " +
      "particle filter — Monte Carlo over the posterior itself."));
    root.appendChild(callout("finance", "Filtering is everywhere on a desk",
      "Implied-vol surfaces are noisy observations of a slow-moving latent state; HMM regime filters classify bull/bear online; " +
      "the Kalman filter is the classic pairs-trading hedge-ratio updater; particle filters price American options under " +
      "stochastic volatility (the nonlinear filtering problem is the frontier — 2011 American Statistical Association highlighted it)."));
    root.appendChild(el("ol", null, [
      "Derive the ", el("b", null, "predict / update recursion"), " and the innovation log-likelihood;",
      "Verify the ", el("b", null, "steady-state gain"), " against its closed form;",
      "Build a ", el("b", null, "bootstrap particle filter"), " with systematic resampling and watch the ESS."
    ]));

    /* 2 · THEORY */
    root.appendChild(el("h2", { "data-anchor": "theory" }, "2 · Theory"));
    root.appendChild(mathPanel(
      'Predict: x&#770;⁻ = F x&#770;, P⁻ = F P Fᵀ + Q &nbsp;&nbsp;·&nbsp;&nbsp; Update: K = P⁻ Hᵀ (H P⁻ Hᵀ + R)⁻¹, x&#770; = x&#770;⁻ + K (y − H x&#770;⁻), P = (I − K H) P⁻',
      "The innovation ν = y − H x&#770;⁻ is white with covariance S = H P⁻ Hᵀ + R; −½(νᵀS⁻¹ν + log|S|) accumulates the " +
      "EXACT Gaussian log-likelihood — that is how you fit Q and R by maximum likelihood. For the local-level model " +
      "(x_t = x_{t−1} + w, y = x + v) the gain converges to the fixed point K = P⁻/(P⁻ + R)."));
    root.appendChild(mathPanel(
      'p(xₜ | y₁:ₜ) ≈ Σᵢ wᵢ δ(x − xᵢ) &nbsp;&nbsp;—&nbsp; ESS = 1 / Σ wᵢ² &nbsp;&nbsp;(degenerates → resample)',
      "The bootstrap filter propagates particles through the dynamics, weights them by the likelihood of the observation, " +
      "and resamples when ESS collapses. Systematic resampling keeps variance low: one random offset u/N, evenly-spaced thresholds. " +
      "Error decays like N^(−1/2) in ANY dimension — but the number of particles needed blows up as the state dimension grows " +
      "(curse of dimensionality, Daum & Huang 2003)."));

    /* 3 · IMPLEMENTATION */
    root.appendChild(el("h2", { "data-anchor": "impl" }, "3 · Implementation (C++)"));
    root.appendChild(codeBlock("include/filter.hpp", `#pragma once
// filter.hpp - Kalman filter + bootstrap particle filter
#include <vector>
#include <cmath>
#include <random>
#include <algorithm>

namespace filt {

struct Kalman {                       // local-level model
    double x = 0, P = 1, loglik = 0;
    void step(double y, double Q, double R) {
        const double Pp = P + Q, S = Pp + R, K = Pp / S;
        const double nu = y - x;
        loglik += -0.5 * (std::log(2.0 * 3.14159265358979 * S) + nu * nu / S);
        x += K * nu; P = (1.0 - K) * Pp;
    }
};

struct ParticleFilter {               // bootstrap / SIR
    std::vector<double> x;            // particles
    std::mt19937_64 rng{42};
    explicit ParticleFilter(int N) : x(N, 0.0) {}
    double step(double y, double Q, double R, std::vector<double>* essOut) {
        std::normal_distribution<double> g(0.0, 1.0);
        for (double& p : x) p += std::sqrt(Q) * g(rng);
        std::vector<double> lw(x.size());
        double mx = -1e300;
        for (size_t i = 0; i < x.size(); ++i) {
            lw[i] = -0.5 * (y - x[i]) * (y - x[i]) / R;
            mx = std::max(mx, lw[i]);
        }
        double W = 0; std::vector<double> w(x.size());
        for (size_t i = 0; i < x.size(); ++i) { w[i] = std::exp(lw[i] - mx); W += w[i]; }
        double m = 0, sq = 0;
        for (size_t i = 0; i < x.size(); ++i) { w[i] /= W; m += w[i] * x[i]; sq += w[i] * w[i]; }
        if (essOut) essOut->push_back(1.0 / sq);
        // systematic resampling
        std::uniform_real_distribution<double> u(0.0, 1.0);
        std::vector<double> cum(x.size()); double c = 0;
        for (size_t i = 0; i < x.size(); ++i) { c += w[i]; cum[i] = c; }
        std::vector<double> nx(x.size());
        double u0 = u(rng) / x.size(); size_t j = 0;
        for (size_t i = 0; i < x.size(); ++i) {
            double uk = u0 + double(i) / x.size();
            while (j + 1 < x.size() && cum[j] < uk) ++j;
            nx[i] = x[j];
        }
        x = nx; return m;
    }
};

} // namespace filt`));
    root.appendChild(el("p", null,
      "Note the log-weights trick (subtract max before exponentiating) — the weights underflow without it, exactly as " +
      "softmax needs the same stabilization in Unit 11. Particle filters and neural nets share more numerics than you'd think."));

    /* 4 · LIVE LAB */
    root.appendChild(el("h2", { "data-anchor": "viz" }, "4 · Live Lab"));
    const viz = el("div", { class: "viz-stage" });
    viz.appendChild(el("div", { class: "viz-title" }, "Hidden random walk: raw obs vs Kalman filter vs particle filter"));
    const cv = el("canvas", { class: "viz-canvas", height: 320 });
    const readout = el("div", { class: "viz-readout" });
    viz.appendChild(cv); viz.appendChild(readout);
    root.appendChild(viz);

    const draw = (R) => {
      const Q = 0.05, T = 160, N = 600;
      const d = KF.makeData(7, Q, R, T);
      const k = KF.kalman(d.obs, Q, R);
      const p = KF.bootstrapPF(d.obs, N, Q, R, 99);
      const tt = d.truth.map((_, t) => t);
      MP.line(cv, {
        title: "local-level model: Q = " + Q.toFixed(2) + ", R = " + R.toFixed(2) + " (obs noise)",
        xlabel: "t", ylabel: "state",
        series: [
          { x: tt, y: d.truth, color: "#475569", width: 2, label: "truth (hidden)" },
          { x: tt, y: d.obs, color: "#94A3B8", width: 1, label: "observations" },
          { x: tt, y: k.est, color: MP.PAL[0], width: 2, label: "Kalman estimate" },
          { x: tt, y: p.est, color: MP.PAL[4], width: 1.5, dash: [4, 3], label: "particle estimate (N=600)" }
        ]
      });
      const eKF = k.est.reduce((a, v, t) => a + Math.abs(v - d.truth[t]), 0) / T;
      const ePF = p.est.reduce((a, v, t) => a + Math.abs(v - d.truth[t]), 0) / T;
      const essMean = p.ess.reduce((a, b) => a + b, 0) / p.ess.length;
      readout.innerHTML = "KF loglik = " + k.loglik.toFixed(1) +
        " &nbsp;·&nbsp; last gain = " + k.lastGain.toFixed(3) + " (steady-state " + KF.steadyGain(Q, R).toFixed(3) + ")" +
        " &nbsp;·&nbsp; mean |err|: KF " + eKF.toFixed(3) + " vs PF " + ePF.toFixed(3) +
        " &nbsp;·&nbsp; mean ESS = " + essMean.toFixed(0) + " / 600";
    };
    const ctr = el("div", { class: "viz-controls" });
    ctr.appendChild(slider("Observation noise R", 0.05, 2, 0.05, 0.3, draw, v => v.toFixed(2)));
    viz.appendChild(ctr);
    draw(0.3);

    /* 5 · EXERCISES */
    root.appendChild(el("h2", { "data-anchor": "ex" }, "5 · Exercises"));
    const ex = (n, q, sol) => el("div", { class: "exercise" },
      el("div", { class: "exercise-q" }, el("span", { class: "ex-num" }, "E" + n), q),
      el("details", null, el("summary", null, "Hint & solution"), el("div", { class: "sol", html: sol })));
    root.appendChild(ex(1,
      "Show that for the local-level model the gain converges to a fixed point and derive it.",
      "Fixed point: P⁻ = P + Q, P = (1−K)P⁻, K = P⁻/(P⁻ + R) ⟹ P = (1−K)(P+Q). Solving the Riccati equation gives " +
      "K* = (−Q + √(Q² + 4QR))/(2R). Verify numerically: the lab's 'last gain' converges to steadyGain(Q,R) within 1e−3."));
    root.appendChild(ex(2,
      "Why does the bootstrap filter's weight degenerate in high dimensions, and what is the standard taxonomy of fixes?",
      "With d independent observations per step, weights ∝ likelihood^d collapse to a spike (Doucet's 'curse of dimensionality'). " +
      "Fixes: better proposals (auxiliary PF, unscented PF), Rao-Blackwellization (filter the linear part with a KF, " +
      "sample only the nonlinear part), or annealed/SMC samplers. A rule of thumb: brute force dies beyond d ≈ 5–10."));
    root.appendChild(ex(3,
      "Your PF's mean ESS is 3 out of N = 10,000. Diagnose.",
      "1/R too large or Q misspecified — the likelihood is much sharper than the prior spread. Check by comparing innovation " +
      "variance to R; retune Q, or use an auxiliary proposal centered on the observation. Also confirm resampling triggers only " +
      "when ESS < N/2 (resampling too often adds path degeneracy)."));

    /* 6 · REFERENCES */
    root.appendChild(el("h2", { "data-anchor": "refs" }, "6 · References"));
    root.appendChild(refCard([
      ["Doucet, de Freitas & Gordon — Sequential Monte Carlo Methods", "The SIR/particle-filter bible.", "https://www.stats.ox.ac.uk/~doucet/smc_books.html"],
      ["Kalman's original 1960 paper", "A new approach to linear filtering and prediction problems.", "https://www.cs.unc.edu/~welch/kalman/kalmanPaper.html"],
      ["Gordon, Salmond & Smith (1993) — Novel approach to nonlinear/non-Gaussian Bayesian state estimation", "The bootstrap filter — where it all started.", "https://academic.oup.com/imajournal/article-abstract/14/4/397/701626"],
      ["Easthope & Buehler — American option pricing with near-optimal particle filters", "Filtering meets pricing.", "https://arxiv.org/abs/1809.04029"]
    ]));
  }
};