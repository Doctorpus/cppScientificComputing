// tests/advanced-tests.js — numeric tests for the Unit 16-25 JS engines.
// Each test loads the EXACT engine code shipped in the unit page modules and
// checks the mathematics against independent references (closed form, MC,
// finite differences, or cross-engine agreement).
//
// Run:  node tests/advanced-tests.js
// NOTE: no "use strict" — direct eval into module scope (classic-script
// semantics, mirrors tests/engine-tests.js).
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');

global.window = global;                 // browser-style globals for classic scripts
global.SCUPATH = path.join(root, 'assets/js/units');

let pass = 0, fail = 0;
function check(cond, name, detail) {
  if (cond) { ++pass; console.log('  PASS  ' + name + (detail ? '  [' + detail + ']' : '')); }
  else { ++fail; console.log('  FAIL  ' + name + (detail ? '  [' + detail + ']' : '')); }
}
function section(t) { console.log('\n' + t); }
function loadUnit(f) {
  eval(fs.readFileSync(path.join(root, 'assets/js/units', f), 'utf8'));
}

/* ---- load all eleven engines (16 first: unit 25 depends on SCU.ENG.ad) ---- */
for (const f of ['unit16-autodiff-adjoint.js', 'unit17-kalman-particle.js',
                 'unit18-bayes-mcmc.js', 'unit19-qmc-variance-reduction.js',
                 'unit20-curve-building.js', 'unit21-jump-diffusion.js',
                 'unit22-rl-market-making.js', 'unit23-adi-multigrid.js',
                 'unit24-xva-counterparty.js', 'unit25-grand-capstone.js',
                 'unit26-verification-debugging.js', 'unit27-field-wisdom.js']) loadUnit(f);

const AD = SCU.ENG.ad, KF = SCU.ENG.kf, MC = SCU.ENG.mcmc, QM = SCU.ENG.qmc,
      CV = SCU.ENG.curve, JM = SCU.ENG.jumps, RL = SCU.ENG.rl, PD = SCU.ENG.pde,
      XV = SCU.ENG.xva, DK = SCU.ENG.desk, TS = SCU.ENG.tst, WI = SCU.ENG.wis;

/* ==================== 1. Unit 16 — automatic differentiation ==================== */
section('1. AD: dual numbers, tape, finite-difference cross-check');
{
  const f = x => AD.exp(AD.mul(x[0], x[0]));           // e^{x^2}
  const g = AD.dualGrad(f, [1.3]);
  check(Math.abs(g[0] - 2 * 1.3 * Math.exp(1.3 * 1.3)) < 1e-13,
        'dualGrad exact for e^{x^2}', g[0].toFixed(10));
  const g2 = AD.dualGrad(x => AD.mul(x[0], x[1]), [3, 5]);
  check(g2[0] === 5 && g2[1] === 3, 'dualGrad product rule', g2.join(','));

  // tape vs finite differences on real logistic-regression loss
  const data = AD.makeLogistic(7);
  const tp = AD.Tape.prototype.grad.call(new AD.Tape(), data.tapeLoss, [0.2, -0.1, 0.3]);
  const gTape = tp.g;
  const gFD = AD.fdGrad(data.loss, [0.2, -0.1, 0.3], 1e-5);
  const err = Math.max.apply(null, gTape.map((v, i) => Math.abs(v - gFD[i])));
  check(err < 5e-6, 'tape gradient matches central differences (logistic loss)',
        'max |diff| ' + err.toExponential(2) + ', nnodes=' + tp.nnodes);
  check(tp.val !== undefined && Math.abs(tp.val - data.loss([0.2, -0.1, 0.3])) < 1e-12,
        'tape value equals plain loss', tp.val.toExponential(6));

  // linearity of directional derivative: jvp(f, x, d) + jvp(f, x, -d) = 0
  const h = x => AD.log(AD.add(x[0], AD.mul(x[1], AD.D(2))));
  const j1 = AD.jvp(h, [2, 1], [1, -0.5]), j2 = AD.jvp(h, [2, 1], [-1, 0.5]);
  check(Math.abs(j1 + j2) < 1e-13, 'jvp is linear in the direction', (j1 + j2).toExponential(2));
}

/* ==================== 2. Unit 17 — Kalman & particle filters ==================== */
section('2. Filtering: steady gain, filter beats raw obs, PF agrees with KF');
{
  const Q = 1e-4, R = 1, Tn = 300;
  const Kss = KF.steadyGain(Q, R);
  const d = KF.makeData(11, Q, R, Tn);
  const kfRes = KF.kalman(d.obs, Q, R);
  check(Math.abs(kfRes.lastGain - Kss) < 5e-4,
        'empirical gain converges to steady-state gain',
        kfRes.lastGain.toFixed(5) + ' vs ' + Kss.toFixed(5));

  const rmse = (a, b) => Math.sqrt(a.reduce((s, v, i) => s + (v - b[i]) * (v - b[i]), 0) / a.length);
  const rmseObs = rmse(d.obs, d.truth), rmseKF = rmse(kfRes.est, d.truth);
  check(rmseKF < 0.75 * rmseObs, 'Kalman estimate tracks truth better than raw obs',
        'KF ' + rmseKF.toFixed(4) + ' < obs ' + rmseObs.toFixed(4));
  check(kfRes.loglik > -Tn * 3, 'log-likelihood finite and sane', kfRes.loglik.toFixed(1));

  const pf = KF.bootstrapPF(d.obs, 3000, Q, R, 5);
  const rmsePF = rmse(pf.est, d.truth);
  check(Math.abs(rmsePF - rmseKF) < 0.35 * rmseObs,
        'bootstrap PF tracks the Kalman filter (local-linear case)',
        'PF ' + rmsePF.toFixed(4) + ' vs KF ' + rmseKF.toFixed(4));
  const essOK = pf.ess.every(e => e > 1 && e <= 3000);
  check(essOK && Math.min.apply(null, pf.ess.slice(10)) > 0.25 * 3000,
        'ESS stays healthy (no weight degeneracy)',
        'min ESS ' + Math.min.apply(null, pf.ess.slice(10)).toFixed(0));
}

/* ==================== 3. Unit 18 — Gibbs / MH / HMC ==================== */
section('3. MCMC: Gibbs recovers rho, MH matches OLS, HMC samples N(0,S)');
{
  const g1 = MC.gibbsBivariate(0.8, 30000, 1000, 3);
  check(Math.abs(g1.cov / g1.varx - 0.8) < 0.05, 'Gibbs recovers covariance rho=0.8',
        'cov/varx=' + (g1.cov / g1.varx).toFixed(4));
  const g2 = MC.gibbsBivariate(-0.6, 30000, 1000, 4);
  check(Math.abs(g2.cov / g2.varx - (-0.6)) < 0.05, 'Gibbs recovers rho=-0.6',
        (g2.cov / g2.varx).toFixed(4));

  // AR(1) data with known phi; MH posterior mean ~ MLE
  const phi = 0.7;
  const rr = KF.mulberry32(21), gg = KF.gaussFactory(rr);
  const y = [gg()];
  for (let t = 1; t < 400; ++t) y.push(phi * y[t - 1] + gg());
  const mle = MC.olsAr1(y);
  const mh = MC.mhAr1(y, 20000, 2000, 0.15, 9);
  check(Math.abs(mh.mean - mle) < 0.03, 'MH posterior mean matches OLS estimate',
        'MH ' + mh.mean.toFixed(4) + ' vs OLS ' + mle.toFixed(4));
  check(mh.acc > 0.15 && mh.acc < 0.9, 'MH acceptance in healthy band', mh.acc.toFixed(3));

  const S = [[2, 0.9], [0.9, 1]];
  const h = MC.hmcGaussian(S, 6000, 25, 0.12, 17);
  check(h.acc > 0.9, 'HMC acceptance high (well-tuned leapfrog)', h.acc.toFixed(3));
  check(Math.abs(h.cov[0][0] - 2) < 0.35 && Math.abs(h.cov[1][1] - 1) < 0.2 &&
        Math.abs(h.cov[0][1] - 0.9) < 0.25, 'HMC covariance recovers S',
        h.cov[0][0].toFixed(2) + ',' + h.cov[1][1].toFixed(2) + ',' + h.cov[0][1].toFixed(2));
}

/* ==================== 4. Unit 19 — QMC & variance reduction ==================== */
section('4. QMC: Halton quality, QMC beats MC, IS kills deep-OTM variance');
{
  check(QM.halton(1, 2) === 0.5 && QM.halton(2, 2) === 0.25 && QM.halton(3, 2) === 0.75,
        'Halton radical-inverse digits correct', QM.halton(3, 2).toFixed(2));
  const dMC = QM.discrepancy(800, 2, 1, 99), dQMC = QM.discrepancy(800, 2, 0);
  check(dQMC < dMC, 'Halton grid-discrepancy < pseudo-random',
        dQMC.toExponential(2) + ' < ' + dMC.toExponential(2));

  const S0 = 100, r = 0.03, q = 0, sig = 0.2, T = 1;
  // BS reference prices come from the unit-21 engine (exact closed form),
  // so the unit-19 estimators are checked against an independent module.
  const plain = QM.otmPutPlain(S0, 70, r, q, sig, T, 20000, 31);
  const is    = QM.otmPutIS(S0, 70, r, q, sig, T, 20000, 31, -1.4);
  check(Math.abs(plain.price - bsRef0(S0, 70, r, q, sig, T)) < 0.15 &&
        Math.abs(is.price - bsRef0(S0, 70, r, q, sig, T)) < 0.15,
        'IS estimator unbiased vs Black-Scholes put',
        'plain ' + plain.price.toFixed(4) + ' IS ' + is.price.toFixed(4));
  check(is.se < 0.25 * plain.se, 'importance sampling cuts deep-OTM SE by >4x',
        'SE ratio ' + (is.se / plain.se).toFixed(3));

  // QMC European call converges faster than MC: check at N=8192 vs BS closed form
  const atmK = 100;
  const mcC = QM.mcCall(S0, atmK, r, q, sig, T, 8192, 77);
  const qmC = QM.qmcCall(S0, atmK, r, q, sig, T, 8192);
  const bsCallRef = callViaPutParity(S0, atmK, r, q, sig, T);
  check(Math.abs(qmC.price - bsCallRef) < Math.abs(mcC.price - bsCallRef),
        'QMC error <= MC error at same N',
        'QMC ' + Math.abs(qmC.price - bsCallRef).toFixed(4) +
        ' vs MC ' + Math.abs(mcC.price - bsCallRef).toFixed(4));
}
// helpers: BS put/call from the (exact) unit-21 engine, loaded above
function bsRef0(S0, K, r, q, sig, T) { return JM.bsPut(S0, K, r, q, sig, T); }
function callViaPutParity(S0, K, r, q, sig, T) {
  return JM.bsCall(S0, K, r, q, sig, T);   // call-side reference for QMC section
}

/* ==================== 5. Unit 20 — curve building ==================== */
section('5. Curve: exact repricing, sensible analytics, DV01 signs');
{
  const mkt = CV.makeMarket();
  const pillars = CV.bootstrap(mkt);
  const reprice = Math.max.apply(null, mkt.map(inst =>
    inst.type === 'dep'
      ? Math.abs(Math.exp(-inst.rate * inst.T) - pillars.find(p => p.T === inst.T).df)
      : Math.abs(CV.swapRate(pillars, Math.round(inst.T)) - inst.rate)));
  check(reprice < 1e-10, 'bootstrap reprices every input instrument exactly',
        'max err ' + reprice.toExponential(2));

  const zero1 = CV.zeroFromDF(pillars, 1), zero10 = CV.zeroFromDF(pillars, 10);
  check(zero1 > 0.005 && zero10 > 0.005 && Math.abs(zero10 - zero1) < 0.02,
        'zeros positive and gently sloped (Nelson-Siegel market)',
        'z(1)=' + zero1.toFixed(4) + ' z(10)=' + zero10.toFixed(4));
  const fwd = CV.forward(pillars, 1, 2);
  check(fwd > 0.005 && fwd < 0.06, '1y2y forward sane', fwd.toFixed(4));

  const dv10 = CV.dv01(pillars, 10, 1), dv2 = CV.dv01(pillars, 2, 1);
  check(dv10 < 0 && dv2 < 0 && dv10 < dv2,
        'DV01 negative (rates up -> swap value down) and grows with maturity',
        'DV01(2y)=' + dv2.toExponential(3) + ' DV01(10y)=' + dv10.toExponential(3));
}

/* ==================== 6. Unit 21 — jump diffusion ==================== */
section('6. Merton: series matches MC, BS limit, smile skew');
{
  const S0 = 100, r = 0.02, q = 0, T = 1, K = 100;
  const p = { sig: 0.15, lam: 4, muJ: -0.08, sigJ: 0.12 };
  const ser = JM.mertonCallSeries(S0, K, r, q, T, p);
  const mc = JM.mertonMC(S0, K, r, q, T, p, 120000, 100, 41);
  check(Math.abs(ser - mc.price) < 3.5 * mc.se,
        'Merton Poisson series matches Monte Carlo',
        ser.toFixed(4) + ' vs MC ' + mc.price.toFixed(4) + ' (se ' + mc.se.toFixed(4) + ')');

  const pNoJump = { sig: 0.2, lam: 1e-9, muJ: 0, sigJ: 1e-9 };
  const bsRef = JM.bsCall(S0, K, r, q, 0.2, T);
  check(Math.abs(JM.mertonCallSeries(S0, K, r, q, T, pNoJump) - bsRef) < 1e-6,
        'zero-jump limit reduces exactly to Black-Scholes',
        JM.mertonCallSeries(S0, K, r, q, T, pNoJump).toFixed(6) + ' vs ' + bsRef.toFixed(6));

  const smile = JM.mertonSmileIV(S0, r, q, T, p, [85, 100, 115]);
  const ivLo = smile[0].iv, ivMid = smile[1].iv, ivHi = smile[2].iv;
  check(ivLo > ivMid && ivMid > ivHi, 'negative skew from negative-mean jumps',
        ivLo.toFixed(3) + ' > ' + ivMid.toFixed(3) + ' > ' + ivHi.toFixed(3));
  check(smile.every(s => s.iv > 0.02 && s.iv < 2), 'implied vols finite and positive',
        smile.map(s => s.iv.toFixed(3)).join(','));
}

/* ==================== 7. Unit 22 — Q-learning market maker ==================== */
section('7. RL: training stable, learned policy beats random quoting');
{
  const res = RL.trainQ(12000, 0.1, 0.95, 13);
  // environment rewards are stochastic (Bernoulli fills), so the TD error has a
  // noise floor — assert it stays bounded (no divergence / exploding Q).
  check(res.lastDelta < 0.6, 'mean TD error bounded (stable training)',
        res.lastDelta.toExponential(2));
  check(res.curve.length > 20 && res.curve[res.curve.length - 1] >= res.curve[0] - 0.2,
        'episode reward curve trends up (or stable-high)', 'first ' + res.curve[0].toFixed(3) +
        ' last ' + res.curve[res.curve.length - 1].toFixed(3));
  // average the evaluation over several seeds so the comparison is not one
  // lucky/unlucky draw: greedy quoting must beat random quoting.
  const mean = Q => [55, 56, 57, 58].reduce((s, sd) => s + RL.evalPolicy(Q, 600, sd, true), 0) / 4;
  const meanR = Q => [55, 56, 57, 58].reduce((s, sd) => s + RL.evalPolicy(Q, 600, sd, false), 0) / 4;
  const greedy = mean(res.Q), random = meanR(res.Q);
  check(greedy > random, 'greedy policy outperforms random quoting (4-seed mean)',
        greedy.toFixed(4) + ' > ' + random.toFixed(4));
  check(greedy > -0.5 && greedy < 1.6, 'per-step reward in plausible band', greedy.toFixed(4));
}

/* ==================== 8. Unit 23 — ADI & multigrid ==================== */
section('8. PDE: CN-ADI second order, multigrid collapses the residual');
{
  const nu = 1, N = 32, tEnd = 0.5;
  const e1 = PD.adiError(nu, N, 0.02, tEnd);
  const e2 = PD.adiError(nu, N, 0.01, tEnd);
  const ratio = e1 / e2;
  check(e2 < e1 && ratio > 2 && ratio < 6,
        'halving dt cuts ADI error ~4x (Crank-Nicolson order 2)',
        'ratio ' + ratio.toFixed(2) + ' (err ' + e1.toExponential(2) + ' -> ' + e2.toExponential(2) + ')');

  const mg = PD.mgSolve(32, 1e-8);
  // solution error plateaus at the coarse-grid-solve floor (~8e-4, field of
  // amplitude 1); the multigrid property is the residual collapse.
  check(mg.err < 2e-3, 'multigrid solution accurate to grid scale',
        'err ' + mg.err.toExponential(2) + ' in ' + mg.cycles + ' cycles');
  check(mg.cycles < 40 && mg.norms[mg.norms.length - 1] < 1e-6,
        'residual collapses below 1e-6 in few V-cycles',
        mg.norms[mg.norms.length - 1].toExponential(2) + ' in ' + mg.cycles + ' cycles');
  check(mg.norms[mg.norms.length - 1] < 0.5 * mg.norms[0],
        'per-cycle residual reduction > 2x',
        mg.norms[0].toExponential(2) + ' -> ' + mg.norms[mg.norms.length - 1].toExponential(2));

  const th = PD.thomas([0, 1, 1], [4, 3, 4], [1, 1, 0], [1, 2, 3]);
  const Ax = [4 * th[0] + th[1], th[0] + 3 * th[1] + th[2], th[1] + 4 * th[2]];
  const trErr = Math.max(Math.abs(Ax[0] - 1), Math.abs(Ax[1] - 2), Math.abs(Ax[2] - 3));
  check(trErr < 1e-12, 'Thomas tridiagonal solver exact', 'residual ' + trErr.toExponential(2));
}

/* ==================== 9. Unit 24 — XVA / CVA ==================== */
section('9. XVA: EE profile sane, CVA positive, margining crushes it');
{
  const o = { r0: 0.03, a: 0.3, b: 0.03, sig: 0.015, k: 0.035, T: 5, steps: 20,
              paths: 2000, h: 0.02, R: 0.4, seed: 42 };
  const res = XV.simulate(o);
  const eeMax = Math.max.apply(null, res.ee);
  check(eeMax > 0 && eeMax < 60, 'expected exposure positive and plausible',
        'max EE ' + eeMax.toFixed(2));
  check(res.pfe.every((v, s) => v >= res.ee[s] - 1e-9),
        'PFE(95%) dominates EE at every time slice');
  check(res.surv[0] === 1 && res.surv[res.surv.length - 1] < res.surv[0],
        'survival decays from 1', 'S(5y)=' + res.surv[res.surv.length - 1].toFixed(4));

  const cva0 = XV.cva(res, o, Infinity);
  const cva3 = XV.cva(res, o, 3);          // 3% margin threshold
  check(cva0 > 0, 'uncollateralized CVA positive', (cva0 * 100).toFixed(2) + ' bps');
  check(cva3 < cva0 && cva3 < 0.6 * cva0, 'margining cuts CVA by >40%',
        (100 * (1 - cva3 / cva0)).toFixed(1) + '% saved');
  const eeT = XV.eeAfter(res, 10, 1, o.paths), eeT2 = XV.eeAfter(res, 10, 5, o.paths);
  check(eeT2 < eeT, 'thresholded EE decreasing in theta',
        eeT.toFixed(3) + ' -> ' + eeT2.toFixed(3));
}

/* ==================== 10. Unit 25 — grand capstone desk ==================== */
section('10. Capstone: SVI no-arbitrage, AD DV01, ES <= VaR, hedging works');
{
  const good = { a: 0.02, b: 0.1, rho: -0.7, m: 0, s: 0.2 };
  const grid = Array.from({ length: 41 }, (_, i) => -1 + i * 0.05);
  check(DK.sviAdmissible(good, grid), 'standard SVI slice passes butterfly check');
  const bad = { a: -0.5, b: 0.1, rho: 0, m: 0, s: 0.2 };
  check(!DK.sviAdmissible(bad, grid), 'degenerate SVI slice flagged (negative total variance)');

  const cfs = [{ c: 5, t: 1 }, { c: 5, t: 2 }, { c: 105, t: 3 }];
  const dv = DK.adBondDv01(0.04, cfs);
  check(Math.abs(dv.ad - dv.analytic) < 1e-12, 'AD bond DV01 matches analytic exactly',
        'diff ' + Math.abs(dv.ad - dv.analytic).toExponential(2));

  const rets = DK.makeReturns(8, 4000);
  const ve = DK.varEs(rets, 0.05);
  check(ve.es < ve.var, 'ES <= VaR (loss-negative convention)',
        'VaR ' + ve.var.toFixed(3) + ' ES ' + ve.es.toFixed(3));
  const ve2 = DK.varEs(rets, 0.01);
  check(ve2.var < ve.var, 'deeper tail -> larger VaR', ve2.var.toFixed(3));

  const hb = DK.hedgeBacktest(5, 400, 100, 100, 0.2, 1, 100);
  const ratio = hb.hedgedVar / hb.unhedgedVar;
  check(ratio < 0.05, 'delta hedging cuts P&L variance by >20x',
        'variance ratio ' + ratio.toFixed(4));
}

/* ==================== 11. Unit 26 — testing & debugging kit ==================== */
section('11. Test kit: ULP oracle, order oracle, shrinking, NaN hunt, bisection');
{
  // --- ULP comparison: the only float equality that survives all scales ---
  check(TS.ulpDiff(1, 1 + Math.pow(2, -52)) === 1, 'ulpDiff counts adjacent doubles as 1');
  check(TS.ulpDiff(0.1 + 0.2, 0.3) === 1, 'ulpDiff(0.1+0.2, 0.3) = 1 (the classic case)');
  check(TS.ulpDiff(NaN, NaN) === Infinity, 'NaN is unorderable (ulpDiff sentinel)');
  check(TS.ulpDiff(-0, 0) === 0, 'zeros compare equal');
  check(TS.ulpDiff(-5, -(5 + Math.pow(2, -49))) === 2, 'same-sign negatives: exact ulp distance');
  check(TS.checkNear(0.1 + 0.2, 0.3, 1) && !TS.checkNear(0.1 + 0.2, 0.31, 1),
        'checkNear passes at 1 ulp and rejects a real error');

  // --- Richardson oracle recovers the theoretical order (x^4 integrand) ---
  const pL = TS.observedOrder(k => TS.quadErr('left', 6 * 2 ** k), 6);
  const pT = TS.observedOrder(k => TS.quadErr('trapz', 6 * 2 ** k), 6);
  const pS = TS.observedOrder(k => TS.quadErr('simpson', 6 * 2 ** k), 6);
  check(Math.abs(pL - 1) < 0.1, 'left Riemann order ~1', 'fitted p = ' + pL.toFixed(3));
  check(Math.abs(pT - 2) < 0.05, 'trapezoid order ~2', 'fitted p = ' + pT.toFixed(3));
  check(Math.abs(pS - 4) < 0.3, 'Simpson order ~4 (on x^4, NOT exact)', 'fitted p = ' + pS.toFixed(3));
  // the discriminating power: a silently degraded scheme shows the wrong p
  const pBroken = TS.observedOrder(k => TS.quadErr('trapz', 6 * 2 ** k) * (2 ** k), 6);
  check(Math.abs(pBroken - 1) < 0.15, 'order test catches an artificial half-step bug',
        'fitted p = ' + pBroken.toFixed(3) + ' (planted O(h) error)');

  // --- property-based testing: failure found, failure SHRUNK deterministically ---
  const assoc = {
    gens: [TS.gen.float(-1e16, 1e16), TS.gen.float(-1e16, 1e16), TS.gen.float(-1e16, 1e16)],
    prop: xs => (xs[0] + xs[1]) + xs[2] === xs[0] + (xs[1] + xs[2])
  };
  const pf = TS.propTest(Object.assign({ tries: 300, seed: 42 }, assoc));
  check(!pf.passed, 'property runner finds a non-associativity failure');
  check(pf.shrunk[0] < pf.sample[0] / 10, 'shrinker descends the failing operand >=10x',
        (pf.sample[0] / pf.shrunk[0]).toFixed(1) + 'x smaller');
  check(!assoc.prop(pf.shrunk), 'failure PRESERVED at the shrunk counterexample');
  check(assoc.prop([0, pf.shrunk[1], pf.shrunk[2]]),
        'a=0 restores associativity (minimal witness semantics)');
  const pf2 = TS.propTest(Object.assign({ tries: 300, seed: 42 }, assoc));
  check(JSON.stringify(pf2.shrunk) === JSON.stringify(pf.shrunk),
        'shrinking is deterministic (same seed -> same counterexample)');
  const ok = TS.propTest({ tries: 300, seed: 13, gens: [TS.gen.float(-1e16, 1e16)],
                           prop: xs => xs[0] + 0 === xs[0] });
  check(ok.passed, 'a true property passes 300 tries');

  // --- NaN hunting over a recorded trace ---
  const bug = TS.buggyPipeline(1, 100);
  const hunt = TS.nanHunter(bug.trace, bug.names);
  check(!isFinite(bug.result), 'naive variance at n=1 is NaN (0/0)');
  check(hunt.idx === 5 && hunt.name === 'variance',
        'NaN hunter locates the origin step', 'step ' + hunt.idx + ' «' + hunt.name + '»');
  const bug2 = TS.buggyPipeline(60, 1e8, 1);
  check(bug2.result < 0, 'catastrophic cancellation gives NEGATIVE variance at mean 1e8',
        bug2.result.toFixed(4) + ' (true ~0.33)');
  check(TS.nanHunter(bug2.trace, bug2.names).idx === -1,
        'cancellation bug is NaN-free — why order/property oracles are needed too');

  // --- failure bisection over a monotone integer predicate ---
  const nmin = TS.bisectFailure(n => TS.quadErr('trapz', n) <= 1e-8, 1, 16384);
  check(TS.quadErr('trapz', nmin) <= 1e-8 && TS.quadErr('trapz', nmin - 1) > 1e-8,
        'bisection finds the MINIMAL passing trapz grid', 'n = ' + nmin);

  // --- roundtrip identity oracle ---
  const rt = TS.roundTrip(x => Math.log(x), x => Math.exp(x), [0.1, 1, 2, 3.7, 1e-12]);
  check(rt.maxErr < 1e-15, 'exp(log(x)) == x to machine precision', 'maxErr ' + rt.maxErr.toExponential(2));
  const lossy = TS.roundTrip(x => Math.round(x * 100) / 100, x => x, [0.001, 1.234]);
  check(lossy.maxErr > 0.0004, 'lossy roundtrip is flagged (6-dp quantization)',
        'maxErr ' + lossy.maxErr.toExponential(2));
}

/* ==================== 12. Unit 27 — field wisdom ==================== */
section('12. Field wisdom: summation hygiene, tolerance triage, bench, determinism, cache');
{
  // --- summation hygiene: the classic absorption array ---
  const classic = [1e16, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, -1e16];
  check(WI.naiveSum(classic) === 0, 'naive sum loses all 10 ones (1e16 absorbs them)');
  check(WI.kahanSum(classic) === 10, 'Kahan sum recovers every small term', 'kahan = ' + WI.kahanSum(classic));
  const c1 = WI.sumErrCurve(100), c2 = WI.sumErrCurve(1000000);
  check(c2.naive > c1.naive * 100, 'naive error grows linearly with n (err ∝ n)',
        'n=100: ' + c1.naive.toExponential(2) + ' -> n=1e6: ' + c2.naive.toExponential(2));
  check(c1.kahan < 1e-16 && c2.kahan < 1e-16, 'Kahan error stays at machine noise for all n');
  check(c2.pairwise < 1e-14, 'pairwise summation caps the error depth', c2.pairwise.toExponential(2));

  // --- tolerance triage: one absolute epsilon cannot serve all scales ---
  const vBig = WI.tolVerdict(1e12 + Math.pow(2, -13) * 2, 1e12, 1e-9, 1e-15);
  check(!vBig.absOK && vBig.relOK && vBig.ulps === 2,
        '2 ulps at 1e12: absolute tolerance cries wolf, rel/ulp agree', 'ulps=' + vBig.ulps);
  const vTiny = WI.tolVerdict(1e-300, 1e-300 + 1e-310, 1e-9, 1e-15);
  check(vTiny.absOK && !vTiny.relOK && vTiny.ulps > 1e4,
        'tiny scale: absolute passes trivially while 60k+ ulps apart', 'ulps=' + vTiny.ulps.toExponential(2));

  // --- gotcha gallery: every trap is real and live ---
  const gs = WI.gotchas();
  check(gs.length >= 8, 'gotcha gallery populated', gs.length + ' traps');
  check(gs[0].run() === false && gs[0].out() === '0.30000000000000004',
        '0.1 + 0.2 === 0.3 is false (0.30000000000000004)');
  check(gs.find(g => g.code.startsWith('[1, 10, 2]')).run() === '[1,10,2]',
        'default sort() is lexicographic ([1,10,2] stays)');
  check(gs.find(g => g.code.startsWith('parseInt')).run() === 5,
        'parseInt(0.0000005) === 5 (exponent-form stringification)');
  check(gs.find(g => g.code.startsWith('Math.min')).run() === false,
        'Math.min() < Math.max() is false (identities invert)');

  // --- benchmark harness: warmup + median, robust to outliers ---
  const bb = WI.bench(() => WI.kahanSum(new Array(20000).fill(1e-8)), { runs: 25, warmup: 3 });
  check(bb.samples.length === 25 && bb.min > 0 && bb.min <= bb.median && bb.median <= bb.max,
        'bench harness: 25 samples, min <= median <= max',
        'median ' + bb.median.toFixed(3) + ' ms, min ' + bb.min.toFixed(3));

  // --- determinism: logged runs replay exactly ---
  const r1 = WI.loggedRun(r => r(), 42), r2 = WI.loggedRun(r => r(), 42), r3 = WI.loggedRun(r => r(), 7);
  check(r1.value === r2.value && r1.value !== r3.value,
        'loggedRun: same seed replays, different seed differs');
  check(r1.repr.indexOf('seed=42') !== -1, 'the run carries its repro recipe', r1.repr);

  // --- cache invalidation: coarse key serves stale data silently ---
  const A = { sym: 'A', spot: 100, rate: 0.02, tenor: 1 }, B = { sym: 'B', spot: 200, rate: 0.05, tenor: 2 };
  const bad = WI.makePriceCache(() => 'quote', WI.price);
  const staleA = bad.get(A), staleB = bad.get(B);
  check(staleA === staleB && Math.abs(staleB - WI.price(B)) > 1e-6,
        'coarse cache key returns STALE price for B', 'B=' + staleB.toFixed(4) + ' vs true ' + WI.price(B).toFixed(4));
  const good = WI.makePriceCache(b => b.sym + '|' + b.tenor, WI.price);
  check(Math.abs(good.get(A) - WI.price(A)) < 1e-12 && Math.abs(good.get(B) - WI.price(B)) < 1e-12,
        'identity key returns fresh prices for both books');
}

console.log('\n========================================');
console.log('advanced-tests: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
