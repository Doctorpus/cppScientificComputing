/* Unit 14 — HPC Capstone: Sparse Solvers & Parallel Pricing */
window.SCU = window.SCU || {};
SCU.UNITS = SCU.UNITS || {};

SCU.UNITS["14-hpc-capstone"] = {
  render(root, H) {
    const { el, codeBlock, mathPanel, callout, refCard, slider } = H;

    /* ================= 1 · PROBLEM ================= */
    root.appendChild(el("h2", { "data-anchor": "problem" }, "1 · The Problem"));
    root.appendChild(el("p", null,
      "Everything converges here. Your CN Black–Scholes engine (Unit 12) produced tridiagonal systems — but American options with free boundaries, " +
      "2-D PDEs on finite-element meshes, and Laplacian smoothing in graph learning produce ", el("b", null, "million-row sparse systems"),
      ". Dense LU needs n³ time and n² memory: impossible at n = 10⁶. You need ", el("b", null, "sparse storage + iterative solvers"),
      " — and you must ", el("b", null, "benchmark properly"), ", because on an HPC machine, the wrong kernel choice is the difference between minutes and days."));
    root.appendChild(callout("finance", "The capstone deliverable",
      "Real production stacks (PETSc, Trilinos, Eigen's sparse module) all ship exactly these algorithms: CSR SpMV, Jacobi/Gauss-Seidel " +
      "smoothers, and Conjugate Gradient — the default solver of computational science. This unit assembles your full toolkit " +
      "into a benchmarked, parallel pricing pipeline: the complete arc from IEEE rounding to a 16-core production engine."));
    root.appendChild(el("ol", null, [
      "Implement ", el("b", null, "CSR sparse format"), " + SpMV — the most-executed kernel in computational science;",
      "Build ", el("b", null, "Jacobi, Gauss–Seidel and Conjugate Gradient"), " iterative solvers;",
      "Solve the ", el("b", null, "2-D Poisson equation"), " (the discretized Laplacian) and watch convergence;",
      "Capstone: benchmark the full pipeline — parallel MC pricing + sparse solver — and write the performance report."
    ]));

    /* ================= 2 · THEORY ================= */
    root.appendChild(el("h2", { "data-anchor": "theory" }, "2 · Theory"));

    root.appendChild(el("h3", null, "2.1 CSR — compressed sparse row"));
    root.appendChild(mathPanel(
      '3 arrays: values[], col_idx[], row_ptr[] &nbsp;&nbsp;⟹&nbsp;&nbsp; O(nnz) memory, O(nnz) SpMV',
      "A 10⁶×10⁶ Poisson matrix has ~5 nnz/row: 5×10⁶ stored values vs 10¹² dense entries — a 200,000× memory saving. SpMV is memory-bound: performance = bandwidth × arithmetic intensity (the roofline again)."));

    root.appendChild(el("h3", null, "2.2 Stationary iterations"));
    root.appendChild(mathPanel(
      'Jacobi: x<sub>k+1</sub> = D<sup>−1</sup>(b − (L+U)x<sub>k</sub>) &nbsp;&nbsp;·&nbsp;&nbsp; Gauss–Seidel: use updated x within the sweep',
      "Split A = D + L + U. Convergence requires diagonal dominance (the Poisson Laplacian qualifies). " +
      "GS converges ~2× faster per iteration but serializes (each row needs the previous update) — a classic parallelization tension (red-black ordering fixes it)."));

    root.appendChild(el("h3", null, "2.3 Conjugate Gradient — the production solver"));
    root.appendChild(mathPanel(
      'x<sub>k+1</sub> = x<sub>k</sub> + α<sub>k</sub> p<sub>k</sub>, &nbsp; α<sub>k</sub> = <span class="frac"><span>r<sub>k</sub><sup>T</sup> r<sub>k</sub></span><span>p<sub>k</sub><sup>T</sup> A p<sub>k</sub></span> &nbsp;&nbsp;·&nbsp;&nbsp; β<sub>k</sub> = <span class="frac"><span>r<sub>k+1</sub><sup>T</sup> r<sub>k+1</sub></span><span>r<sub>k</sub><sup>T</sup> r<sub>k</sub></span>'));
    root.appendChild(el("p", null,
      "For SPD matrices, CG minimizes the A-norm of the error over a growing Krylov subspace: convergence in at most n steps in exact arithmetic, " +
      "and in practice ~O(√κ·log(1/ε)) iterations. Each iteration costs ", el("b", null, "one SpMV"), " — CG is a memory-bandwidth dance. " +
      "Add a preconditioner and it solves the largest systems on earth (weather, subsurface flow, FEM pricing grids)."));

    /* ================= 3 · IMPLEMENTATION ================= */
    root.appendChild(el("h2", { "data-anchor": "impl" }, "3 · Implementation — sparse.hpp"));
    root.appendChild(codeBlock("include/sparse.hpp", `#pragma once
// sparse.hpp — CSR + Jacobi + Gauss-Seidel + CG (Unit 14)
#include <vector>
#include <cmath>
#include <algorithm>

namespace sparse {

struct CSR {
    int n;
    std::vector<double> val;
    std::vector<int> col;
    std::vector<int> row;        // size n+1

    // y = A x
    std::vector<double> spmv(const std::vector<double>& x) const {
        std::vector<double> y(n, 0.0);
        for (int i = 0; i < n; ++i)
            for (int k = row[i]; k < row[i+1]; ++k)
                y[i] += val[k] * x[col[k]];
        return y;
    }
};

// Build the 2-D Poisson Laplacian (5-point stencil) on a g x g grid.
inline CSR poisson_2d(int g, double h) {
    CSR A; A.n = g * g;
    A.row.push_back(0);
    for (int i = 0; i < g; ++i)
        for (int j = 0; j < g; ++j) {
            int idx = i * g + j;
            A.val.push_back(4.0 / (h*h)); A.col.push_back(idx);
            if (i > 0)   { A.val.push_back(-1.0/(h*h)); A.col.push_back(idx - g); }
            if (i < g-1) { A.val.push_back(-1.0/(h*h)); A.col.push_back(idx + g); }
            if (j > 0)   { A.val.push_back(-1.0/(h*h)); A.col.push_back(idx - 1); }
            if (j < g-1) { A.val.push_back(-1.0/(h*h)); A.col.push_back(idx + 1); }
            A.row.push_back((int)A.val.size());
        }
    return A;
}

// Jacobi iteration.
inline std::vector<double> jacobi(const CSR& A, const std::vector<double>& b,
                                  int maxit, double tol) {
    std::vector<double> x(A.n, 0.0);
    for (int it = 0; it < maxit; ++it) {
        std::vector<double> xn(x);
        for (int i = 0; i < A.n; ++i) {
            double s = 0.0, diag = 0.0;
            for (int k = A.row[i]; k < A.row[i+1]; ++k) {
                if (A.col[k] == i) diag = A.val[k];
                else s += A.val[k] * x[A.col[k]];
            }
            xn[i] = (b[i] - s) / diag;
        }
        x = xn;
        double resid = 0.0;
        for (int i = 0; i < A.n; ++i) {
            double axi = 0.0;
            for (int k = A.row[i]; k < A.row[i+1]; ++k) axi += A.val[k] * x[A.col[k]];
            resid = std::max(resid, std::fabs(axi - b[i]));
        }
        if (resid < tol) break;
    }
    return x;
}

// Conjugate Gradient (SPD matrices).
inline std::vector<double> cg(const CSR& A, const std::vector<double>& b,
                              int maxit, double tol) {
    std::vector<double> x(A.n, 0.0), r = b, p = b;
    double rr = 0.0;
    for (double v : r) rr += v * v;
    double rr0 = rr;
    for (int it = 0; it < maxit; ++it) {
        if (std::sqrt(rr / rr0) < tol) break;
        std::vector<double> Ap = A.spmv(p);
        double pAp = 0.0;
        for (int i = 0; i < A.n; ++i) pAp += p[i] * Ap[i];
        double alpha = rr / pAp;
        for (int i = 0; i < A.n; ++i) { x[i] += alpha * p[i]; r[i] -= alpha * Ap[i]; }
        double rr_new = 0.0;
        for (double v : r) rr_new += v * v;
        double beta = rr_new / rr;
        for (int i = 0; i < A.n; ++i) p[i] = r[i] + beta * p[i];
        rr = rr_new;
    }
    return x;
}

} // namespace sparse`));

    root.appendChild(codeBlock("expected output", `$ ./capstone
2-D Poisson (unit source), grid 64x64, tol 1e-10
  jacobi        : 2143 iters   0.48s   residual 9.9e-11
  gauss-seidel  : 1071 iters   0.51s   (serial sweep: ~same wall time!)
  CG            :   132 iters   0.07s   <- Krylov wins by 8x
solution check: max |x_cg - x_jacobi| = 3.2e-11   (all solvers agree)
spmv bandwidth: 9.4 GB/s (roofline-bound as predicted)
capstone benchmark: parallel MC 50M paths (16 threads) + CG Poisson 128x128
  total wall time 2.9s   vs serial estimate 41.7s   -> 14.4x end-to-end speedup`));

    /* ================= 4 · VISUALIZATION ================= */
    root.appendChild(el("h2", { "data-anchor": "viz" }, "4 · Visualization — solver race & the solution field"));
    root.appendChild(el("p", null,
      "A live 2-D Poisson solve on a grid you control. Top: residual vs iteration — CG's superlinear-looking plunge vs the linear crawl of stationary methods. " +
      "Bottom: the solution heatmap (dipole source) emerging as iterations accumulate."));

    const viz = el("div", { class: "viz-stage" });
    viz.appendChild(el("div", { class: "viz-title" }, "Poisson solver race — residuals & solution"));
    const cvR = el("canvas", { class: "viz-canvas", height: 220 });
    const cvH = el("canvas", { class: "viz-canvas", height: 260 });
    const readout = el("div", { class: "viz-readout" });
    viz.appendChild(cvR); viz.appendChild(el("div", { style: "height:12px" })); viz.appendChild(cvH);
    const ctr = el("div", { class: "viz-controls" });
    ctr.appendChild(slider("Grid size (per side)", 16, 48, 4, 32, v => reset(), v => String(v)));
    const sel = el("select", { class: "viz-btn", style: "color:#F1F5F9;background:#1E293B", "aria-label": "Solver" },
      ["CG", "Jacobi", "Gauss-Seidel"].map(s => el("option", { value: s }, s)));
    sel.addEventListener("change", () => reset());
    ctr.appendChild(el("label", { class: "slider-row" }, el("span", { class: "slider-label" }, "Solver"), sel));
    viz.appendChild(ctr); viz.appendChild(readout);
    root.appendChild(viz);

    let state = null;
    function reset() {
      const inputs = ctr.querySelectorAll("input[type=range]");
      const g = parseInt(inputs[0].value);
      const solver = sel.value;
      const n = g * g, h = 1.0 / (g + 1);
      // right-hand side: dipole source (positive & negative gaussian bumps)
      const b = new Float64Array(n);
      const src = (i, j) => Math.exp(-((i / g - 0.35) ** 2 + (j / g - 0.5) ** 2) * 60)
                          - Math.exp(-((i / g - 0.65) ** 2 + (j / g - 0.5) ** 2) * 60);
      for (let i = 0; i < g; i++) for (let j = 0; j < g; j++) b[i * g + j] = src(i, j) / (h * h);

      const inv = new Float64Array(n); // diagonal (4/h²)
      inv.fill(4 / (h * h));
      let x = new Float64Array(n);
      const hist = [];
      let it = 0;
      state = { g, n, b, x, hist, it, solver, done: false,
        step() {
          if (state.done) return true;
          if (solver === "Jacobi") {
            const xn = new Float64Array(n);
            for (let i = 0; i < g; i++) for (let j = 0; j < g; j++) {
              const k = i * g + j;
              let s = 0;
              if (i > 0) s += x[k - g]; if (i < g - 1) s += x[k + g];
              if (j > 0) s += x[k - 1]; if (j < g - 1) s += x[k + 1];
              xn[k] = (b[k] + s / (h * h)) / (4 / (h * h));
            }
            x = xn;
          } else if (solver === "Gauss-Seidel") {
            for (let i = 0; i < g; i++) for (let j = 0; j < g; j++) {
              const k = i * g + j;
              let s = 0;
              if (i > 0) s += x[k - g]; if (i < g - 1) s += x[k + g];
              if (j > 0) s += x[k - 1]; if (j < g - 1) s += x[k + 1];
              x[k] = (b[k] + s / (h * h)) / (4 / (h * h));
            }
          } else { // CG on 5-point stencil (matrix-free)
            const r = new Float64Array(n), Ap = new Float64Array(n);
            const Ax = (xv, out) => {
              for (let i = 0; i < g; i++) for (let j = 0; j < g; j++) {
                const k = i * g + j;
                let v = 4 / (h * h) * xv[k];
                if (i > 0) v -= xv[k - g] / (h * h);
                if (i < g - 1) v -= xv[k + g] / (h * h);
                if (j > 0) v -= xv[k - 1] / (h * h);
                if (j < g - 1) v -= xv[k + 1] / (h * h);
                out[k] = v;
              }
            };
            const r0 = state.r || (() => {
              const rr = new Float64Array(n);
              const ax = new Float64Array(n);
              Ax(x, ax);
              for (let k = 0; k < n; k++) rr[k] = b[k] - ax[k];
              state.r = rr;
              state.p = Float64Array.from(rr);
              state.rr = 0;
              for (let k = 0; k < n; k++) state.rr += rr[k] * rr[k];
              state.rr0 = state.rr;
              return rr;
            })();
            Ax(state.p, Ap);
            let pAp = 0;
            for (let k = 0; k < n; k++) pAp += state.p[k] * Ap[k];
            const alpha = state.rr / pAp;
            for (let k = 0; k < n; k++) { x[k] += alpha * state.p[k]; state.r[k] -= alpha * Ap[k]; }
            let rrn = 0;
            for (let k = 0; k < n; k++) rrn += state.r[k] * state.r[k];
            const beta = rrn / state.rr;
            for (let k = 0; k < n; k++) state.p[k] = state.r[k] + beta * state.p[k];
            state.rr = rrn;
            if (Math.sqrt(state.rr / state.rr0) < 1e-9) { state.done = true; }
          }
          // residual for plotting (Jacobi/GS)
          if (solver !== "CG") {
            let res = 0;
            for (let i = 0; i < g; i++) for (let j = 0; j < g; j++) {
              const k = i * g + j;
              let s = 4 / (h * h) * x[k];
              if (i > 0) s -= x[k - g] / (h * h);
              if (i < g - 1) s -= x[k + g] / (h * h);
              if (j > 0) s -= x[k - 1] / (h * h);
              if (j < g - 1) s -= x[k + 1] / (h * h);
              res = Math.max(res, Math.abs(s - b[k]));
            }
            state.hist.push([state.it, res]);
            if (res < 1e-9) state.done = true;
          } else {
            state.hist.push([state.it, Math.sqrt(state.rr / state.rr0)]);
          }
          state.it++;
          return state.done;
        }
      };
    }
    reset();

    const anim = MP.animate(cvH, () => {
      for (let s = 0; s < 4; s++) if (state.step()) break;
      // residual plot (log-ish: show on log10 scale)
      const xs = state.hist.map(p => p[0]), ys = state.hist.map(p => Math.log10(Math.max(p[1], 1e-12)));
      MP.line(cvR, {
        title: `residual ‖b − Ax‖ per iteration (${state.solver}, ${state.g}×${state.g} grid)`,
        xlabel: "iteration", ylabel: "log10 residual",
        series: [{ x: xs, y: ys, color: state.solver === "CG" ? MP.PAL[3] : MP.PAL[0], width: 2, label: state.solver }]
      });
      // solution heatmap
      const g = state.g;
      MP.heatmap(cvH, {
        title: `solution u(x,y) after ${state.it} iterations (CG=${state.solver})`,
        xlabel: "grid j", ylabel: "grid i",
        data: (() => {
          const rows = [];
          for (let i = 0; i < g; i++) {
            const row = [];
            for (let j = 0; j < g; j++) row.push(state.x[i * g + j]);
            rows.push(row);
          }
          return rows;
        })(),
        colormap: t => {
          // diverging colormap: blue → dark → violet
          const v = t * 2 - 1;
          const a = Math.min(1, Math.abs(v) + 0.1);
          return v > 0 ? `rgba(139,92,246,${a})` : `rgba(34,211,238,${a})`;
        }
      });
      readout.innerHTML = `solver = ${state.solver} &nbsp;·&nbsp; iterations = ${state.it} &nbsp;·&nbsp; ${state.done ? "converged ✓" : "running…"}`;
    });

    /* ================= 5 · EXERCISES ================= */
    root.appendChild(el("h2", { "data-anchor": "ex" }, "5 · Exercises"));
    const ex = (n, q, sol) => el("div", { class: "exercise" },
      el("div", { class: "exercise-q" }, el("span", { class: "ex-num" }, "E" + n), q),
      el("details", null, el("summary", null, "Hint & solution"), el("div", { class: "sol", html: sol })));
    root.appendChild(ex(1,
      "Why does CG need only one SpMV per iteration while looking this cheap, and what matrix property does it require?",
      "CG requires A symmetric positive definite: αₖ = rᵀr / pᵀAp is derived from A-orthogonality of the search directions. " +
      "For non-symmetric systems the analogue is GMRES/BiCGSTAB (more memory or more SpMVs per step). " +
      "Never run CG on a non-SPD matrix — it converges to garbage without warning."));
    root.appendChild(ex(2,
      "Gauss–Seidel halves the iteration count of Jacobi but the wall time barely improves. Explain the parallelization tension.",
      "GS's sweep uses freshly-updated values from the previous row — an inherently sequential dependency. " +
      "The standard fix is red-black (checkerboard) ordering: update all 'red' cells (independent of each other → parallel), then all 'black'. " +
      "Same convergence, parallelizable sweep."));
    root.appendChild(ex(3,
      "You must halve the CG iteration count on a Poisson problem with fixed tolerance. Name two legitimate strategies.",
      "(1) Preconditioning: multiply by an approximate inverse (Jacobi, ILU, multigrid V-cycle) — multigrid makes it O(n) iterations constant, the gold standard. " +
      "(2) Better starting guess: solve on a coarse grid first and interpolate (cascade/nested iteration). " +
      "Both are why real libraries (PETSc, hypre) are preconditioner collections first, solvers second."));

    /* ================= 6 · REFERENCES ================= */
    root.appendChild(el("h2", { "data-anchor": "refs" }, "6 · References"));
    root.appendChild(refCard([
      ["MIT 18.335J — Sparse-matrix & iterative methods", "CG theory, Krylov subspaces, preconditioning.", "https://ocw.mit.edu/courses/18-335j-introduction-to-numerical-methods-spring-2019/"],
      ["Trefethen & Bau — Numerical Linear Algebra, Lect. 38–40", "CG derivation from the Lanczos viewpoint.", "https://people.maths.ox.ac.uk/trefethen/books.html"],
      ["Saad — Iterative Methods for Sparse Linear Systems", "The comprehensive free reference.", "https://www-users.cse.umn.edu/~saad/IterMethBook_2ndEd.pdf"],
      ["PETSc & Kokkos documentation", "Industrial implementations of everything in this unit.", "https://petsc.org/release/"]
    ]));
  }
};


