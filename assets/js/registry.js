/* ============================================================
   SciCompC++ — global registry (27 units / 11 stages)
   Source of truth for curriculum metadata + search keywords.
   ============================================================ */
window.SCU = window.SCU || {};

SCU.REGISTRY = {
  stages: [
    { id: "s1", n: 1, name: "Numerical Foundations", tagline: "How computers betray mathematics — and how to fight back.", icon: "∑" },
    { id: "s2", n: 2, name: "Linear Algebra Core", tagline: "The engine room of quant finance and machine learning.", icon: "λ" },
    { id: "s3", n: 3, name: "Data & Simulation", tagline: "From scattered points to priced derivatives.", icon: "∫" },
    { id: "s4", n: 4, name: "Dynamics & Stochastic", tagline: "Deterministic motion and random walks of markets.", icon: "∂" },
    { id: "s5", n: 5, name: "Signals & Machine Learning", tagline: "Learn the frequency domain, then learn to learn.", icon: "∇" },
    { id: "s6", n: 6, name: "PDE & Quant Pricing", tagline: "Solve the Black–Scholes equation like an HPC problem.", icon: "Φ" },
    { id: "s7", n: 7, name: "Parallel & HPC Capstone", tagline: "Make everything you built run 100× faster.", icon: "⌗" },
    { id: "s8", n: 8, name: "Expert Capstone", tagline: "Assemble everything into the pricing library a desk would run.", icon: "Ψ" },
    { id: "s9", n: 9, name: "Statistical Learning & Inference", tagline: "Automatic differentiation, filtering, Bayes and QMC — the inference stack.", icon: "∇" },
    { id: "s10", n: 10, name: "The Quant Research Desk", tagline: "Curves, jumps, reinforcement learning, ADI-PDE and XVA — research put to work.", icon: "∮" },
    { id: "s11", n: 11, name: "Verification & Debugging", tagline: "Oracles, ULPs, property-based shrinking, NaN hunts — engineering trust in numbers.", icon: "✓" }
  ],

  units: [
    {
      id: "01-float-error", num: "01", stage: "s1", file: "unit01-float-error",
      title: "Floating-Point Arithmetic & Error Analysis",
      blurb: "Round-off, catastrophic cancellation, machine epsilon, Kahan summation. Hook: why naive P&L accumulation loses money.",
      tags: ["Finance"], level: 1, minutes: 90,
      keywords: ["floating point", "roundoff", "epsilon", "kahan", "cancellation", "p&l", "double", "error analysis", "numerics"],
      viz: "Live cancellation & Kahan-summation error explorer"
    },
    {
      id: "02-root-finding", num: "02", stage: "s1", file: "unit02-root-finding",
      title: "Root Finding & Implied Volatility",
      blurb: "Bisection, Newton, secant, fixed-point iteration and convergence rates. Hook: Newton's method cracks implied volatility from option prices.",
      tags: ["Finance"], level: 1, minutes: 100,
      keywords: ["root finding", "bisection", "newton", "secant", "fixed point", "implied volatility", "black-scholes", "convergence", "vega"],
      viz: "Newton orbit vs bisection race with live iteration trace"
    },
    {
      id: "03-dense-solvers", num: "03", stage: "s2", file: "unit03-dense-solvers",
      title: "Dense Linear Solvers & Cache-Blocked GEMM",
      blurb: "LU with partial pivoting, conditioning, forward/back substitution. Hook: cache blocking turns naive GEMM into a memory-bandwidth champion.",
      tags: ["Finance", "AI"], level: 2, minutes: 120,
      keywords: ["LU", "pivoting", "condition number", "GEMM", "matrix multiply", "cache blocking", "tiling", "triangular solve", "linear system"],
      viz: "Cache-blocked GEMM throughput explorer (naive vs tiled)"
    },
    {
      id: "04-eig-svd-pca", num: "04", stage: "s2", file: "unit04-eig-svd-pca",
      title: "Eigenvalues, SVD & PCA",
      blurb: "Power iteration, QR algorithm, SVD intuition. Hook: PCA on market-like data — finding the principal components that drive a yield/stock panel.",
      tags: ["AI"], level: 2, minutes: 120,
      keywords: ["eigenvalue", "eigenvector", "SVD", "PCA", "power iteration", "QR", "dimensionality reduction", "covariance", "deflation"],
      viz: "Interactive PCA projector on 2D synthetic market data"
    },
    {
      id: "05-interpolation", num: "05", stage: "s3", file: "unit05-interpolation",
      title: "Interpolation, Splines & the Yield Curve",
      blurb: "Lagrange polynomials, Runge's phenomenon, Chebyshev nodes, natural cubic splines. Hook: building a smooth term-structure from bond quotes.",
      tags: ["Finance"], level: 2, minutes: 110,
      keywords: ["interpolation", "lagrange", "runge", "chebyshev", "spline", "yield curve", "term structure", "bootstrapping", "nodes"],
      viz: "Runge phenomenon lab + yield-curve spline builder"
    },
    {
      id: "06-quadrature-mc", num: "06", stage: "s3", file: "unit06-quadrature-mc",
      title: "Quadrature & Monte Carlo Option Pricing",
      blurb: "Trapezoid, Simpson, adaptive Gauss, and the Monte Carlo method with O(1/√N) convergence. Hook: pricing European options both ways and comparing.",
      tags: ["Finance"], level: 2, minutes: 110,
      keywords: ["integration", "quadrature", "trapezoid", "simpson", "gauss", "monte carlo", "option pricing", "expectation", "convergence rate"],
      viz: "Adaptive quadrature visualizer + MC price convergence tracker"
    },
    {
      id: "07-ode-ivp", num: "07", stage: "s4", file: "unit07-ode-ivp",
      title: "ODE Initial Value Problems",
      blurb: "Euler, RK4, stability regions, stiffness, implicit Euler. Hook: the pendulum as a proxy for interest-rate dynamics (Vasicek mean reversion).",
      tags: ["Finance"], level: 2, minutes: 120,
      keywords: ["ODE", "euler", "RK4", "runge-kutta", "stiff", "implicit", "stability", "pendulum", "vasicek", "mean reversion"],
      viz: "Pendulum simulation: explicit vs implicit energy drift"
    },
    {
      id: "08-stochastic-pricing", num: "08", stage: "s4", file: "unit08-stochastic-pricing",
      title: "Stochastic Simulation & Option Pricing",
      blurb: "Mersenne Twister, Box–Muller, GBM, Euler–Maruyama, binomial trees, variance reduction (antithetic + control variates).",
      tags: ["Finance"], level: 3, minutes: 130,
      keywords: ["stochastic", "GBM", "brownian", "box-muller", "mersenne twister", "random number", "binomial tree", "variance reduction", "antithetic", "control variate", "asian option"],
      viz: "GBM path simulator with variance-reduction comparison"
    },
    {
      id: "09-fft", num: "09", stage: "s5", file: "unit09-fft",
      title: "FFT & Spectral Analysis",
      blurb: "DFT, Cooley–Tukey divide & conquer, O(N log N), convolution, spectral leakage. Hook: denoising a noisy price series in the frequency domain.",
      tags: ["Finance"], level: 3, minutes: 110,
      keywords: ["FFT", "DFT", "cooley-tukey", "spectral", "frequency", "convolution", "leakage", "denoising", "signal", "time series"],
      viz: "Signal → spectrum → filtered signal live pipeline"
    },
    {
      id: "10-ml-optimization", num: "10", stage: "s5", file: "unit10-ml-optimization",
      title: "Optimization for Machine Learning",
      blurb: "Gradient descent, learning rates, momentum, L2 regularization. Hook: logistic regression on synthetic credit data — the workhorse of credit scoring.",
      tags: ["AI"], level: 2, minutes: 110,
      keywords: ["gradient descent", "optimization", "learning rate", "momentum", "logistic regression", "regularization", "loss surface", "credit scoring", "cross-entropy"],
      viz: "Loss-surface descent walker + decision boundary live fit"
    },
    {
      id: "11-neural-nets", num: "11", stage: "s5", file: "unit11-neural-nets",
      title: "Neural Networks from Scratch in C++",
      blurb: "Forward pass, backpropagation, softmax cross-entropy, mini-batch SGD. Build and train a small MLP on spiral data — zero libraries.",
      tags: ["AI"], level: 3, minutes: 140,
      keywords: ["neural network", "MLP", "backpropagation", "softmax", "cross entropy", "SGD", "mini-batch", "activation", "training", "deep learning"],
      viz: "Live MLP training: decision boundary + loss curve animation"
    },
    {
      id: "12-pde-fdm", num: "12", stage: "s6", file: "unit12-pde-fdm",
      title: "PDEs & the Black–Scholes Pricing Engine",
      blurb: "Finite differences for heat/wave/Poisson equations, CFL condition, explicit vs implicit. Hook: Crank–Nicolson Black–Scholes option pricing engine.",
      tags: ["Finance"], level: 3, minutes: 140,
      keywords: ["PDE", "finite difference", "heat equation", "wave equation", "poisson", "CFL", "crank-nicolson", "black-scholes", "implicit", "stability"],
      viz: "Heat-diffusion heatmap + BS price-surface animation"
    },
    {
      id: "13-parallel", num: "13", stage: "s7", file: "unit13-parallel",
      title: "Parallel Computing: OpenMP & SIMD",
      blurb: "Multicore thinking, OpenMP work sharing, cache-friendly data layout, auto-vectorization. Hook: parallelizing your Monte Carlo pricing engine.",
      tags: ["Finance", "AI"], level: 3, minutes: 130,
      keywords: ["OpenMP", "parallel", "SIMD", "vectorization", "threads", "races", "speedup", "Amdahl", "monte carlo parallel", "memory bandwidth"],
      viz: "Amdahl's law speedup explorer with core-count slider"
    },
    {
      id: "14-hpc-capstone", num: "14", stage: "s7", file: "unit14-hpc-capstone",
      title: "HPC Capstone: Sparse Solvers & Parallel Pricing",
      blurb: "CSR sparse format, Jacobi/Gauss–Seidel/Conjugate Gradient, benchmarking discipline. Capstone: a full parallel pricing engine + performance report.",
      tags: ["Finance", "AI"], level: 3, minutes: 180,
      keywords: ["sparse", "CSR", "conjugate gradient", "CG", "jacobi", "gauss-seidel", "iterative solver", "benchmark", "capstone", "performance report", "poisson CG"],
      viz: "CG residual-convergence plot + Poisson solution heatmap"
    },
    {
      id: "15-expert-pricing-library", num: "15", stage: "s8", file: "unit15-expert-pricing-library",
      title: "Expert Capstone: A Stochastic-Volatility Pricing Library",
      blurb: "Heston Fourier pricing, Longstaff\u2013Schwartz LSMC and Levenberg\u2013Marquardt calibration \u2014 the three pillars of a real desk engine, composed into one library and defended against independent benchmarks.",
      tags: ["Finance", "AI"], level: 3, minutes: 240,
      keywords: ["Heston", "stochastic volatility", "characteristic function", "fourier", "gil-pelaez", "volatility smile", "implied vol surface", "LSMC", "longstaff-schwartz", "american option", "least-squares monte carlo", "calibration", "levenberg-marquardt", "gauss-newton", "expert", "capstone", "pricing library", "feller"],
      viz: "Live smile calibration (LM) + LSMC exercise boundary explorer"
    },
    {
      id: "16-autodiff-adjoint", num: "16", stage: "s9", file: "unit16-autodiff-adjoint",
      title: "Automatic Differentiation: Dual Numbers & Adjoints",
      blurb: "Forward-mode dual numbers, reverse-mode tape AD, gradient checking. Hook: exact Heston Greeks without FD noise — the technology inside every ML framework and AAD pricing library.",
      tags: ["AI", "Finance"], level: 3, minutes: 150,
      keywords: ["autodiff", "automatic differentiation", "dual numbers", "reverse mode", "adjoint", "tape", "gradient check", "greek", "delta", "vega", "backpropagation", "sensitivity"],
      viz: "Tape-AD vs finite-difference gradient race + GD loss curve"
    },
    {
      id: "17-kalman-particle", num: "17", stage: "s9", file: "unit17-kalman-particle",
      title: "State Estimation: Kalman Filters & Particle Filters",
      blurb: "Predict/update recursion, innovation likelihood, bootstrap particle filter with systematic resampling. Hook: filtering a hidden volatility state from noisy prices.",
      tags: ["Finance", "AI"], level: 3, minutes: 140,
      keywords: ["kalman filter", "particle filter", "state estimation", "sequential monte carlo", "innovation", "log-likelihood", "resampling", "ESS", "bootstrap filter", "filtering"],
      viz: "Hidden-state tracking: truth vs Kalman vs particle cloud"
    },
    {
      id: "18-bayes-mcmc", num: "18", stage: "s9", file: "unit18-bayes-mcmc",
      title: "Bayesian Inference: MCMC, Gibbs & Hamiltonian Monte Carlo",
      blurb: "Random-walk Metropolis, Gibbs sampling, HMC with leapfrog. Hook: posterior distribution of an AR(1) persistence parameter — uncertainty, not just point estimates.",
      tags: ["AI", "Finance"], level: 3, minutes: 150,
      keywords: ["MCMC", "metropolis-hastings", "gibbs", "HMC", "hamiltonian", "leapfrog", "posterior", "beta-binomial", "acceptance rate", "trace", "AR(1)", "bayesian"],
      viz: "Trace + posterior explorer: RW-MH vs Gibbs vs HMC"
    },
    {
      id: "19-qmc-variance-reduction", num: "19", stage: "s9", file: "unit19-qmc-variance-reduction",
      title: "Quasi-Monte Carlo & Variance Reduction",
      blurb: "Halton/Sobol low-discrepancy sequences, Brownian-bridge path construction, antithetic and importance sampling. Hook: N^(−1) instead of N^(−1/2) — pricing deep OTM options efficiently.",
      tags: ["Finance"], level: 3, minutes: 140,
      keywords: ["quasi-monte carlo", "QMC", "halton", "sobol", "low discrepancy", "brownian bridge", "antithetic", "importance sampling", "deep otm", "variance reduction", "discrepancy"],
      viz: "MC vs QMC convergence race (log-log) + OTM tail pricing"
    },
    {
      id: "20-curve-building", num: "20", stage: "s10", file: "unit20-curve-building",
      title: "Yield Curve Construction & Fixed Income Analytics",
      blurb: "Bootstrapping discount factors from deposits and swaps, log-linear interpolation, forwards, duration/convexity/DV01. Hook: reprice every input instrument to the tick.",
      tags: ["Finance"], level: 3, minutes: 140,
      keywords: ["yield curve", "bootstrapping", "discount factor", "zero rate", "swap", "par rate", "forward", "duration", "convexity", "DV01", "interpolation", "fixed income"],
      viz: "Live curve bootstrap: zero curve, forwards and DFs"
    },
    {
      id: "21-jump-diffusion", num: "21", stage: "s10", file: "unit21-jump-diffusion",
      title: "Jump-Diffusion Models: Merton, Kou & Bates",
      blurb: "Poisson-lognormal jumps, double-exponential Kou tails, Bates = Heston + jumps. Hook: crash risk that pure diffusion can never price — the 1987 smile's origin story.",
      tags: ["Finance"], level: 3, minutes: 150,
      keywords: ["jump diffusion", "merton", "kou", "bates", "poisson", "jump compensator", "crash risk", "smile", "fat tails", "characteristic function"],
      viz: "Smile anatomy: diffusion skew vs jump-kurtosis vs both"
    },
    {
      id: "22-rl-market-making", num: "22", stage: "s10", file: "unit22-rl-market-making",
      title: "Reinforcement Learning: A Q-Learning Market Maker",
      blurb: "MDPs, tabular Q-learning, ε-greedy exploration, inventory-aware quoting. Hook: an agent that learns to quote spreads and manage inventory from raw P&L.",
      tags: ["AI", "Finance"], level: 3, minutes: 150,
      keywords: ["reinforcement learning", "Q-learning", "MDP", "epsilon greedy", "market making", "inventory", "policy", "exploration", "tabular", "reward"],
      viz: "Q-learning training curve + learned quoting policy grid"
    },
    {
      id: "23-adi-multigrid", num: "23", stage: "s10", file: "unit23-adi-multigrid",
      title: "Advanced PDE Solvers: ADI & Multigrid",
      blurb: "Douglas/Craig–Sneyd operator splitting, geometric multigrid V-cycles, smoothing and coarse-grid correction. Hook: 2D PDEs at HPC speed without stiffness limits.",
      tags: ["Finance"], level: 3, minutes: 160,
      keywords: ["ADI", "douglas", "craig-sneyd", "operator splitting", "multigrid", "V-cycle", "smoother", "gauss-seidel", "poisson", "2D PDE", "stiffness"],
      viz: "2D heat-map animation + multigrid residual cascade"
    },
    {
      id: "24-xva-counterparty", num: "24", stage: "s10", file: "unit24-xva-counterparty",
      title: "Counterparty Risk: Exposure, CVA & Collateral",
      blurb: "Simulating exposure profiles, expected exposure, default legs, margining and thresholds. Hook: the desk metric that decides whether a trade is profitable at all.",
      tags: ["Finance"], level: 3, minutes: 150,
      keywords: ["CVA", "XVA", "counterparty risk", "expected exposure", "EE", "default leg", "collateral", "threshold", "margin period of risk", "recovery"],
      viz: "Exposure-profile engine: EE with and without margining"
    },
    {
      id: "25-grand-capstone", num: "25", stage: "s10", file: "unit25-grand-capstone",
      title: "Grand Capstone: The Research Desk, End to End",
      blurb: "Simulated market data → SVI smile → AD Greeks → filtered VaR/ES → delta-hedging backtest. Every unit in one pipeline, validated against analytic ground truth.",
      tags: ["Finance", "AI"], level: 3, minutes: 240,
      keywords: ["capstone", "SVI", "greek", "VaR", "expected shortfall", "ES", "delta hedging", "backtest", "EWMA", "filtered", "research desk"],
      viz: "Hedged vs unhedged P&L distributions + VaR/ES readout"
    },
    {
      id: "26-verification-debugging", num: "26", stage: "s11", file: "unit26-verification-debugging",
      title: "Verification & Debugging: Testing Numerical Software",
      blurb: "Oracle hierarchies (closed form → roundtrip → convergence order), ULP comparison, property-based testing with greedy shrinking, NaN hunting and failure bisection. Hook: the oracles that made every earlier unit's tests possible.",
      tags: ["Core"], level: 2, minutes: 90,
      keywords: ["testing", "debugging", "property based", "quickcheck", "shrinking", "ULP", "convergence order", "Richardson", "oracle", "NaN", "bisection", "metamorphic", "golden test", "flaky"],
      viz: "Oracle lab: fitted convergence order, live property shrinking, NaN hunt trace, failure bisection"
    },
    {
      id: "27-field-wisdom", num: "27", stage: "s11", file: "unit27-field-wisdom",
      title: "Field Wisdom: What Textbooks Never Teach",
      blurb: "The unwritten rules every engineer learns the hard way: summation hygiene (Kahan), tolerance triage, benchmark harnesses (median not mean), determinism and seed logging, sentinel guard bands, cache invalidation, and a live gotcha gallery.",
      tags: ["Core"], level: 1, minutes: 50,
      keywords: ["field wisdom", "kahan", "pairwise sum", "catastrophic", "accumulation", "benchmark", "median", "warmup", "cache invalidation", "stale", "seed", "determinism", "uninitialized", "sentinel", "guard band", "gotcha", "premature optimization", "0.1 0.2", "parseInt"],
      viz: "Gotcha gallery (live) + naive vs Kahan error growth + benchmark harness readout"
    }
  ]
};

SCU.unitById = function (id) {
  return SCU.REGISTRY.units.find(u => u.id === id) || null;
};
SCU.stageById = function (id) {
  return SCU.REGISTRY.stages.find(s => s.id === id) || null;
};
SCU.unitsOfStage = function (stageId) {
  return SCU.REGISTRY.units.filter(u => u.stage === stageId);
};
SCU.searchUnits = function (query) {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const terms = q.split(/\s+/);
  return SCU.REGISTRY.units
    .map(u => {
      const hay = (u.title + " " + u.blurb + " " + u.keywords.join(" ")).toLowerCase();
      let score = 0;
      for (const t of terms) {
        if (u.title.toLowerCase().includes(t)) score += 3;
        else if (u.keywords.some(k => k.includes(t))) score += 2;
        else if (hay.includes(t)) score += 1;
      }
      return { unit: u, score };
    })
    .filter(r => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)
    .map(r => r.unit);
};
