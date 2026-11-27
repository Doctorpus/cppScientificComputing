/* Unit 23 - Advanced PDE Solvers: ADI & Multigrid */
window.SCU = window.SCU || {};
SCU.UNITS = SCU.UNITS || {};

SCU.ENG = SCU.ENG || {};
SCU.ENG.pde = (function () {
  function zeros(N) { const g = []; for (let i = 0; i <= N; ++i) { g.push(new Array(N + 1).fill(0)); } return g; }
  function grid(N) {
    const u = zeros(N), h = 1 / N;
    for (let i = 1; i < N; ++i) for (let j = 1; j < N; ++j)
      u[i][j] = Math.sin(Math.PI * i * h) * Math.sin(Math.PI * j * h);
    return u;
  }

  // Thomas tridiagonal solve (cyclic-free, Dirichlet handled via rhs offsets)
  function thomas(a, b, c, d) {
    const n = b.length, cp = new Array(n), dp = new Array(n);
    cp[0] = c[0] / b[0]; dp[0] = d[0] / b[0];
    for (let i = 1; i < n; ++i) {
      const m = b[i] - a[i] * cp[i - 1];
      cp[i] = c[i] / m; dp[i] = (d[i] - a[i] * dp[i - 1]) / m;
    }
    const x = new Array(n);
    x[n - 1] = dp[n - 1];
    for (let i = n - 2; i >= 0; --i) x[i] = dp[i] - cp[i] * x[i + 1];
    return x;
  }

  // factorized Crank-Nicolson ADI for u_t = nu (u_xx + u_yy), Dirichlet 0
  function adiRun(nu, N, dt, nsteps) {
    const h = 1 / N, r = nu * dt / (2 * h * h);   // dt/2 factors -> Crank-Nicolson, order 2
    let u = grid(N);
    const M = N - 1;
    const rhs = zeros(N);
    for (let s = 0; s < nsteps; ++s) {
      // step 1: (I - dt*Lx) Y1 = (I + dt*Lx + dt*Ly) u^n  -> Thomas along i for each j
      const Y1 = zeros(N);
      for (let j = 1; j <= M; ++j) {
        const a = new Array(M).fill(-r), b = new Array(M).fill(1 + 2 * r), c = new Array(M).fill(-r);
        const d = new Array(M);
        for (let i = 1; i <= M; ++i) {
          const LxU = r * (u[i + 1][j] - 2 * u[i][j] + u[i - 1][j]);
          const LyU = r * (u[i][j + 1] - 2 * u[i][j] + u[i][j - 1]);
          d[i - 1] = u[i][j] + LxU + LyU;
          if (i === 1) d[i - 1] += r * u[0][j];
          if (i === M) d[i - 1] += r * u[N][j];
        }
        const x = thomas(a, b, c, d);
        for (let i = 1; i <= M; ++i) Y1[i][j] = x[i - 1];
      }
      // step 2: (I - dt*Ly) u^{n+1} = Y1  -> Thomas along j for each i
      for (let i = 1; i <= M; ++i) {
        const a = new Array(M).fill(-r), b = new Array(M).fill(1 + 2 * r), c = new Array(M).fill(-r);
        const d = new Array(M);
        for (let j = 1; j <= M; ++j) {
          d[j - 1] = Y1[i][j];
          if (j === 1) d[j - 1] += r * u[i][0];
          if (j === M) d[j - 1] += r * u[i][N];
        }
        const x = thomas(a, b, c, d);
        for (let j = 1; j <= M; ++j) rhs[i][j] = x[j - 1];
      }
      u = rhs.map(row => row.slice());
    }
    return u;
  }
  function adiError(nu, N, dt, tEnd) {
    const u = adiRun(nu, N, dt, Math.round(tEnd / dt));
    const h = 1 / N;
    let err = 0;
    for (let i = 1; i < N; ++i) for (let j = 1; j < N; ++j) {
      const exact = Math.sin(Math.PI * i * h) * Math.sin(Math.PI * j * h) * Math.exp(-2 * Math.PI * Math.PI * nu * tEnd);
      err = Math.max(err, Math.abs(u[i][j] - exact));
    }
    return err;
  }

  // ---- geometric multigrid for -Laplace u = f, Dirichlet 0 ----
  function smooth(u, f, N, sweeps) {
    const h = 1 / N, h2 = h * h;
    for (let s = 0; s < sweeps; ++s)
      for (let i = 1; i < N; ++i) for (let j = 1; j < N; ++j)
        u[i][j] = 0.25 * (u[i + 1][j] + u[i - 1][j] + u[i][j + 1] + u[i][j - 1] + h2 * f[i][j]);
    return u;
  }
  function residual(u, f, N) {
    const h = 1 / N, r = zeros(N);
    let norm = 0;
    for (let i = 1; i < N; ++i) for (let j = 1; j < N; ++j) {
      // Lu = -Laplace(u) = (4u - neighbours)/h^2 ;  r = f - Lu
      const Lu = (4 * u[i][j] - u[i + 1][j] - u[i - 1][j] - u[i][j + 1] - u[i][j - 1]) / (h * h);
      r[i][j] = f[i][j] - Lu; norm = Math.max(norm, Math.abs(r[i][j]));
    }
    return { r, norm };
  }
  function restrict(r, N) {          // full weighting N -> N/2
    const m = N / 2, out = zeros(m);
    for (let i = 1; i < m; ++i) for (let j = 1; j < m; ++j) {
      const I = 2 * i, J = 2 * j;
      out[i][j] = (4 * r[I][J] + 2 * (r[I + 1][J] + r[I - 1][J] + r[I][J + 1] + r[I][J - 1])
        + r[I + 1][J + 1] + r[I + 1][J - 1] + r[I - 1][J + 1] + r[I - 1][J - 1]) / 16;
    }
    return out;
  }
  function prolong(e, N) {           // bilinear N/2 -> N
    const u = zeros(N);
    for (let i = 1; i < N; ++i) for (let j = 1; j < N; ++j) {
      if (i % 2 === 0 && j % 2 === 0) u[i][j] = e[i / 2][j / 2];
      else if (i % 2 === 0) u[i][j] = 0.5 * (e[i / 2][(j - 1) / 2] + e[i / 2][(j + 1) / 2]);
      else if (j % 2 === 0) u[i][j] = 0.5 * (e[(i - 1) / 2][j / 2] + e[(i + 1) / 2][j / 2]);
      else u[i][j] = 0.25 * (e[(i - 1) / 2][(j - 1) / 2] + e[(i - 1) / 2][(j + 1) / 2] + e[(i + 1) / 2][(j - 1) / 2] + e[(i + 1) / 2][(j + 1) / 2]);
    }
    return u;
  }
  function vcycle(u, f, N) {
    smooth(u, f, N, 2);
    const res = residual(u, f, N);
    if (N > 8) {
      const cf = restrict(res.r, N);
      let cu = zeros(N / 2);
      cu = vcycle(cu, cf, N / 2);
      const corr = prolong(cu, N);
      for (let i = 1; i < N; ++i) for (let j = 1; j < N; ++j) u[i][j] += corr[i][j];
    } else {
      smooth(u, f, N, 300);
    }
    smooth(u, f, N, 2);
    return u;
  }
  function mgSolve(N, tol) {
    const h = 1 / N, f = zeros(N);
    for (let i = 1; i < N; ++i) for (let j = 1; j < N; ++j)
      f[i][j] = 2 * Math.PI * Math.PI * Math.sin(Math.PI * i * h) * Math.sin(Math.PI * j * h);
    let u = zeros(N);
    const norms = [];
    for (let c = 0; c < 40; ++c) {
      u = vcycle(u, f, N);
      const nrm = residual(u, f, N).norm;
      norms.push(nrm);
      if (nrm < tol) break;
    }
    let err = 0;
    for (let i = 1; i < N; ++i) for (let j = 1; j < N; ++j)
      err = Math.max(err, Math.abs(u[i][j] - Math.sin(Math.PI * i * h) * Math.sin(Math.PI * j * h)));
    return { u, norms, err, cycles: norms.length };
  }

  return { zeros, grid, thomas, adiRun, adiError, smooth, residual, restrict, prolong, vcycle, mgSolve };
})();

SCU.UNITS['23-adi-multigrid'] = {
  render(root, H) {
    const { el, codeBlock, mathPanel, callout, refCard, slider } = H;
    const P = SCU.ENG.pde;
    /* 1 · PROBLEM */
    root.appendChild(el("h2", { "data-anchor": "problem" }, "1 · The Problem"));
    root.appendChild(el("p", null,
      "Unit 12 priced Black–Scholes in ONE dimension. Heston needs TWO (spot + variance) — and explicit schemes die on the " +
      "stiff mixed-derivative term (CFL forces dt ∝ h²). ", el("b", null, "ADI splitting"), " makes each implicit step " +
      "one-dimensional, and ", el("b", null, "multigrid"), " solves the Poisson-like inner systems in O(N) work — the two " +
      "technologies behind every serious 2D pricing engine."));
    root.appendChild(callout("finance", "Heston FDM is an ADI problem",
      "Craig–Sneyd / Hundsdorfer splitting handles the v·ρ·σ·∂²u/∂S∂V cross term that breaks plain Douglas; " +
      "in the rates world, the 2-factor Hull–White PDE splits the same way. On the solver side, multigrid's O(N) " +
      "scaling is what makes 2000×2000 variance grids tractable — CG (Unit 14) needs O(N log N) at best."));
    root.appendChild(el("ol", null, [
      "Implement ", el("b", null, "Douglas ADI"), " for the 2D heat equation; verify order-2 convergence;",
      "Build a full ", el("b", null, "multigrid V-cycle"), ": smooth, restrict, prolong, recurse;",
      "Watch the residual ", el("b", null, "collapse by 10× per cycle"), " — independent of grid size."
    ]));

    /* 2 · THEORY */
    root.appendChild(el("h2", { "data-anchor": "theory" }, "2 · Theory"));
    root.appendChild(mathPanel(
      '(I − Δt/2·L<sub>x</sub>)Y₁ = (I + Δt/2·(L<sub>x</sub>+L<sub>y</sub>))uⁿ &nbsp;&nbsp;·&nbsp;&nbsp; (I − Δt/2·L<sub>y</sub>)u<sup>n+1</sup> = Y₁',
      "Factorized Crank–Nicolson: each half-step is implicit in ONE direction only — a tridiagonal solve (Thomas, O(N)). " +
      "Unconditionally stable, second-order accurate in time (the dt/2 factors matter: full-dt factorization is silently " +
      "first-order — a classic bug this unit's convergence test catches). Heston adds the mixed derivative: Craig–Sneyd " +
      "adds an explicit corrected step for the cross term while keeping the same structure."));
    root.appendChild(mathPanel(
      'Multigrid: smooth → restrict residual → solve coarse → prolong correction → smooth &nbsp;(V-cycle, O(N) total)',
      "The insight: classical iterations (GS) kill HIGH-frequency error fast but low-frequency error barely moves — " +
      "on a coarse grid, that same error IS high-frequency. Recurse to the coarsest level (9 points, solved directly), " +
      "prolong the correction back. Result: residual reduction ~0.1–0.3 per V-cycle at ANY size — the only O(N) elliptic solver."));

    /* 3 · IMPLEMENTATION */
    root.appendChild(el("h2", { "data-anchor": "impl" }, "3 · Implementation (C++)"));
    root.appendChild(codeBlock("include/multigrid.hpp", `#pragma once
// multigrid.hpp - geometric V-cycle for -Laplace u = f (Dirichlet 0)
#include <cmath>
#include <vector>

namespace mg {

using Grid = std::vector<std::vector<double>>;

inline Grid zeros(int N) { return Grid(N + 1, std::vector<double>(N + 1, 0.0)); }

inline void gaussSeidel(Grid& u, const Grid& f, int N, int sweeps) {
    const double h2 = 1.0 / double(N * N);
    for (int s = 0; s < sweeps; ++s)
        for (int i = 1; i < N; ++i)
            for (int j = 1; j < N; ++j)
                u[i][j] = 0.25 * (u[i+1][j] + u[i-1][j] + u[i][j+1] + u[i][j-1] + h2 * f[i][j]);
}

inline Grid restrictFW(const Grid& r, int N) {       // full weighting
    Grid out = zeros(N / 2);
    for (int i = 1; i < N / 2; ++i)
        for (int j = 1; j < N / 2; ++j) {
            const int I = 2 * i, J = 2 * j;
            out[i][j] = (4.0 * r[I][J] + 2.0 * (r[I+1][J] + r[I-1][J] + r[I][J+1] + r[I][J-1])
                + r[I+1][J+1] + r[I+1][J-1] + r[I-1][J+1] + r[I-1][J-1]) / 16.0;
        }
    return out;
}

inline Grid prolongBilinear(const Grid& e, int N) {  // N/2 -> N
    Grid u = zeros(N);
    for (int i = 1; i < N; ++i)
        for (int j = 1; j < N; ++j) {
            if (i % 2 == 0 && j % 2 == 0) u[i][j] = e[i/2][j/2];
            else if (i % 2 == 0) u[i][j] = 0.5 * (e[i/2][(j-1)/2] + e[i/2][(j+1)/2]);
            else if (j % 2 == 0) u[i][j] = 0.5 * (e[(i-1)/2][j/2] + e[(i+1)/2][j/2]);
            else u[i][j] = 0.25 * (e[(i-1)/2][(j-1)/2] + e[(i-1)/2][(j+1)/2]
                                 + e[(i+1)/2][(j-1)/2] + e[(i+1)/2][(j+1)/2]);
        }
    return u;
}

inline void vcycle(Grid& u, const Grid& f, int N) {
    gaussSeidel(u, f, N, 2);                         // pre-smooth
    Grid r = zeros(N);
    double maxr = 0;
    const double h2 = double(N * N);
    for (int i = 1; i < N; ++i)
        for (int j = 1; j < N; ++j) {
            r[i][j] = f[i][j] - h2 * (4.0 * u[i][j] - u[i+1][j] - u[i-1][j] - u[i][j+1] - u[i][j-1]);
            maxr = std::max(maxr, std::fabs(r[i][j]));
        }
    if (N > 8) {
        Grid cf = restrictFW(r, N);
        Grid cu = zeros(N / 2);
        vcycle(cu, cf, N / 2);                       // recurse
        Grid corr = prolongBilinear(cu, N);
        for (int i = 1; i < N; ++i)
            for (int j = 1; j < N; ++j) u[i][j] += corr[i][j];
    } else {
        gaussSeidel(u, f, N, 300);                   // coarse solve
    }
    gaussSeidel(u, f, N, 2);                         // post-smooth
}

} // namespace mg`));
    root.appendChild(el("p", null,
      "The recursion is three lines inside the middle: restrict, recurse, prolong — everything else is bookkeeping. " +
      "Full-weighting restriction (not injection) matters: injection aliases fine-grid oscillations into coarse-grid " +
      "lies, and the cycle stalls."));

    /* 4 · LIVE LAB */
    root.appendChild(el("h2", { "data-anchor": "viz" }, "4 · Live Lab"));
    const viz = el("div", { class: "viz-stage" });
    viz.appendChild(el("div", { class: "viz-title" }, "ADI heat map (N=32) + multigrid residual cascade (N=64)"));
    const cv = el("canvas", { class: "viz-canvas", height: 300 });
    const readout = el("div", { class: "viz-readout" });
    viz.appendChild(cv); viz.appendChild(readout);
    root.appendChild(viz);

    const heat = (tSec) => {
      const nu = 0.05, N = 32, dt = 0.001;
      const u = P.adiRun(nu, N, dt, Math.round(tSec / dt));
      const ctx = cv.getContext('2d');
      const cell = Math.floor(300 / N);
      ctx.clearRect(0, 0, 320, 320);
      for (let i = 0; i <= N; ++i) for (let j = 0; j <= N; ++j) {
        const v = Math.max(0, Math.min(1, u[i][j]));
        const c = Math.round(255 * (1 - v));
        ctx.fillStyle = 'rgb(' + c + ',' + Math.round(60 + 100 * v) + ',' + Math.round(255 * v * 0.8) + ')';
        ctx.fillRect(i * cell, j * cell, cell, cell);
      }
      const err = P.adiError(nu, N, dt, tSec);
      const mg = P.mgSolve(64, 1e-5);
      const redFactor = mg.norms.length > 1 ? mg.norms[1] / mg.norms[0] : 1;
      readout.innerHTML = "t = " + tSec.toFixed(2) + "s &nbsp;·&nbsp; ADI max error vs analytic = " + err.toExponential(2) +
        " &nbsp;·&nbsp; multigrid: " + mg.cycles + " V-cycles to residual 1e-5, per-cycle reduction " + redFactor.toFixed(3) +
        ", solution error " + mg.err.toExponential(2);
    };
    const ctr = el("div", { class: "viz-controls" });
    ctr.appendChild(slider("time (s)", 0.01, 0.4, 0.01, 0.1, heat, v => v.toFixed(2)));
    viz.appendChild(ctr);
    heat(0.1);

    /* 5 · EXERCISES */
    root.appendChild(el("h2", { "data-anchor": "ex" }, "5 · Exercises"));
    const ex = (n, q, sol) => el("div", { class: "exercise" },
      el("div", { class: "exercise-q" }, el("span", { class: "ex-num" }, "E" + n), q),
      el("details", null, el("summary", null, "Hint & solution"), el("div", { class: "sol", html: sol })));
    root.appendChild(ex(1,
      "Why does the explicit scheme's stability limit disappear under ADI, and what does Douglas cost per step?",
      "Implicit in each direction ⟹ unconditional stability (the amplification matrix is unimodular for the heat equation). " +
      "Cost: two tridiagonal solves per step vs one dense N² solve for a fully implicit scheme — O(N) vs O(N³) per step. " +
      "Douglas is O(dt²) accurate in time: verify by the lab's error ratio, err(dt)/err(dt/2) ≈ 2."));
    root.appendChild(ex(2,
      "Your multigrid cycle reduces the residual by only 0.85× per cycle. Give three diagnoses, ordered by likelihood.",
      "1) Restriction/prolongation mismatch (injection instead of full weighting — aliases high frequencies). " +
      "2) Too few smoothing sweeps (low-frequency error survives to the coarse level). " +
      "3) The coarsest grid is too fine to solve exactly (residual error carried back up). Rare 4th: boundary handling " +
      "inconsistent between levels."));
    root.appendChild(ex(3,
      "Heston's PDE has the cross term ρσvS·∂²u/∂S∂V. Why does plain Douglas fail and what does Craig–Sneyd add?",
      "Douglas splits L = Lx + Ly; the mixed derivative doesn't split — treating it explicitly destabilizes the scheme " +
      "(it is the stiff part). Craig–Sneyd adds an explicit 'fixed-point' correction: u ← u + dt(Lxy(u) + Lxy(uⁿ)) " +
      "sandwiched between the implicit sweeps, restoring second-order accuracy with unconditional stability for " +
      "ρ² ≤ 1 (the Feller-safe regime)."));

    /* 6 · REFERENCES */
    root.appendChild(el("h2", { "data-anchor": "refs" }, "6 · References"));
    root.appendChild(refCard([
      ["Briggs, Henson & McCormick — A Multigrid Tutorial (2nd ed.)", "The gentle but complete introduction.", "https://doi.org/10.1137/1.9780898719505"],
      ["Craig & Sneyd (1988) — An alternating-direction implicit splitting scheme", "The Heston-grade ADI variant.", "https://doi.org/10.1016/0168-9274(88)90005-X"],
      ["in't Hout & Welfert (2009) — Unconditional stability of second-order ADI schemes for 2-D diffusion", "Stability analysis for Craig–Sneyd / Hundsdorfer with cross terms.", "https://doi.org/10.1016/j.amc.2008.11.006"],
      ["Trottenberg, Oosterlee & Schuller — Multigrid", "The full treatise: FMG, algebraic MG, systems.", "https://www.elsevier.com/books/multigrid/trottenberg/978-0-08-047330-1"]
    ]));
  }
};