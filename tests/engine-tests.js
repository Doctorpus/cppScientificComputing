// tests/engine-tests.js — numeric tests for the Unit 15 JS pricing engine.
// Mirrors the C++ test suite in cpp/15-expert-pricing-library (same algorithms,
// JS port), so the math is verified even where no C++ toolchain is available.
//
// Run:  node tests/engine-tests.js
// NOTE: no "use strict" — direct eval must hoist the engine's function
// declarations into this module scope (mirrors the file:// classic-script
// semantics the site itself relies on).
const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");

let pass = 0, fail = 0;
function check(cond, name, detail) {
  if (cond) { ++pass; console.log("  PASS  " + name + (detail ? "  [" + detail + "]" : "")); }
  else { ++fail; console.log("  FAIL  " + name + (detail ? "  [" + detail + "]" : "")); }
}
function section(t) { console.log("\n" + t); }

// ---- stubs: the unit slices construct DOM-bound pieces at definition time ----
var el = () => ({ textContent: "", style: {}, addEventListener() {}, appendChild() {},
                  setAttribute() {}, querySelector() { return { value: 0 }; } });
var MP = { PAL: ["#22D3EE", "#8B5CF6", "#F59E0B", "#34D399", "#F87171"],
           scatter() {}, line() {}, animate() {} };

// ---- load the exact engine code shipped to learners (source of truth) ----
const src = fs.readFileSync(path.join(root, "assets/js/units/unit15-expert-pricing-library.js"), "utf8");
const slice = (a, b) => src.slice(src.indexOf(a), src.indexOf(b));
eval(slice("/* ---- 4.0 the engine", "/* ---- 4.1 the smile"));          // CF, Gil-Pelaez, IV
eval(slice("/* ---- 4.1 the smile", "const fitNote") +                   // market data + LM
     "\n__export = { setCur(k, t, s, rr) { cur.kappa = k; cur.theta = t;" +
     " cur.sigma = s; cur.rho = rr; },\n" +
     "  getCur() { return { kappa: cur.kappa, theta: cur.theta, sigma: cur.sigma, rho: cur.rho }; },\n" +
     "  sseAt(p, n) { return sseOfParams(p, n); } };");
eval(slice("function solve3", "function drawLsmc"));                     // solve3, CRR, runLsmc

const S0 = 100, r = 0.02, q = 0, T = 1;
const TRUE = { v0: 0.0175, kappa: 1.5768, theta: 0.0398, sigma: 0.5751, rho: -0.5711 };

/* ============================ 1. CF sanity ============================ */
section("1. Characteristic function sanity");
{
  const p0 = hestonCF(0, S0, r, q, T, TRUE);
  check(Math.abs(p0.re - 1) < 1e-9 && Math.abs(p0.im) < 1e-9,
        "phi(0) = 1", p0.re.toFixed(12));
  // phi(-i) must equal E[S_T] = S0*exp((r-q)T): validates the C/D terms of the
  // little-trap CF at a complex argument (stronger than the sigma->0 limit).
  // (The JS CF bakes in the exp(iw*lnS0) spot factor, like the C++ one.)
  const pMi = hestonCF(0, S0, r, q, T, TRUE, -1);
  check(Math.abs(pMi.re - S0 * Math.exp((r - q) * T)) < 1e-6,
        "phi(-i) = S0*exp((r-q)T) = E[S_T]",
        pMi.re.toFixed(6) + " vs " + (S0 * Math.exp((r - q) * T)).toFixed(6));
}

/* ================ 2. Breeden-Litzenberger digital consistency ================ */
// P2 from Gil-Pelaez must equal the risk-neutral prob implied by the call-price
// curve: P2 = e^{rT} * dC/dK. This independently validates the pricing function.
section("2. Breeden-Litzenberger: P2 = e^{rT} dC/dK");
{
  const N = 8000, h = 0.5;
  const dC = K => (hestonCall(S0, K + h, r, q, T, TRUE, N) -
                   hestonCall(S0, K - h, r, q, T, TRUE, N)) / (2 * h);
  for (const K of [95, 100, 105]) {
    const p2 = gilPelaez(S0, K, r, q, T, TRUE, 2, N);
    const p2num = -dC(K) * Math.exp(r * T);
    check(Math.abs(p2 - p2num) < 5e-3, "P2(K=" + K + ") matches dC/dK",
          p2.toFixed(4) + " vs " + p2num.toFixed(4));
  }
}

/* ==================== 3. Quadrature stability ==================== */
section("3. Quadrature stability (Simpson points)");
{
  const a = hestonCall(S0, 100, r, q, T, TRUE, 64000);
  const b = hestonCall(S0, 100, r, q, T, TRUE, 256000);
  check(Math.abs(a - b) < 5e-4, "price stable in n_steps",
        a.toFixed(6) + " vs " + b.toFixed(6));
}

/* ==================== 4. Implied vol ==================== */
section("4. Implied-vol round trip and skew direction");
{
  const ivATM = impliedVol(S0, 100, r, q, T, hestonCall(S0, 100, r, q, T, TRUE, 8000));
  const iv85 = impliedVol(S0, 85, r, q, T, hestonCall(S0, 85, r, q, T, TRUE, 8000));
  const iv115 = impliedVol(S0, 115, r, q, T, hestonCall(S0, 115, r, q, T, TRUE, 8000));
  check(ivATM > 0.05 && ivATM < 0.60, "ATM IV in plausible range", ivATM.toFixed(4));
  check(iv85 > ivATM && ivATM > iv115, "negative skew for rho<0",
        iv85.toFixed(3) + " > " + ivATM.toFixed(3) + " > " + iv115.toFixed(3));
  const rt = impliedVol(S0, 100, r, q, T, 12.34);
  const F = S0 * Math.exp(r * T);
  const price = bsCallFwd(F, 100, rt) * Math.exp(-r * T);
  check(Math.abs(price - 12.34) < 1e-6,
        "impliedVol round-trips through bsCallFwd", "price=" + price.toFixed(8));
}

/* ==================== 5. Monte Carlo cross-validation ==================== */
section("5. MC cross-validation of P2 (risk-neutral prob) and P1 (share measure)");
{
  function hestonMC(steps, paths, seed) {
    const rg = mulberry32(seed), dt = T / steps, disc = Math.exp(-r * T);
    let tot = 0, above = 0, s1 = 0;
    for (let p = 0; p < paths; ++p) {
      let s = S0, v = TRUE.v0;
      for (let t = 0; t < steps; ++t) {
        const z1 = Math.sqrt(-2 * Math.log(Math.max(rg(), 1e-300))) * Math.cos(2 * Math.PI * rg());
        const z3 = Math.sqrt(-2 * Math.log(Math.max(rg(), 1e-300))) * Math.cos(2 * Math.PI * rg());
        const z2 = TRUE.rho * z1 + Math.sqrt(1 - TRUE.rho * TRUE.rho) * z3;
        const vp = Math.max(v, 0);
        s *= Math.exp((r - 0.5 * vp) * dt + Math.sqrt(vp * dt) * z1);
        v = Math.max(v + TRUE.kappa * (TRUE.theta - vp) * dt +
                     TRUE.sigma * Math.sqrt(vp * dt) * z2, 0);
      }
      tot += Math.max(s - 100, 0);
      if (s > 100) { ++above; s1 += s; }
    }
    return { p2emp: above / paths,
             p1emp: (s1 / paths) * Math.exp(-(r - q) * T) / S0,
             call: tot * disc / paths };
  }
  const cfP2 = gilPelaez(S0, 100, r, q, T, TRUE, 2, 4000);
  const cfP1 = gilPelaez(S0, 100, r, q, T, TRUE, 1, 4000);
  const m100 = hestonMC(100, 60000, 99);
  const m400 = hestonMC(400, 40000, 99);
  console.log("    CF    P2=" + cfP2.toFixed(4) + " P1=" + cfP1.toFixed(4) +
              "  call=" + hestonCall(S0, 100, r, q, T, TRUE, 8000).toFixed(4));
  console.log("    MC100 P2=" + m100.p2emp.toFixed(4) + " P1=" + m100.p1emp.toFixed(4) +
              "  call=" + m100.call.toFixed(4));
  console.log("    MC400 P2=" + m400.p2emp.toFixed(4) + " P1=" + m400.p1emp.toFixed(4) +
              "  call=" + m400.call.toFixed(4));
  check(Math.abs(m100.p2emp - cfP2) < 0.03, "P2 matches MC at 100 steps (Euler tol)",
        "|" + (m100.p2emp - cfP2).toFixed(4) + "| < 0.03");
  check(Math.abs(m400.p2emp - cfP2) < Math.abs(m100.p2emp - cfP2) + 0.005,
        "P2 gap shrinks with step count (bias direction)");
  check(Math.abs(m100.p1emp - cfP1) < 0.03, "P1 matches MC at 100 steps (Euler tol)",
        "|" + (m100.p1emp - cfP1).toFixed(4) + "| < 0.03");
  check(Math.abs(m400.p2emp - cfP2) < 0.02, "P2 tight at 400 steps",
        "|" + (m400.p2emp - cfP2).toFixed(4) + "| < 0.02");
}

/* ==================== 6. LSMC American put vs CRR ==================== */
section("6. Longstaff-Schwartz vs CRR binomial benchmark");
{
  const seeds = [1, 3, 5, 7, 11];
  let prem = 0, err = 0, boundaryOK = true;
  const crr = runLsmc(0.20, 100, 1).crr;    // deterministic benchmark
  for (const s of seeds) {
    const res = runLsmc(0.20, 100, s);
    prem += res.amer - res.eur;
    err += Math.abs(res.amer - crr);
    if (!res.boundary.some(b => b !== null)) boundaryOK = false;
  }
  prem /= seeds.length; err /= seeds.length;
  console.log("    CRR American=" + crr.toFixed(4) +
              "  mean LSMC premium=" + prem.toFixed(4) +
              "  mean |LSMC-CRR|=" + err.toFixed(4));
  check(prem > 0.02, "positive early-exercise premium (mean over 5 seeds)",
        prem.toFixed(4));
  check(err < 0.20, "LSMC within 0.20 of CRR American (mean over 5 seeds)",
        err.toFixed(4));
  check(boundaryOK, "exercise boundary is non-empty in every run");
}
section("6b. CRR binomial converges to Black-Scholes European put");
{
  function crrEuropeanPut(n) {
    const dt = T / n, u = Math.exp(0.20 * Math.sqrt(dt)), d = 1 / u;
    const p = (Math.exp(r * dt) - d) / (u - d), disc = Math.exp(-r * dt);
    let v = [];
    for (let i = 0; i <= n; ++i) v.push(Math.max(100 - S0 * Math.pow(u, n - i) * Math.pow(d, i), 0));
    for (let t = n - 1; t >= 0; --t) { const nv = [];
      for (let i = 0; i <= t; ++i) nv.push(disc * (p * v[i] + (1 - p) * v[i + 1])); v = nv; }
    return v[0];
  }
  const sd = 0.20;
  const d1 = (Math.log(S0 / 100) + (r + 0.5 * sd * sd) * T) / sd, d2 = d1 - sd;
  const bsPut = 100 * Math.exp(-r * T) * ncdf(-d2) - S0 * ncdf(-d1);
  const crrE = crrEuropeanPut(2000);
  check(Math.abs(crrE - bsPut) < 0.02, "CRR European -> BS put (2000 steps)",
        crrE.toFixed(4) + " vs " + bsPut.toFixed(4));
}

/* ==================== 7. Levenberg-Marquardt calibration ==================== */
section("7. LM calibration recovers the true parameters");
{
  __export.setCur(3.0, 0.10, 1.0, 0.0);    // deliberately far start
  const trace = [];
  const fit = lmFit(trace, 20000);         // same accuracy as the C++ calibrator
  console.log("    fitted: kappa=" + fit.x[0].toFixed(3) + " theta=" + fit.x[1].toFixed(4) +
              " sigma=" + fit.x[2].toFixed(3) + " rho=" + fit.x[3].toFixed(3) +
              "  SSE " + trace[0].toExponential(2) + " -> " + fit.sse.toExponential(2) +
              "  (" + fit.iters + " iters)");
  check(fit.sse < trace[0], "SSE strictly decreased",
        trace[0].toExponential(2) + " -> " + fit.sse.toExponential(2));
  check(fit.sse < 5e-5, "final SSE consistent with 15 vol bp noise", fit.sse.toExponential(2));
  // With only 7 one-maturity quotes, (kappa, theta, sigma) live on a flat
  // SSE valley — several parameter sets fit the noise equally well (a classic
  // Heston identifiability lesson). The optimizer is validated by reaching the
  // noise floor and matching the SSE of the TRUE parameters; rho is well
  // identified and is asserted directly.
  const sseTrue = __export.sseAt(TRUE, 20000);
  console.log("    SSE(fitted)=" + fit.sse.toExponential(2) +
              "  SSE(truth)=" + sseTrue.toExponential(2));
  check(fit.sse <= sseTrue + 1e-7, "fitted SSE as good as the true parameters",
        fit.sse.toExponential(2) + " <= " + sseTrue.toExponential(2));
  check(Math.abs(fit.x[3] - TRUE.rho) < 0.06, "rho recovered (well identified)",
        fit.x[3].toFixed(3) + " vs " + TRUE.rho);
}

/* ==================== 8. Linear algebra helpers ==================== */
section("8. Gaussian elimination (used by LM and LSMC)");
{
  const A = [[4, 1, 0, 0], [1, 3, 1, 0], [0, 1, 2, 1], [0, 0, 1, 5]];
  const b = [1, 2, 3, 4];
  const x = solve4(A, b);
  const Ax = [0, 1, 2, 3].map(i => A[i].reduce((s, a, j) => s + a * x[j], 0));
  const err = Math.max.apply(null, Ax.map((v, i) => Math.abs(v - b[i])));
  check(err < 1e-10, "solve4 solves A x = b", "max residual " + err.toExponential(2));
  const A3 = [[2, 1, 0], [1, 3, 1], [0, 1, 4]], b3 = [1, 0, 2];
  const x3 = solve3(A3, b3);
  const Ax3 = [0, 1, 2].map(i => A3[i].reduce((s, a, j) => s + a * x3[j], 0));
  const err3 = Math.max.apply(null, Ax3.map((v, i) => Math.abs(v - b3[i])));
  check(err3 < 1e-10, "solve3 solves A x = b", "max residual " + err3.toExponential(2));
}

console.log("\n========================================");
console.log("engine-tests: " + pass + " passed, " + fail + " failed");
process.exit(fail ? 1 : 0);
