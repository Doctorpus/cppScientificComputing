# SciCompC++ — Scientific Computing in C++, Learned by Building

A self-paced, problem-based curriculum for **Scientific Computing in C++** — 27 buildable projects across 11 stages, anchored in **Quantitative Finance** and **AI/Machine Learning** applications. Zero dependencies, works offline.

**Open `index.html` in any browser (double-click works — no server needed).**

## The Curriculum

| Stage | Projects | Application Anchor |
|---|---|---|
| 1 · Numerical Foundations | 01 Floating-Point & Error Analysis · 02 Root Finding | P&L accumulation bugs · implied volatility |
| 2 · Linear Algebra Core | 03 Dense Solvers & Cache-Blocked GEMM · 04 Eigenvalues, SVD & PCA | portfolio optimization · market factor models |
| 3 · Data & Simulation | 05 Interpolation, Splines & Yield Curve · 06 Quadrature & Monte Carlo | term structure · option pricing |
| 4 · Dynamics & Stochastic | 07 ODE Initial Value Problems · 08 Stochastic Simulation & Pricing | rate dynamics · GBM, trees, variance reduction |
| 5 · Signals & Machine Learning | 09 FFT & Spectral Analysis · 10 Optimization for ML · 11 Neural Networks from Scratch | time-series denoising · credit scoring · deep learning |
| 6 · PDE & Quant Pricing | 12 PDEs & the Black–Scholes Engine | Crank–Nicolson pricer |
| 7 · Parallel & HPC Capstone | 13 OpenMP & SIMD · 14 Sparse Solvers & Parallel Pricing | production benchmark pipeline |
| 8 · Expert Capstone | 15 Stochastic-Volatility Pricing Library | Heston Fourier pricing · LSMC American options · LM calibration |
| 9 · Statistical Learning & Inference | 16 Automatic Differentiation · 17 Kalman & Particle Filters · 18 Bayesian MCMC & HMC · 19 Quasi-Monte Carlo & Variance Reduction | AAD Greeks · hidden-state filtering · posterior inference · fast pricers |
| 10 · The Quant Research Desk | 20 Yield Curve Construction · 21 Jump-Diffusion (Merton/Kou/Bates) · 22 RL Market Making · 23 ADI & Multigrid · 24 XVA: Exposure & CVA · 25 Grand Capstone | curve bootstrapping · crash-risk pricing · learned quoting · 2D PDE engines · counterparty risk · end-to-end desk pipeline |
| 11 · Verification & Debugging | 26 Testing & Debugging Numerical Software · 27 Field Wisdom | oracle hierarchy · ULP comparison · property-based shrinking · NaN hunting · field laws (Kahan, benchmark harness, cache invalidation, determinism) |

Every unit page follows the same structure: **Problem → Theory (with MIT / Stanford / CMU references) → Implementation (CMake C++20 project) → interactive Visualization → Exercises (with folded solutions) → References**.

## Features

- **Zero dependencies** — pure HTML/CSS/JS, classic scripts, works from `file://` offline
- **Interactive Canvas visualizations** — run the algorithms live (parameter sliders, animation)
- **Progress tracking** — per-unit completion, progress ring
- **All learner content in a local SQLite database** — notes, progress and the activity log live in a real SQLite file (sql.js WASM vendored locally, no server, works offline); every unit visit, note save and progress toggle is recorded; export/import `sciComp-learning.sqlite` from any notes card
- **Study timer + history** — time on each unit is tracked automatically (tab-hidden time excluded, 20 s heartbeats, committed on leaving), shown per-unit on the unit page and retrospected on the home page: total, last 7 days, day streak, per-unit breakdown and the last sessions
- **Floating margin notes** — every key content block (sections, law cards, math panels, visualizations, exercises) carries a ✎ chip in the left margin: hover to preview the note, click to edit in place; stored per-(unit, anchor) in the SQLite database
- **Beyond the course** (`#/beyond`) — a six-rung ladder from "finished 27 projects" to world-class: the canon, reading the world's source code, shipping your own library, hardware performance, the research frontier, and giving back — each with real resources, a build project and an honest "you have arrived when…" milestone
- **Instant search** — keyword index across all 27 units (try: *volatility, PCA, FFT, OpenMP, Heston, SVI, multigrid, shrinking, Kahan*)
- **Code everywhere** — terminal-style code panels with copy buttons; full sources in `/cpp/`

## The C++ Projects

Each unit ships a complete, standalone C++20 + CMake project in `cpp/<NN-name>/`:

```text
cpp/
├── 01-float-error/        kahan.hpp — summation error laboratory
├── 02-root-finding/       roots.hpp + blackscholes.hpp — implied vol solver
├── 03-dense-solvers/      linalg.hpp — LU + naive/blocked GEMM
├── 04-eig-svd-pca/        pca.hpp — power iteration, deflation, PCA
├── 05-interpolation/      splines.hpp — cubic spline, Chebyshev nodes
├── 06-quadrature-mc/      quadrature.hpp + mc.hpp — adaptive + MC pricer
├── 07-ode-ivp/            ode.hpp — Euler, RK4, implicit Euler
├── 08-stochastic-pricing/ stoch.hpp — GBM, CRR tree, variance reduction
├── 09-fft/                fft.hpp — radix-2 Cooley-Tukey
├── 10-ml-optimization/    optim.hpp — GD, momentum, ridge logistic
├── 11-neural-nets/        nn.hpp — MLP with backprop from scratch
├── 12-pde-fdm/            fdm.hpp — heat/CN solvers, BS engine
├── 13-parallel/           parallel.hpp — OpenMP MC + parallel GEMM
├── 14-hpc-capstone/       sparse.hpp — CSR, Jacobi, GS, CG + benchmark
├── 15-expert-pricing-library/ heston.hpp + lsmc.hpp + calibrate.hpp — Heston CF pricing, LSMC, Levenberg–Marquardt
├── 16-autodiff-adjoint/       ad.hpp — dual numbers + tape adjoints, gradient checking
├── 17-kalman-particle/        filter.hpp — Kalman + SIR particle filter, steady-state gain
├── 18-bayes-mcmc/             mcmc.hpp — RW-Metropolis, Gibbs, HMC leapfrog
├── 19-qmc-variance-reduction/ qmc.hpp — Halton/Sobol, discrepancy, importance sampling
├── 20-curve-building/         curve.hpp — deposit/swap bootstrap, log-linear DFs, DV01
├── 21-jump-diffusion/         jumps.hpp — Merton series, Bates CF (Heston × jumps)
├── 22-rl-market-making/       rl.hpp — tabular Q-learning market maker
├── 23-adi-multigrid/          pde.hpp — factorized-CN ADI + multigrid V-cycle
├── 24-xva-counterparty/       xva.hpp — exposure profiles, CVA default leg
├── 25-grand-capstone/         desk.hpp — SVI no-arb, AD DV01, filtered ES, hedging backtest
├── 26-testing-debugging/      testkit.hpp — ULP asserts, property shrinking, order tests, NaN hunt
└── 27-field-wisdom/           wisdom.hpp — Kahan sums, bench harness, tolerance triage, guard bands
```

### Build Requirements

- CMake ≥ 3.16, a C++20 compiler (GCC ≥ 11, Clang ≥ 14, or MSVC 2022)
- Units 13/14/15 use OpenMP when available (`find_package(OpenMP)`); they degrade gracefully to serial without it
- No third-party libraries — everything is self-contained

```bash
cd cpp/01-float-error
cmake -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build
./build/float_demo          # or build\float_demo.exe on Windows
ctest --test-dir build      # runs the assert-based test suite
```

> Timings shown in unit docs are illustrative; your numbers depend on hardware and flags. Use `-O3 -march=native` for the intended GEMM/vectorization behavior.

## Test Suites

Three automated suites cover every feature (all passing; run from the repo root):

```bash
node tests/engine-tests.js        # 23 checks - Unit 15 JS engine: GBM-limit validation,
                                  # Breeden-Litzenberger consistency, quadrature stability,
                                  # Monte-Carlo cross-validation of P1/P2, LSMC vs CRR,
                                  # Levenberg-Marquardt fit quality, linear solvers
node tests/logic-tests.js         # 21 checks - registry integrity (8 stages / 15 units),
                                  # keyword search, C++ highlighter + HTML escaping, cpp/ layout
node tests/run-browser-tests.js   # 72 checks - end-to-end in Chromium via playwright-cli:
                                  # home page, live search, all 15 unit pages, Unit 15 live
                                  # calibration + LSMC readouts, progress tracking,
                                  # zero console errors
```

The browser suite starts a local `http.server` on port 8321 automatically (or reuses one) and needs `playwright-cli` on PATH plus Node >= 18. The engine suite verifies the exact JS code shipped to learners by loading it straight from the unit modules - the same algorithms as `cpp/15`, so the math is verified even on machines without a C++ toolchain.

## Source-of-Truth & Sync Rule

`cpp/` is the canonical source for all C++ code. Unit pages embed the same code as copyable string copies (required so the site stays a single self-contained folder that works offline). **When you edit C++ code, update the matching code block in `assets/js/units/unitNN-*.js` in the same change.**

## Architecture

```text
index.html            shell: header, search, router outlet
assets/
├── css/style.css     design system (dark academic tech, glassmorphism)
└── js/
    ├── app.js        hash router, on-demand unit loader, progress, search
    ├── registry.js   curriculum metadata + search keyword index
    ├── highlight.js  regex C++ syntax highlighter
    ├── miniplot.js   zero-dep canvas plotting (line/scatter/heatmap/animate)
    └── units/        unitNN-*.js content modules (lazy-loaded)
cpp/                  15 CMake C++20 reference projects
```

- Classic scripts only (no ES modules) so `file://` works without CORS issues
- Unit modules register via `SCU.UNITS["<id>"] = { render(root, helpers) }`
- Animations auto-pause off-viewport (IntersectionObserver) and are cleaned up on navigation
- First paint loads only the shell (~40KB); unit content streams in on demand

## Course Sources

Curriculum modeled on the openly published syllabi of MIT 18.330 / 18.335J / 18.336, Stanford CME 206, CMU 15-418/618, plus *Trefethen & Bau*, *Numerical Recipes*, *Glasserman*, and *Goodfellow et al.* Reference cards on every unit page link the originals.
