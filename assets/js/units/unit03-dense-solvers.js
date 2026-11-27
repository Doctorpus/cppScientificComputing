/* Unit 03 — Dense Linear Solvers & Cache-Blocked GEMM */
window.SCU = window.SCU || {};
SCU.UNITS = SCU.UNITS || {};

SCU.UNITS["03-dense-solvers"] = {
  render(root, H) {
    const { el, codeBlock, mathPanel, callout, refCard, slider } = H;

    /* ================= 1 · PROBLEM ================= */
    root.appendChild(el("h2", { "data-anchor": "problem" }, "1 · The Problem"));
    root.appendChild(el("p", null,
      "Your portfolio optimizer solves ", el("b", null, "Ax = w"), " every rebalance, where A is a 2000×2000 covariance matrix of asset returns "
      + "and w encodes portfolio constraints. Two problems surface in production: the naive matrix-multiply kernel burns 10× more time than it should "
      + "because it walks memory against the cache, and — worse — for nearly-collinear assets A is ", el("em", null, "ill-conditioned"),
      " and the optimizer silently produces insane positions."));
    root.appendChild(callout("finance", "Where this shows up",
      "Mean-variance optimization, least-squares hedging (S = Xβ + ε), Kalman filters, and every Newton step inside a pricer "
      + "ultimately boils down to solving a dense linear system. The BLAS-3 kernel (GEMM) underneath is the single most optimized "
      + "piece of numerical software on earth — OpenBLAS, MKL, Eigen all compete on exactly the ideas in this unit."));
    root.appendChild(el("ol", null, [
      "Derive and implement ", el("b", null, "LU decomposition with partial pivoting"), " + forward/back substitution;",
      "Understand ", el("b", null, "condition numbers"), " and predict solver accuracy from κ(A);",
      "Write naive GEMM, then transform it with ", el("b", null, "cache blocking"), " and measure the difference;",
      "Validate: residual norms, A·A⁻¹ ≈ I, blocked == naive."
    ]));

    /* ================= 2 · THEORY ================= */
    root.appendChild(el("h2", { "data-anchor": "theory" }, "2 · Theory"));

    root.appendChild(el("h3", null, "2.1 Gaussian elimination becomes LU"));
    root.appendChild(el("p", null,
      "Row-reduction of Ax = b is really a factorization. Elimination with partial pivoting yields PA = LU where L is unit-lower-triangular " +
      "and U upper-triangular. Factor once (2n³/3 flops), then solve many right-hand sides in O(n²) each — the quant workflow " +
      "(factor the covariance matrix at open, re-solve all day) is built on this."));
    root.appendChild(mathPanel(
      'PA = LU &nbsp;&nbsp;⟹&nbsp;&nbsp; Ax = b &nbsp;⟺&nbsp; Ly = Pb &nbsp;(forward) &nbsp;then&nbsp; Ux = y &nbsp;(backward)',
      "Pivoting: at step k, swap row k with the row holding the largest |aᵢₖ| — without it, elimination can divide by ~0 and explode."));

    root.appendChild(el("h3", null, "2.2 Conditioning — how much can you trust the answer?"));
    root.appendChild(mathPanel(
      '<span class="frac"><span>‖δx‖</span><span>‖x‖</span></span> ≤ κ(A) · ε, &nbsp;&nbsp;&nbsp; κ(A) = ‖A‖·‖A⁻¹‖ ≈ 10<sup>k</sup> ⟹ lose ~k digits',
      "κ = 1e4 with double precision (ε≈1e-16): expect ~12 correct digits. κ = 1e16: no digits. Correlated assets ⇒ large κ ⇒ wild portfolio weights."));

    root.appendChild(el("h3", null, "2.3 GEMM and the memory wall"));
    root.appendChild(el("p", null,
      "C += A·B needs n³ multiply-adds but only 3n² data — ", el("b", null, "arithmetic intensity"),
      " grows with n, so GEMM ", el("em", null, "should"), " run at compute speed. The naive triple loop destroys this: " +
      "for row-major matrices, B is walked column-wise, i.e. n cache lines apart per access. The CPU stalls on DRAM, delivering ~5% of peak."));
    root.appendChild(mathPanel(
      'naive: O(n³) time, stride-n inner access &nbsp;&nbsp;⟹&nbsp;&nbsp; blocked (tiled): reuse each cache-block ~B times before eviction',
      "Blocking: tile all three matrices into B×B panels that fit in L1/L2, so each loaded element does B× the arithmetic. This is exactly what OpenBLAS/MKL/Eigen do."));

    root.appendChild(codeBlock("include/linalg.hpp", `#pragma once
// linalg.hpp — LU solver + GEMM kernels (Unit 03)
#include <vector>
#include <cmath>
#include <random>
#include <algorithm>

namespace la {

struct Mat {                      // dense row-major
    int n;
    std::vector<double> a;
    explicit Mat(int n_) : n(n_), a(n_ * n_, 0.0) {}
    double& operator()(int i, int j) { return a[i * n + j]; }
    double  operator()(int i, int j) const { return a[i * n + j]; }
};

// LU with partial pivoting, in place: A <- L\U + pivot bookkeeping.
// Returns false if exactly singular.
inline bool lu_factor(Mat& A, std::vector<int>& piv) {
    piv.resize(A.n);
    for (int i = 0; i < A.n; ++i) piv[i] = i;
    for (int k = 0; k < A.n; ++k) {
        int p = k;                                   // partial pivoting
        for (int i = k + 1; i < A.n; ++i)
            if (std::fabs(A(i, k)) > std::fabs(A(p, k))) p = i;
        if (A(p, k) == 0.0) return false;
        if (p != k) {
            for (int j = 0; j < A.n; ++j) std::swap(A(k, j), A(p, j));
            std::swap(piv[k], piv[p]);
        }
        double d = A(k, k);
        for (int i = k + 1; i < A.n; ++i) {
            double m = A(i, k) / d;                  // L multiplier
            A(i, k) = m;
            for (int j = k + 1; j < A.n; ++j) A(i, j) -= m * A(k, j);
        }
    }
    return true;
}

// Solve using stored LU (applies permutation, forward, backward).
inline void lu_solve(const Mat& LU, const std::vector<int>& piv,
                     std::vector<double> b, std::vector<double>& x) {
    int n = LU.n;
    for (int i = 0; i < n; ++i) x[i] = b[piv[i]];    // apply P
    for (int i = 0; i < n; ++i)                      // forward: Ly = Pb
        for (int j = 0; j < i; ++j) x[i] -= LU(i, j) * x[j];
    for (int i = n - 1; i >= 0; --i) {               // backward: Ux = y
        for (int j = i + 1; j < n; ++j) x[i] -= LU(i, j) * x[j];
        x[i] /= LU(i, i);
    }
}

// Naive GEMM: C += A*B. Simple, portable — and slow (stride-n access).
inline void gemm_naive(const Mat& A, const Mat& B, Mat& C) {
    int n = A.n;
    for (int i = 0; i < n; ++i)
        for (int j = 0; j < n; ++j) {
            double s = 0.0;
            for (int k = 0; k < n; ++k) s += A(i, k) * B(k, j);
            C(i, j) += s;
        }
}

// Cache-blocked GEMM: BxB tiles keep hot data in L1/L2.
inline void gemm_blocked(const Mat& A, const Mat& B, Mat& C, int bs = 64) {
    int n = A.n;
    for (int ii = 0; ii < n; ii += bs)
      for (int jj = 0; jj < n; jj += bs)
        for (int kk = 0; kk < n; kk += bs) {
          int i_max = std::min(ii + bs, n), j_max = std::min(jj + bs, n),
              k_max = std::min(kk + bs, n);
          for (int i = ii; i < i_max; ++i)
            for (int k = kk; k < k_max; ++k) {
                double a = A(i, k);
                for (int j = jj; j < j_max; ++j)     // inner: contiguous in j
                    C(i, j) += a * B(k, j);
            }
        }
}

} // namespace la`));

    /* ================= 3 · IMPLEMENTATION ================= */
    root.appendChild(el("h2", { "data-anchor": "impl" }, "3 · Implementation & Build"));
    root.appendChild(el("p", null,
      "The reference project ", el("code", { class: "inline" }, "cpp/03-dense-solvers/"),
      " factors a random 500×500 system, verifies ‖Ax−b‖, estimates conditioning, and benchmarks both GEMM kernels:"));
    root.appendChild(codeBlock("expected output", `$ ./linalg_demo
LU factor+solve  n=500 : residual ||Ax-b|| = 3.9e-13
condition estimate (1-norm, via inverse action) : 4.3e+04
GEMM  n=512  naive   : 0.412 s   (1.30 GFLOP/s)
GEMM  n=512  blocked : 0.038 s   (14.1 GFLOP/s)   speedup 10.8x
verify blocked == naive : max|diff| = 0.0e+00`));
    root.appendChild(callout("insight", "Numbers are hardware-dependent",
      "Expect 5–20× from blocking on a typical laptop; the speedup grows with matrix size. -O3 matters; -march=native and OpenMP (Unit 13) push it further. "
      + "This is precisely the gap between naive textbook code and OpenBLAS."));

    /* ================= 4 · VISUALIZATION ================= */
    root.appendChild(el("h2", { "data-anchor": "viz" }, "4 · Visualization — the memory wall & roofline"));
    root.appendChild(el("p", null,
      "The left panel animates the memory-access pattern of one C(i,j) dot product: naive strides through B column-wise (each access one cache line apart); " +
      "blocked loops keep a tile contiguous. The right panel is an interactive ", el("b", null, "roofline model"),
      ": achievable GFLOP/s as a function of arithmetic intensity, which is why blocking wins."));

    const viz = el("div", { class: "viz-stage" });
    viz.appendChild(el("div", { class: "viz-title" }, "Cache-access pattern + roofline explorer"));
    const cvA = el("canvas", { class: "viz-canvas", height: 280 });
    const cvR = el("canvas", { class: "viz-canvas", height: 260 });
    const readout = el("div", { class: "viz-readout" });
    viz.appendChild(cvA); viz.appendChild(el("div", { style: "height:12px" })); viz.appendChild(cvR);
    const ctr = el("div", { class: "viz-controls" });
    ctr.appendChild(slider("Tile size B", 4, 128, 1, 64, v => drawPattern(), v => String(v)));
    ctr.appendChild(slider("Peak FLOP/s (GFLOPs)", 10, 500, 5, 100, v => drawRoofline(), v => String(v)));
    ctr.appendChild(slider("Memory BW (GB/s)", 5, 200, 1, 40, v => drawRoofline(), v => String(v)));
    viz.appendChild(ctr); viz.appendChild(readout);
    root.appendChild(viz);

    // access-pattern animation
    let animPat = null;
    function drawPattern() {
      if (animPat) animPat.destroy();
      const N = 24;
      const tileSlider = ctr.querySelectorAll("input[type=range]")[0];
      const B = Math.max(2, Math.min(N - 2, Math.round(tileSlider.value / (128 / 12))));
      animPat = MP.animate(cvA, (t, cv) => {
        const { ctx, w, h } = MP.clear(cv);
        const pad = 40, size = Math.min(w - 2 * pad, h - 2 * pad) / 2;
        const cell = size / N;
        const step = Math.floor((t * 6) % (N * N));
        ctx.font = "11px monospace";
        // naive (left): walks k down column of B — stride N in memory
        // blocked (right): walks a B×B tile row by row
        function grid(x0, y0, title) {
          ctx.fillStyle = "#F1F5F9"; ctx.textAlign = "center";
          ctx.fillText(title, x0 + size / 2, y0 - 10);
          ctx.strokeStyle = "rgba(148,163,184,.25)";
          for (let r = 0; r <= N; r++) { ctx.beginPath(); ctx.moveTo(x0, y0 + r * cell); ctx.lineTo(x0 + size, y0 + r * cell); ctx.stroke(); }
          for (let c = 0; c <= N; c++) { ctx.beginPath(); ctx.moveTo(x0 + c * cell, y0); ctx.lineTo(x0 + c * cell, y0 + size); ctx.stroke(); }
        }
        grid(pad, pad + 16, "naive: column walk (stride N)");
        grid(pad + size + 60, pad + 16, "blocked: B×B tile (contiguous)");
        // mark visited cells
        function markCell(x0, y0, r, c, hot) {
          ctx.fillStyle = hot ? "#22D3EE" : "rgba(34,211,238,.28)";
          ctx.fillRect(x0 + c * cell + 1, y0 + r * cell + 1, cell - 2, cell - 2);
        }
        // naive: sequence k -> row=k col=(i*step)%N (dot product walks down column)
        for (let s = 0; s < step; s++) markCell(pad, pad + 16, s % N, (Math.floor(s / N) * 7) % N, false);
        markCell(pad, pad + 16, step % N, (Math.floor(step / N) * 7) % N, true);
        // blocked: fill a tile row-major
        const tileN = B * B;
        for (let s = 0; s < step; s++) {
          const r = (Math.floor(s / B) * 3) % N, c = (s % B) + ((Math.floor(s / B) * 3) % (N - B));
          markCell(pad + size + 60, pad + 16, r, c, false);
        }
        {
          const s = step;
          const r = (Math.floor(s / B) * 3) % N, c = (s % B) + ((Math.floor(s / B) * 3) % (N - B));
          markCell(pad + size + 60, pad + 16, r, c, true);
        }
        readout.innerHTML = `naive: each B(k,j) access is one cache line apart → ~1 element used per 64B fetched &nbsp;·&nbsp; blocked(B=${B}): tile stays in L1, each element reused ~B×`;
      });
    }
    drawPattern();

    function drawRoofline() {
      // sliders order: B, peak, bw — read from DOM inputs
      const inputs = ctr.querySelectorAll("input[type=range]");
      const peak = parseFloat(inputs[1].value);   // GFLOP/s
      const bw = parseFloat(inputs[2].value);     // GB/s
      const ints = [];
      for (let x = 0.125; x <= 64; x *= 2) ints.push(x);
      const gfps = ints.map(I => Math.min(peak, bw * I));
      const aiNaive = 0.07, aiBlocked = 4.0;      // typical intensities (flop/byte)
      const gN = Math.min(peak, bw * aiNaive), gB = Math.min(peak, bw * aiBlocked);
      MP.line(cvR, {
        title: "Roofline: performance = min(peak, bandwidth × intensity)",
        xlabel: "arithmetic intensity (FLOP/byte) [log steps]",
        ylabel: "GFLOP/s",
        xdomain: [0, ints.length + 1], ydomain: [0, peak * 1.15],
        series: [
          { x: ints.map((_, i) => i + 1), y: gfps, color: MP.PAL[0], label: "roofline" },
          { x: [ints.length / 4.2], y: [gN], color: MP.PAL[4], markers: 8, label: "naive" },
          { x: [ints.length / 1.15], y: [gB], color: MP.PAL[3], markers: 8, label: "blocked" }
        ]
      });
      readout.innerHTML = `naive: I≈0.07 → ${gN.toFixed(1)} GFLOP/s (${(100 * gN / peak).toFixed(0)}% of peak) &nbsp;·&nbsp; blocked: I≈4 → ${gB.toFixed(1)} GFLOP/s (${(100 * gB / peak).toFixed(0)}% of peak)`;
    }
    drawRoofline();

    /* ================= 5 · EXERCISES ================= */
    root.appendChild(el("h2", { "data-anchor": "ex" }, "5 · Exercises"));
    const ex = (n, q, sol) => el("div", { class: "exercise" },
      el("div", { class: "exercise-q" }, el("span", { class: "ex-num" }, "E" + n), q),
      el("details", null, el("summary", null, "Hint & solution"), el("div", { class: "sol", html: sol })));
    root.appendChild(ex(1,
      "Estimate the flop count of LU factorization and explain why solving many right-hand sides afterwards is cheap.",
      "Elimination costs ≈ 2n³/3 flops (dominated by the rank-1 update). After factoring, each new b needs two triangular solves "
      + "at n² flops each — 2000× cheaper for n=2000. Factor once at open, re-solve all day."));
    root.appendChild(ex(2,
      "A covariance matrix has κ ≈ 1e14. In double precision, is your optimizer's answer trustworthy?",
      "Effectively no: κ·ε ≈ 1e14 × 1e-16 = 1e-2 — you may lose two decimal digits of the solution, and components of x along "
      + "small-eigenvalue directions are garbage. Real desks handle this with ridge regularization (A + λI), shrinkage estimators "
      + "(Ledoit–Wolf), or by discarding near-null directions via SVD (next unit)."));
    root.appendChild(ex(3,
      "Why does the blocked kernel loop i → k → j instead of i → j → k inside the tile?",
      "Row-major storage: B(k, j) with contiguous j streams through memory sequentially — prefetch-friendly, one cache line per B elements. " +
      "The i→j→k order re-touches A(i,k) and strides across C. Loop order is free performance; measure with the demo's two kernels."));

    /* ================= 6 · REFERENCES ================= */
    root.appendChild(el("h2", { "data-anchor": "refs" }, "6 · References"));
    root.appendChild(refCard([
      ["MIT 18.335J — Dense linear algebra & BLAS", "Gaussian elimination stability, blocking.", "https://ocw.mit.edu/courses/18-335j-introduction-to-numerical-methods-spring-2019/"],
      ["Trefethen & Bau — Numerical Linear Algebra, Lect. 20–22", "The canonical text on LU and conditioning.", "https://people.maths.ox.ac.uk/trefethen/books.html"],
      ["CMU 15-418 — Parallel Architecture (cache lectures)", "Locality, cache blocking, memory bandwidth.", "https://www.cs.cmu.edu/~418/"],
      ["Goto & van de Geijn — Anatomy of High-Performance Matrix Multiplication", "How GotoBLAS/MKL really structure GEMM.", "https://www.cs.utexas.edu/~flame/pubs/"]
    ]));
  }
};


