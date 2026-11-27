/* Unit 04 — Eigenvalues, SVD & PCA */
window.SCU = window.SCU || {};
SCU.UNITS = SCU.UNITS || {};

SCU.UNITS["04-eig-svd-pca"] = {
  render(root, H) {
    const { el, codeBlock, mathPanel, callout, refCard, slider } = H;

    /* ================= 1 · PROBLEM ================= */
    root.appendChild(el("h2", { "data-anchor": "problem" }, "1 · The Problem"));
    root.appendChild(el("p", null,
      "You are handed daily returns of ", el("b", null, "500 stocks over 2 years"),
      " — a 500×500 covariance matrix with ~125k distinct entries. Risk models cannot use it raw: it is noisy, near-singular, and 99% of its " +
      "structure is concentrated in a handful of directions (the market factor, sectors, style factors). ", el("b", null, "PCA"),
      " finds those directions. Underneath, it is an eigenvalue problem — and solving eigenvalue problems fast is a billion-dollar industry (PageRank, spectral clustering, PCA in every ML pipeline)."));
    root.appendChild(callout("ai", "Where this shows up",
      "PCA for dimensionality reduction (faces, embeddings, factors), PageRank (power iteration!), spectral clustering, " +
      "the covariance eigendecomposition inside whitening/ICA, and low-rank approximation of weight matrices. " +
      "The same math prices the risk of your equity book."));
    root.appendChild(el("ol", null, [
      "Implement ", el("b", null, "power iteration"), " with ", el("b", null, "deflation"), " to extract the top-k eigenpairs of a symmetric matrix;",
      "Understand the ", el("b", null, "SVD"), " and its relationship to PCA;",
      "Build a working ", el("b", null, "PCA class"), ": center → covariance → eigenpairs → project → variance explained;",
      "Explore it live below on synthetic market data."
    ]));

    /* ================= 2 · THEORY ================= */
    root.appendChild(el("h2", { "data-anchor": "theory" }, "2 · Theory"));

    root.appendChild(el("h3", null, "2.1 Eigenpairs and the power method"));
    root.appendChild(mathPanel(
      'A v = λ v &nbsp;&nbsp;⟹&nbsp;&nbsp; A<sup>k</sup> x₀ ≈ λ₁<sup>k</sup> (v₁ᵀx₀) v₁ &nbsp;&nbsp;(λ₁ largest)',
      "Repeated multiplication stretches the dominant-eigenvalue direction. Normalize each step (else overflow), and the iterate converges to v₁ — linearly, at rate |λ₂/λ₁|. That is the whole algorithm."));
    root.appendChild(el("p", null,
      "The ", el("b", null, "Rayleigh quotient"), " xᵀAx / xᵀx converges twice as fast as the iterate itself and gives the eigenvalue estimate. " +
      "Convergence is geometric — doubling precision needs a constant number of extra steps when the spectral gap λ₁/λ₂ is healthy."));
    root.appendChild(el("p", null,
      "To get the 2nd, 3rd, … eigenvectors: ", el("b", null, "deflation"),
      " — remove the discovered direction, A′ = A − λ₁ v₁ v₁ᵀ (symmetric case), and repeat. Simple, and exact for symmetric matrices."));

    root.appendChild(el("h3", null, "2.2 SVD — the matrix factorization"));
    root.appendChild(mathPanel(
      'X = U Σ V<sup>T</sup> &nbsp;&nbsp;⟹&nbsp;&nbsp; X<sup>T</sup>X = V Σ² V<sup>T</sup>',
      "SVD factors any matrix into orthogonal directions (V: rowspace, U: columnspace) and singular values Σ. The right singular vectors of the data matrix X are exactly the eigenvectors of the covariance XᵀX — this identity is PCA."));

    root.appendChild(el("h3", null, "2.3 PCA recipe"));
    root.appendChild(el("ol", null, [
      "Center the data (subtract column means);",
      "Compute covariance C = XᵀX / (n−1);",
      "Eigendecompose C → eigenvalues = variances along each principal axis;",
      "Project: Z = X·Vₖ keeps the top-k directions — the ", el("b", null, "explained variance ratio"), " is Σλᵢ(top-k)/Σλ(all)."
    ]));
    root.appendChild(callout("insight", "Why risk models love PCA",
      "For equities, the first eigenvector is essentially the market (all stocks moving together); the next few encode sectors/value/momentum. " +
      "Keeping ~10 factors out of 500 explains ~60–80% of variance — that is a factor risk model. Noise lives in the small eigenvalues, " +
      "which is also why shrinking them (Ledoit–Wolf) stabilizes covariance estimates."));

    /* ================= 3 · IMPLEMENTATION ================= */
    root.appendChild(el("h2", { "data-anchor": "impl" }, "3 · Implementation — power iteration & the PCA class"));
    root.appendChild(codeBlock("include/pca.hpp", `#pragma once
// pca.hpp — symmetric eigensolvers + PCA (Unit 04)
#include <vector>
#include <cmath>
#include <numeric>
#include <random>
#include <algorithm>

namespace ml {

using Vec = std::vector<double>;
using Mat = std::vector<Vec>;            // Mat[i][j], row-major

// Power iteration on symmetric A: returns (eigenvalue, eigenvector).
inline std::pair<double, Vec> power_iteration(const Mat& A,
        unsigned seed = 42, int maxit = 500, double tol = 1e-14) {
    int n = (int)A.size();
    std::mt19937 rng(seed);
    std::uniform_real_distribution<double> dist(-1.0, 1.0);
    Vec v(n);
    for (double& x : v) x = dist(rng);

    double lambda = 0.0;
    for (int it = 0; it < maxit; ++it) {
        Vec Av(n, 0.0);
        for (int i = 0; i < n; ++i)
            for (int j = 0; j < n; ++j) Av[i] += A[i][j] * v[j];
        double norm = std::sqrt(std::inner_product(Av.begin(), Av.end(), Av.begin(), 0.0));
        for (int i = 0; i < n; ++i) Av[i] /= norm;
        double diff = 0.0;
        for (int i = 0; i < n; ++i) diff = std::max(diff, std::fabs(Av[i] - v[i]));
        v = Av;
        if (diff < tol) break;
    }
    // Rayleigh quotient x^T A x / x^T x gives the eigenvalue
    Vec Av(n, 0.0);
    for (int i = 0; i < n; ++i)
        for (int j = 0; j < n; ++j) Av[i] += A[i][j] * v[j];
    lambda = std::inner_product(v.begin(), v.end(), Av.begin(), 0.0);
    return { lambda, v };
}

// Top-k eigenpairs of symmetric A via power iteration + deflation.
inline std::vector<std::pair<double, Vec>> eig_topk(Mat A, int k) {
    std::vector<std::pair<double, Vec>> out;
    for (int m = 0; m < k; ++m) {
        auto [lambda, v] = power_iteration(A, 42 + m);
        out.emplace_back(lambda, v);
        for (int i = 0; i < (int)A.size(); ++i)        // deflate
            for (int j = 0; j < (int)A.size(); ++j)
                A[i][j] -= lambda * v[i] * v[j];
    }
    return out;
}

// PCA: center -> covariance -> top-k eigenpairs -> project.
struct PCA {
    Vec mean;
    std::vector<std::pair<double, Vec>> components;    // (eigenvalue, eigvec)
    int k;

    PCA(const Mat& X, int k_) : k(k_) {                // X: n_samples x n_features
        int n = (int)X.size(), d = (int)X[0].size();
        mean.assign(d, 0.0);
        for (const Vec& row : X)
            for (int j = 0; j < d; ++j) mean[j] += row[j] / n;
        Mat C(d, Vec(d, 0.0));                          // covariance
        for (const Vec& row : X)
            for (int i = 0; i < d; ++i)
                for (int j = 0; j < d; ++j)
                    C[i][j] += (row[i] - mean[i]) * (row[j] - mean[j]) / (n - 1);
        components = eig_topk(C, k);
    }

    Vec project(const Vec& x) const {                  // into k-dim space
        Vec z(k, 0.0);
        for (int c = 0; c < k; ++c)
            for (std::size_t j = 0; j < x.size(); ++j)
                z[c] += (x[j] - mean[j]) * components[c].second[j];
        return z;
    }

    double explained_ratio(int total_var = -1) const { // of top-k vs total
        double top = 0.0;
        for (auto& [l, v] : components) top += l;
        if (total_var < 0) return 1.0;                 // caller may pass trace
        return top / total_var;
    }
};

} // namespace ml`));

    root.appendChild(el("p", null, "Full project with demo and tests in ", el("code", { class: "inline" }, "cpp/04-eig-svd-pca/"),
      ". The demo builds a two-factor return panel (market + sector), runs PCA, and checks it recovers the factors:"));
    root.appendChild(codeBlock("expected output", `$ ./pca_demo
synthetic panel: 500 days x 10 stocks (market beta + sector + noise)
eigenvalues (top 4): 9.412e-04  2.103e-04  3.97e-05  2.81e-05
explained variance  top-1: 74.9%   top-2: 91.6%
PC1 loadings vs true market betas : corr = 0.9993
PCA of MNIST-like digits (8x8): top-20 of 64 dims explain 82.4%`));

    /* ================= 4 · VISUALIZATION ================= */
    root.appendChild(el("h2", { "data-anchor": "viz" }, "4 · Visualization — PCA projector"));
    root.appendChild(el("p", null,
      "A live 2-D point cloud (two correlated 'assets'). Drag the correlation slider and watch the principal axes rotate: " +
      "the first axis always chases the direction of maximum variance — exactly what PCA computes in 500 dimensions."));

    const viz = el("div", { class: "viz-stage" });
    viz.appendChild(el("div", { class: "viz-title" }, "PCA on synthetic market data — principal axes live"));
    const cv = el("canvas", { class: "viz-canvas", height: 340 });
    const readout = el("div", { class: "viz-readout" });
    viz.appendChild(cv);
    const ctr = el("div", { class: "viz-controls" });
    ctr.appendChild(slider("Correlation ρ", -0.95, 0.95, 0.05, 0.7, v => draw(), v => v.toFixed(2)));
    ctr.appendChild(slider("Spread σ₂/σ₁", 0.2, 2, 0.1, 0.6, v => draw(), v => v.toFixed(1)));
    const btn = el("button", { class: "viz-btn", type: "button", onclick: () => { seed = (seed * 16807) % 2147483647; draw(); } }, "↻ Regenerate data");
    ctr.appendChild(btn);
    viz.appendChild(ctr); viz.appendChild(readout);
    root.appendChild(viz);

    let seed = 987654321;
    function rand() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
    function gauss() {  // Box-Muller (preview of Unit 08!)
      const u1 = Math.max(rand(), 1e-12), u2 = rand();
      return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    }
    let pts = [];
    function makeData(rho, ratio) {
      pts = [];
      for (let i = 0; i < 350; i++) {
        const z1 = gauss(), z2 = gauss();
        const s1 = 1.0, s2 = ratio;
        // correlated bivariate normal via Cholesky: x = s1*z1, y = rho*x + s2*sqrt(1-rho^2)*z2
        const x = s1 * z1;
        const y = rho * s1 * z1 + s2 * Math.sqrt(1 - rho * rho) * z2;
        pts.push({ x, y });
      }
    }
    function draw() {
      const inputs = ctr.querySelectorAll("input[type=range]");
      const rho = parseFloat(inputs[0].value), ratio = parseFloat(inputs[1].value);
      makeData(rho, ratio);
      // compute PCA in JS
      const n = pts.length;
      const mx = pts.reduce((a, p) => a + p.x, 0) / n, my = pts.reduce((a, p) => a + p.y, 0) / n;
      let cxx = 0, cyy = 0, cxy = 0;
      for (const p of pts) { cxx += (p.x - mx) ** 2 / (n - 1); cyy += (p.y - my) ** 2 / (n - 1); cxy += (p.x - mx) * (p.y - my) / (n - 1); }
      // eigenvalues of 2x2 symmetric
      const tr = cxx + cyy, det = cxx * cyy - cxy * cxy;
      const disc = Math.sqrt(Math.max(0, tr * tr / 4 - det));
      const l1 = tr / 2 + disc, l2 = Math.max(0, tr / 2 - disc);
      let ang = 0.5 * Math.atan2(2 * cxy, cxx - cyy);
      if (l1 < l2) ang += Math.PI / 2;
      const s = 2.2 * Math.sqrt(l1), s2v = 2.2 * Math.sqrt(l2);
      MP.scatter(cv, {
        title: "returns cloud + principal axes (length ∝ √eigenvalue)",
        xlabel: "asset A return", ylabel: "asset B return",
        xdomain: [-4, 4], ydomain: [-4, 4],
        points: pts.map(p => ({ x: p.x, y: p.y, r: 2.6, color: "#64748B", alpha: 0.6 })),
        series: [
          { x: [mx - s * Math.cos(ang), mx + s * Math.cos(ang)], y: [my - s * Math.sin(ang), my + s * Math.sin(ang)], color: MP.PAL[0], width: 3, label: "PC1" },
          { x: [mx - s2v * Math.cos(ang + Math.PI / 2), mx + s2v * Math.cos(ang + Math.PI / 2)], y: [my - s2v * Math.sin(ang + Math.PI / 2), my + s2v * Math.sin(ang + Math.PI / 2)], color: MP.PAL[1], width: 3, label: "PC2" },
          { x: [mx], y: [my], color: MP.PAL[2], markers: 6, label: "mean" }
        ]
      });
      readout.innerHTML = `λ₁ = ${l1.toFixed(3)} &nbsp;·&nbsp; λ₂ = ${l2.toFixed(3)} &nbsp;·&nbsp; variance explained by PC1 = ${(100 * l1 / (l1 + l2)).toFixed(1)}% &nbsp;·&nbsp; PC1 angle = ${(ang * 180 / Math.PI).toFixed(1)}°`;
    }
    draw();

    /* ================= 5 · EXERCISES ================= */
    root.appendChild(el("h2", { "data-anchor": "ex" }, "5 · Exercises"));
    const ex = (n, q, sol) => el("div", { class: "exercise" },
      el("div", { class: "exercise-q" }, el("span", { class: "ex-num" }, "E" + n), q),
      el("details", null, el("summary", null, "Hint & solution"), el("div", { class: "sol", html: sol })));
    root.appendChild(ex(1,
      "Power iteration fails when |λ₁| = |λ₂| but v₁ ≠ v₂. Give a matrix where this happens and describe the symptom.",
      "A = [[0,1],[1,0]] (eigenvalues +1, −1). The iterate oscillates between two directions instead of converging. " +
      "Fixes: shift the spectrum (A + cI) to break the tie, or use orthogonal iteration / QR algorithm — the production method."));
    root.appendChild(ex(2,
      "Why is deflation exact for symmetric matrices but imperfect in general?",
      "For symmetric A, eigenvectors are orthogonal, so A′ = A − λ₁v₁v₁ᵀ annihilates v₁ while leaving other eigendirections intact — " +
      "the spectrum simply loses λ₁. For non-symmetric matrices eigenvectors are not orthogonal; the rank-one update perturbs the remaining spectrum, so errors compound."));
    root.appendChild(ex(3,
      "Your 500-stock covariance PCA shows PC1 = 41%, PC2 = 38%, PC3 = 2%, … Why is that pattern suspicious?",
      "Two near-equal dominant components suggest the panel is really two disjoint clusters (e.g. two asset classes merged) — or a data error " +
      "(prices not adjusted, one stock's series repeated). PCA is also the cheapest anomaly detector in your toolkit: eigenvalue spectra reveal structure you did not expect."));

    /* ================= 6 · REFERENCES ================= */
    root.appendChild(el("h2", { "data-anchor": "refs" }, "6 · References"));
    root.appendChild(refCard([
      ["MIT 18.335J — SVD & eigenvalue algorithms", "Power method, QR iteration, SVD theory.", "https://ocw.mit.edu/courses/18-335j-introduction-to-numerical-methods-spring-2019/"],
      ["Trefethen & Bau — Numerical Linear Algebra, Lect. 24–31", "The canonical eigenvalue-problem text.", "https://people.maths.ox.ac.uk/trefethen/books.html"],
      ["Jolliffe — Principal Component Analysis", "The statistics reference for PCA in practice.", "https://link.springer.com/book/10.1007/b150496"],
      ["Ledoit & Wolf — Honey, I Shrunk the Sample Covariance Matrix", "Shrinkage for the noisy small-eigenvalue bulk.", "https://ssrn.com/abstract=633138"]
    ]));
  }
};


