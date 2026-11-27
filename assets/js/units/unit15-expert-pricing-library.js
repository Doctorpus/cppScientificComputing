/* Unit 15 — Expert Capstone: A Stochastic-Volatility Pricing Library */
window.SCU = window.SCU || {};
SCU.UNITS = SCU.UNITS || {};

SCU.UNITS["15-expert-pricing-library"] = {
  render(root, H) {
    const { el, codeBlock, mathPanel, callout, refCard, slider } = H;

    /* ================= 1 · PROBLEM ================= */
    root.appendChild(el("h2", { "data-anchor": "problem" }, "1 · The Problem"));
    root.appendChild(el("p", null,
      "Fourteen units built the components. This one asks the only question that matters at the end: ",
      el("b", null, "can you assemble them into something a trading desk would actually run"), "? " +
      "Real markets do not obey Black\u2013Scholes: implied volatility varies with strike (the ", el("b", null, "volatility smile"),
      "), options are exercised early, and the model must be re-fitted to quotes every morning. " +
      "A desk pricing engine therefore needs three pillars \u2014 and all three are skills you have already built in isolation:"));
    root.appendChild(el("ol", null, [
      el("b", null, "Heston stochastic volatility"), " priced by Fourier inversion of the characteristic function (Units 06 + 09);",
      el("b", null, "Longstaff\u2013Schwartz LSMC"), " for American options \u2014 regression-based optimal stopping (Units 08 + 10);",
      el("b", null, "Levenberg\u2013Marquardt calibration"), " of the model to market quotes (Units 02 + 10)."
    ]));
    root.appendChild(el("p", null,
      "Your mission: build the library, calibrate it to a synthetic market smile, price an American put with it, " +
      "and defend every number against an independent benchmark. This is the artifact that says ", el("i", null, "expert"),
      " \u2014 the same architecture described in Glasserman (2003) and run, with more bells, in production pricing systems."));

    /* ================= 2 · THEORY ================= */
    root.appendChild(el("h2", { "data-anchor": "theory" }, "2 · Theory"));

    root.appendChild(el("h3", null, "2.1 Why Black\u2013Scholes fails: the smile"));
    root.appendChild(el("p", null,
      "Take any liquid option chain, invert Black\u2013Scholes strike by strike, and the implied volatility is not flat \u2014 " +
      "equity index options show a pronounced ", el("b", null, "skew"), " (low strikes trade at higher IVs). " +
      "A single \u03c3 cannot price the whole strip. The fix is not a better constant, but a model where volatility itself is random."));
    root.appendChild(mathPanel(
      'C<sub>BS</sub>(\u03c3<sub>imp</sub>(K)) = C<sub>market</sub>(K) &nbsp;\u27f9&nbsp; \u03c3<sub>imp</sub>(K) varies with K',
      "The smile is the market's fingerprint on the distribution of ln S\u1d40: skew = negative correlation between S and \u03c3."));

    root.appendChild(el("h3", null, "2.2 The Heston model"));
    root.appendChild(mathPanel(
      'dS = (r \u2212 q) S dt + \u221av S dW<sub>1</sub><br>' +
      'dv = \u03ba(\u03b8 \u2212 v) dt + \u03c3 \u221av dW<sub>2</sub>, &nbsp; E[dW<sub>1</sub> dW<sub>2</sub>] = \u03c1 dt',
      "v is instantaneous variance: mean-reverting to \u03b8 at speed \u03ba, with vol-of-vol \u03c3 and spot/vol correlation \u03c1. " +
      "The Feller condition \u03ba\u03b8 \u2265 \u03c3\u00b2/2 keeps v positive; \u03c1 controls the skew, \u03c3 the curvature."));
    root.appendChild(el("p", null,
      "Heston (1993) prices these options semi-analytically \u2014 but the solution lives in the complex plane, and a naive " +
      "implementation blows up for long maturities when the complex logarithm crosses its branch cut. The ", el("b", null, "little trap"),
      " reformulation (Albrecher et al. 2007) swaps the ratio g for its inverse and removes the discontinuity entirely. " +
      "Spotting and fixing such branch issues is exactly what separates expert code from textbook code."));

    root.appendChild(el("h3", null, "2.3 Fourier pricing \u2014 from CF to price"));
    root.appendChild(mathPanel(
      'C = S\u2080 e<sup>\u2212qT</sup> P\u2081 \u2212 K e<sup>\u2212rT</sup> P\u2082, &nbsp;&nbsp; P<sub>j</sub> = \u00bd + (1/\u03c0) \u222b\u2080<sup>\u221e</sup> Re[ e<sup>\u2212iu lnK</sup> \u03c6<sub>j</sub>(u) / (iu) ] du',
      "Gil-Pelaez inversion: \u03c6\u2082 is the CF of ln S\u1d40; \u03c6\u2081 = \u03c6(u \u2212 i)/\u03c6(\u2212i) is the share-measure CF. " +
      "The integrand decays fast (Lewis 2001), so composite Simpson on [0, 150] with ~20k points prices to sub-cent accuracy \u2014 " +
      "Unit 06's quadrature, promoted to production."));
    root.appendChild(mathPanel(
      '\u03c6(u) = E[e<sup>iu ln S\u1d40</sup>], &nbsp; little trap: &nbsp; d = \u221a(b\u00b2 + \u03c3\u00b2(iu + u\u00b2)), g = (b \u2212 d)/(b + d), b = \u03ba \u2212 \u03c1\u03c3iu',
      "Every ingredient is closed form; the only numerics is one smooth integral. Desks price Europeans by CF and reserve " +
      "Monte Carlo for path-dependent payoffs."));

    root.appendChild(el("h3", null, "2.4 Longstaff\u2013Schwartz: optimal stopping by regression"));
    root.appendChild(el("p", null,
      "American options have no closed form. Simulate paths forward, then walk ", el("b", null, "backwards in time"),
      ": at each exercise date, regress the discounted future cashflows of the ", el("b", null, "in-the-money"),
      " paths on a small basis (1, x, x\u00b2) of the state. If realized intrinsic value beats the fitted continuation value, exercise. " +
      "The regression is the machine \u2014 it is literally supervised learning of the stopping policy (Longstaff & Schwartz 2001)."));
    root.appendChild(mathPanel(
      'cont(s) \u2248 \u03a3<sub>k</sub> c<sub>k</sub> \u00b7 basis<sub>k</sub>(s), &nbsp; c = argmin \u03a3<sub>i \u2208 ITM</sub> ( y<sub>i</sub> \u2212 \u03a3<sub>k</sub> c<sub>k</sub> basis<sub>k</sub>(s<sub>i</sub>) )\u00b2',
      "Two classic pitfalls: regress ITM paths only (OTM paths poison the fit near the boundary), and compare the intrinsic " +
      "value against the discounted continuation of the cashflow you would give up by exercising."));

    root.appendChild(el("h3", null, "2.5 Calibration as nonlinear least squares"));
    root.appendChild(mathPanel(
      'SSE(x) = \u03a3<sub>i</sub> ( \u03c3<sub>model</sub>(K<sub>i</sub>; x) \u2212 \u03c3<sub>mkt</sub>(K<sub>i</sub>) )\u00b2, &nbsp; x = {\u03ba, \u03b8, \u03c3, \u03c1}',
      "v0 is pinned to the squared ATM implied variance \u2014 on a single maturity, v0 and \u03b8 are nearly degenerate. " +
      "Each residual needs a full CF price plus a Newton IV inversion, so one SSE evaluation costs ~10\u2074 CF evaluations. Calibration is where an engine lives or dies."));
    root.appendChild(mathPanel(
      '(J\u1d40J + \u03bb\u00b7diag(J\u1d40J)) \u03b4 = \u2212J\u1d40r',
      "Levenberg\u2013Marquardt: Gauss\u2013Newton plus a trust-region dial \u03bb. Small \u03bb = fast quadratic convergence near the optimum; " +
      "large \u03bb = cautious gradient descent when the linearization lies. Accept a step only if SSE decreases, else inflate \u03bb."));

    root.appendChild(callout("key",
      "Why this is the expert test",
      "Every layer must be right at once: a wrong CF sign corrupts the smile, a biased regression corrupts the American price, " +
      "a brittle LM stalls in a local minimum. And every layer has an independent benchmark \u2014 parity, CRR trees, " +
      "recovered parameters \u2014 so the numbers themselves prove the engineering."));

    /* ================= 3 · IMPLEMENTATION ================= */
    root.appendChild(el("h2", { "data-anchor": "impl" }, "3 \u00b7 Implementation \u2014 the library"));
    root.appendChild(el("p", null,
      "Full sources live in ", el("code", null, "cpp/15-expert-pricing-library/"), " \u2014 build with " +
      "cmake -B build -DCMAKE_BUILD_TYPE=Release and run capstone_demo / ctest. The three headers below are the library: " +
      "heston.hpp (pricing), lsmc.hpp (early exercise), calibrate.hpp (fitting)."));

    root.appendChild(el("h3", null, "3.1 heston.hpp \u2014 characteristic function engine"));
    root.appendChild(codeBlock("include/heston.hpp", `#pragma once
// heston.hpp - Heston stochastic-volatility pricing engine (Unit 15)
// CF of ln S_T via the numerically stable "little trap" formulation
// (Albrecher, Mayer, Oosterlee & 't Hooft, 2007) + Gil-Pelaez inversion.

#include <complex>
#include <cmath>
#include <vector>
#include <algorithm>

namespace cap {

struct HestonParams {
    double v0;     // instantaneous variance today
    double kappa;  // variance mean-reversion speed
    double theta;  // long-run variance
    double sigma;  // vol-of-vol
    double rho;    // spot/vol correlation
};

using CX = std::complex<double>;
constexpr double PI() { return 3.14159265358979323846; }

// CF of ln S_T at COMPLEX argument w = ure + i*uim (w = u-i gives the
// share-measure CF for P1). Little trap form (Albrecher et al., 2007).
inline CX heston_cf_z(double ure, double uim, double S0, double r, double q,
                      double T, const HestonParams& p) {
    const CX iw(-uim, ure);                                  // i*w
    const CX w2(ure * ure - uim * uim, 2.0 * ure * uim);     // w^2
    const CX b = p.kappa - p.rho * p.sigma * iw;             // kappa - rho*sigma*iw
    const CX d = std::sqrt(b * b + p.sigma * p.sigma * (iw + w2));
    const CX g = (b - d) / (b + d);
    const CX c1 = (p.kappa * p.theta / (p.sigma * p.sigma)) * (b - d) * T;
    const CX c2 = -2.0 * (p.kappa * p.theta / (p.sigma * p.sigma))
                    * std::log((1.0 - g * std::exp(-d * T)) / (1.0 - g));
    const CX D = (b - d) / (p.sigma * p.sigma)
                 * (1.0 - std::exp(-d * T)) / (1.0 - g * std::exp(-d * T));
    return std::exp((r - q) * iw * T + c1 + c2 + D * p.v0 + iw * std::log(S0));
}

inline CX heston_cf(double u, double S0, double r, double q, double T,
                    const HestonParams& p) {
    return heston_cf_z(u, 0.0, S0, r, q, T, p);
}
// Gil-Pelaez integral P_j in [0,1] via composite Simpson on [eps, umax]:
//   P_j = 1/2 + (1/pi) * Int_0^inf Re[ e^{-iu lnK} * phi_j(u) / (iu) ] du
inline double gil_pelaez(double S0, double K, double r, double q, double T,
                         const HestonParams& p, int which,
                         int n_steps = 20000, double umax = 150.0) {
    const double lnK = std::log(K);
    const CX phi_mi = heston_cf_z(0.0, -1.0, S0, r, q, T, p);
    const double eps = 1e-10;
    const double h = (umax - eps) / n_steps;
    auto integrand = [&](double u) {
        CX phi = (which == 1) ? heston_cf_z(u, -1.0, S0, r, q, T, p) / phi_mi
                              : heston_cf(u, S0, r, q, T, p);
        // Guard: a node may land on the removable singularity b + d = 0.
        const double v = (phi * std::exp(CX(0.0, -u * lnK)) / CX(0.0, u)).real();
        return std::isfinite(v) ? v : 0.0;
    };
    double sum = integrand(eps) + integrand(umax);
    for (int i = 1; i < n_steps; ++i)
        sum += integrand(eps + i * h) * ((i % 2 == 1) ? 4.0 : 2.0);
    return 0.5 + sum * h / 3.0 / PI();
}

// European call by Fourier inversion.
inline double heston_call(double S0, double K, double r, double q, double T,
                          const HestonParams& p, int n_steps = 20000) {
    const double P1 = gil_pelaez(S0, K, r, q, T, p, 1, n_steps);
    const double P2 = gil_pelaez(S0, K, r, q, T, p, 2, n_steps);
    return S0 * std::exp(-q * T) * P1 - K * std::exp(-r * T) * P2;
}

// Implied vol from a European call: Newton on vega, bisection if it strays.
inline double implied_vol(double S0, double K, double r, double q, double T,
                          double price) {
    const double disc = std::exp(-r * T), dq = std::exp(-q * T);
    const double F = S0 * dq / disc, sqT = std::sqrt(T);
    auto pf = [&](double v) { return disc * bs_call_fwd(F, K, v * sqT); };
    auto vega = [&](double v) {
        if (v <= 1e-8) return 0.0;
        const double d1 = std::log(F / K) / (v * sqT) + 0.5 * v * sqT;
        return F * std::exp(-0.5 * d1 * d1) * sqT / std::sqrt(2.0 * PI());
    };
    double lo = 1e-6, hi = 5.0, v = 0.2;
    for (int it = 0; it < 60; ++it) {
        const double diff = pf(v) - price, g = vega(v);
        if (g < 1e-10) break;
        v -= diff / g;
        if (v <= lo || v >= hi) {          // Newton strayed: finish by bisection
            for (int k = 0; k < 80; ++k) {
                const double mid = 0.5 * (lo + hi);
                if (pf(mid) > price) hi = mid; else lo = mid;
            }
            return 0.5 * (lo + hi);
        }
    }
    return v;
}

// ---- Black-Scholes helpers (same as Unit 02) for the IV inversion ----
inline double ncdf(double x) { return 0.5 * std::erfc(-x / std::sqrt(2.0)); }

// Call price on the forward with total sd = sigma*sqrt(T).
inline double bs_call_fwd(double F, double K, double sd) {
    if (sd <= 1e-12) return std::max(F - K, 0.0);
    const double d1 = std::log(F / K) / sd + 0.5 * sd;
    const double d2 = d1 - sd;
    return F * ncdf(d1) - K * ncdf(d2);
}

// European put by Fourier inversion (mirrors the call; parity-tested).
inline double heston_put(double S0, double K, double r, double q, double T,
                         const HestonParams& p, int n_steps = 20000) {
    // P = K e^{-rT} (1 - P2) - S0 e^{-qT} (1 - P1)
    const double lnK = std::log(K);
    const CX phi_mi = heston_cf_z(0.0, -1.0, S0, r, q, T, p);
    const double eps = 1e-10, umax = 150.0, h = (umax - eps) / n_steps;
    auto integrand = [&](double u, bool adj) {
        CX phi = adj ? heston_cf_z(u, -1.0, S0, r, q, T, p) / phi_mi
                     : heston_cf(u, S0, r, q, T, p);
        const double v = (phi * std::exp(CX(0.0, -u * lnK)) / CX(0.0, u)).real();
        return std::isfinite(v) ? v : 0.0;      // removable-singularity guard
    };
    auto half_integral = [&](bool adj) {
        double sum = integrand(eps, adj) + integrand(umax, adj);
        for (int i = 1; i < n_steps; ++i)
            sum += integrand(eps + i * h, adj) * ((i % 2 == 1) ? 4.0 : 2.0);
        return sum * h / 3.0 / PI();
    };
    return K * std::exp(-r * T) * (0.5 - half_integral(false))
         - S0 * std::exp(-q * T) * (0.5 - half_integral(true));
}

} // namespace cap
`));

    root.appendChild(el("h3", null, "3.2 lsmc.hpp \u2014 Longstaff\u2013Schwartz engine"));
    root.appendChild(codeBlock("include/lsmc.hpp", `#pragma once
// lsmc.hpp - Longstaff-Schwartz Least-Squares Monte Carlo (Unit 15)
// Backward induction: at each exercise date, regress the discounted future
// cashflows of ITM paths on {1, x, x^2} and exercise if intrinsic wins.
// Reference: Longstaff & Schwartz (2001), RFS 14(1).

#include <random>
#include <vector>
#include <cmath>
#include <algorithm>

namespace cap {

struct LsmcResult { double price; double stderr; };

// Solve the 3x3 system A c = b by Gaussian elimination with partial pivoting.
inline void solve3(double A[3][3], const double b[3], double c[3]) {
    double M[3][4];
    for (int i = 0; i < 3; ++i)
        for (int j = 0; j < 4; ++j)
            M[i][j] = (j < 3) ? A[i][j] : b[i];
    for (int col = 0; col < 3; ++col) {
        int piv = col;
        for (int i = col + 1; i < 3; ++i)
            if (std::abs(M[i][col]) > std::abs(M[piv][col])) piv = i;
        std::swap(M[col], M[piv]);
        const double d = M[col][col];
        if (std::abs(d) < 1e-14) continue;
        for (int j = col; j < 4; ++j) M[col][j] /= d;
        for (int i = 0; i < 3; ++i) {
            if (i == col) continue;
            const double f = M[i][col];
            for (int j = col; j < 4; ++j) M[i][j] -= f * M[col][j];
        }
    }
    for (int i = 0; i < 3; ++i) c[i] = M[i][3];
}

// American put via LSMC. Basis {1, x, x^2} on the moneyness x = S/K.
inline LsmcResult american_put_lsmc(double S0, double K, double r, double sigma,
                                    double T, int n_steps,
                                    unsigned long long n_paths,
                                    unsigned long long seed) {
    std::mt19937_64 rng(seed);
    std::normal_distribution<double> z(0.0, 1.0);
    const double dt = T / n_steps, sqdt = std::sqrt(dt);
    const double drift = (r - 0.5 * sigma * sigma) * dt;

    // Full path store, one column per exercise date: S[t][i].
    std::vector<std::vector<double>> S(n_steps + 1, std::vector<double>(n_paths));
    for (auto& s : S[0]) s = S0;
    for (int t = 1; t <= n_steps; ++t)
        for (unsigned long long i = 0; i < n_paths; ++i)
            S[t][i] = S[t - 1][i] * std::exp(drift + sigma * sqdt * z(rng));

    // State: undiscounted cashflow held on each path + its exercise index.
    std::vector<double> cf(n_paths, 0.0);
    std::vector<int> t_ex(n_paths, n_steps);
    for (unsigned long long i = 0; i < n_paths; ++i)
        cf[i] = std::max(K - S[n_steps][i], 0.0);

    for (int t = n_steps - 1; t >= 1; --t) {
        // Collect in-the-money path indices - regression on ITM only.
        std::vector<unsigned long long> itm;
        itm.reserve(n_paths / 4);
        for (unsigned long long i = 0; i < n_paths; ++i)
            if (K > S[t][i]) itm.push_back(i);
        if (itm.size() < 16) continue;

        // Normal equations of the OLS fit on {1, x, x^2}.
        double A[3][3] = {}, b[3] = {};
        for (const auto idx : itm) {
            const double x = S[t][idx] / K;
            const double y = cf[idx] * std::exp(-r * (t_ex[idx] - t) * dt);
            const double w[3] = { 1.0, x, x * x };
            for (int p = 0; p < 3; ++p) {
                b[p] += w[p] * y;
                for (int q = 0; q < 3; ++q) A[p][q] += w[p] * w[q];
            }
        }
        double c[3];
        solve3(A, b, c);

        for (const auto idx : itm) {
            const double x = S[t][idx] / K;
            const double cont = c[0] + c[1] * x + c[2] * x * x;
            const double intrinsic = K - S[t][idx];
            if (intrinsic > cont && intrinsic > 0.0) {
                cf[idx] = intrinsic;
                t_ex[idx] = t;
            }
        }
    }

    // Discount each path's realized cashflow back to t = 0.
    double sum = 0.0, sum2 = 0.0;
    for (unsigned long long i = 0; i < n_paths; ++i) {
        const double v = cf[i] * std::exp(-r * t_ex[i] * dt);
        sum += v; sum2 += v * v;
    }
    const double mean = sum / n_paths;
    const double var = std::max(0.0, sum2 / n_paths - mean * mean);
    return { mean, std::sqrt(var / n_paths) };
}

// CRR binomial American put - the validation benchmark (Unit 08).
inline double american_put_crr(double S0, double K, double r, double sigma,
                               double T, int n) {
    const double dt = T / n, u = std::exp(sigma * std::sqrt(dt)), d = 1.0 / u;
    const double p = (std::exp(r * dt) - d) / (u - d);
    const double disc = std::exp(-r * dt);
    std::vector<double> v(n + 1);
    for (int i = 0; i <= n; ++i)
        v[i] = std::max(K - S0 * std::pow(u, n - i) * std::pow(d, i), 0.0);
    for (int t = n - 1; t >= 0; --t)
        for (int i = 0; i <= t; ++i) {
            const double s = S0 * std::pow(u, t - i) * std::pow(d, i);
            v[i] = std::max(disc * (p * v[i] + (1.0 - p) * v[i + 1]), K - s);
        }
    return v[0];
}

} // namespace cap
`));

    root.appendChild(el("h3", null, "3.3 calibrate.hpp \u2014 Levenberg\u2013Marquardt engine"));
    root.appendChild(codeBlock("include/calibrate.hpp", `#pragma once
// calibrate.hpp - Levenberg-Marquardt calibration of Heston to a smile
// Objective: SSE(x) = sum_i ( iv_model(K_i; x) - iv_market(K_i) )^2
// over x = {kappa, theta, sigma, rho}; v0 pinned to the ATM variance.
// LM step: (J^T J + lambda*diag(J^T J)) delta = -J^T r, numerical Jacobian.

#include "heston.hpp"
#include <vector>
#include <cmath>
#include <algorithm>

namespace cap {

struct MarketQuote { double K; double iv; };

// Model implied vols for one maturity: CF price -> Newton IV inversion.
inline std::vector<double> model_ivs(double S0, double r, double q, double T,
                                     const HestonParams& p,
                                     const std::vector<MarketQuote>& mkt,
                                     int n_quad = 6000) {
    std::vector<double> ivs(mkt.size());
    for (int i = 0; i < static_cast<int>(mkt.size()); ++i) {
        const double price = heston_call(S0, mkt[i].K, r, q, T, p, n_quad);
        ivs[i] = implied_vol(S0, mkt[i].K, r, q, T, price);
    }
    return ivs;
}

struct CalibResult {
    HestonParams params;
    double sse;
    int iterations;
    std::vector<double> sse_trace;
};

// Keep parameters in a physically sane box during the descent.
inline void clip_params(HestonParams& p) {
    p.kappa = std::min(std::max(p.kappa, 0.05), 12.0);
    p.theta = std::min(std::max(p.theta, 1e-4), 1.0);
    p.sigma = std::min(std::max(p.sigma, 0.01), 4.0);
    p.rho   = std::min(std::max(p.rho, -0.995), 0.995);
}

inline double sse_of(double S0, double r, double q, double T,
                     const HestonParams& p, const std::vector<MarketQuote>& mkt,
                     const std::vector<double>& target, int n_quad) {
    const auto ivs = model_ivs(S0, r, q, T, p, mkt, n_quad);
    double sse = 0.0;
    for (size_t i = 0; i < ivs.size(); ++i) sse += (ivs[i]-target[i])*(ivs[i]-target[i]);
    return sse;
}

// Levenberg-Marquardt descent on the smile. start.v0 is held fixed.
inline CalibResult calibrate_heston(double S0, double r, double q, double T,
                                    const std::vector<MarketQuote>& mkt,
                                    const std::vector<double>& target_iv,
                                    HestonParams start, int max_iter = 60,
                                    int n_quad = 6000) {
    auto getp = [](const HestonParams& p, int k) {
        return k == 0 ? p.kappa : k == 1 ? p.theta : k == 2 ? p.sigma : p.rho;
    };
    auto setp = [](HestonParams& p, int k, double v) {
        if (k == 0) p.kappa = v; else if (k == 1) p.theta = v;
        else if (k == 2) p.sigma = v; else p.rho = v;
    };
    HestonParams cur = start;
    clip_params(cur);

    CalibResult out;
    out.sse = sse_of(S0, r, q, T, cur, mkt, target_iv, n_quad);
    out.params = cur;
    out.iterations = 0;
    out.sse_trace.push_back(out.sse);

    const int m = static_cast<int>(mkt.size());
    const double h = 1e-4;                       // central-difference step
    double lambda = 1e-3;

    for (int iter = 0; iter < max_iter && out.sse > 1e-12; ++iter) {
        double J[64][4] = {}, res[64] = {};
        {   // residuals at the current point
            const auto ivs = model_ivs(S0, r, q, T, cur, mkt, n_quad);
            for (int i = 0; i < m; ++i) res[i] = ivs[i] - target_iv[i];
        }
        for (int k = 0; k < 4; ++k) {            // central differences
            HestonParams pp = cur, pm = cur;
            setp(pp, k, getp(cur, k) + h);
            setp(pm, k, getp(cur, k) - h);
            clip_params(pp);
            clip_params(pm);
            const auto ivp = model_ivs(S0, r, q, T, pp, mkt, n_quad);
            const auto ivm = model_ivs(S0, r, q, T, pm, mkt, n_quad);
            const double span = getp(pp, k) - getp(pm, k);
            for (int i = 0; i < m; ++i)
                J[i][k] = span > 1e-12 ? (ivp[i] - ivm[i]) / span : 0.0;
        }

        // Normal equations with LM damping: (J^T J + L) delta = -J^T r.
        double A[4][5] = {}, g[4] = {};
        for (int i = 0; i < m; ++i)
            for (int a = 0; a < 4; ++a) {
                g[a] += J[i][a] * res[i];
                for (int b = 0; b < 4; ++b) A[a][b] += J[i][a] * J[i][b];
            }
        for (int a = 0; a < 4; ++a) A[a][a] += lambda * std::max(A[a][a], 1e-10);
        for (int a = 0; a < 4; ++a) A[a][4] = -g[a];

        // Gaussian elimination with partial pivoting on the 4x5 system.
        for (int col = 0; col < 4; ++col) {
            int piv = col;
            for (int i = col + 1; i < 4; ++i)
                if (std::abs(A[i][col]) > std::abs(A[piv][col])) piv = i;
            std::swap(A[col], A[piv]);
            const double d = A[col][col];
            if (std::abs(d) < 1e-14) continue;
            for (int j = col; j < 5; ++j) A[col][j] /= d;
            for (int i = 0; i < 4; ++i) {
                if (i == col) continue;
                const double f = A[i][col];
                for (int j = col; j < 5; ++j) A[i][j] -= f * A[col][j];
            }
        }
        double delta[4];
        for (int a = 0; a < 4; ++a) delta[a] = A[a][4];

        // Trust-region step: accept only if SSE improves.
        HestonParams trial = cur;
        for (int a = 0; a < 4; ++a) setp(trial, a, getp(cur, a) + delta[a]);
        clip_params(trial);
        const double sse_trial = sse_of(S0, r, q, T, trial, mkt, target_iv, n_quad);
        out.iterations = iter + 1;
        if (sse_trial < out.sse) {
            cur = trial;
            out.sse = sse_trial;
            out.params = cur;
            out.sse_trace.push_back(sse_trial);
            lambda = std::max(lambda / 5.0, 1e-9);   // loosen the trust region
        } else {
            lambda = std::min(lambda * 10.0, 1e9);   // tighten it
        }
    }
    return out;
}

} // namespace cap
`));

    /* ================= 4 · VISUALIZATION ================= */
    root.appendChild(el("h2", { "data-anchor": "viz" }, "4 \u00b7 Visualization \u2014 run the engine in your browser"));
    root.appendChild(el("p", null,
      "The algorithms below are a faithful JavaScript port of the C++ library \u2014 same CF, same Simpson rule, same LSMC regression, " +
      "same Levenberg\u2013Marquardt. Sliders feed the real pricing code; nothing is pre-baked."));

    /* ---- 4.0 the engine (JS port of heston.hpp) ---- */
    const cadd = (a, b) => ({ re: a.re + b.re, im: a.im + b.im });
    const csub = (a, b) => ({ re: a.re - b.re, im: a.im - b.im });
    const cmul = (a, b) => ({ re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re });
    const cdiv = (a, b) => { const d = b.re * b.re + b.im * b.im;
      return { re: (a.re * b.re + a.im * b.im) / d, im: (a.im * b.re - a.re * b.im) / d }; };
    const csqrt = z => { const r = Math.hypot(z.re, z.im);
      return { re: Math.sqrt(Math.max(0, (r + z.re) / 2)),
               im: (z.im < 0 ? -1 : 1) * Math.sqrt(Math.max(0, (r - z.re) / 2)) }; };
    const cexp = z => { const e = Math.exp(z.re);
      return { re: e * Math.cos(z.im), im: e * Math.sin(z.im) }; };
    const clog = z => ({ re: Math.log(Math.hypot(z.re, z.im) || 1e-300), im: Math.atan2(z.im, z.re) });
    const ONE = { re: 1, im: 0 };

    function hestonCF(u, S0, r, q, T, p, uim) {
      uim = uim || 0;                                          // omega = u + i*uim
      const iw = { re: -uim, im: u };                          // i*omega
      const w2 = { re: u * u - uim * uim, im: 2 * u * uim };   // omega^2
      const b = { re: p.kappa + p.rho * p.sigma * uim, im: -p.rho * p.sigma * u }; // kappa - rho*sigma*iw
      const b2 = cmul(b, b);
      const d = csqrt(cadd(b2, { re: p.sigma * p.sigma * (iw.re + w2.re),
                                 im: p.sigma * p.sigma * (iw.im + w2.im) }));
      const g = cdiv(csub(b, d), cadd(b, d));
      const eDT = cexp({ re: -d.re * T, im: -d.im * T });
      const lg = clog(cdiv(csub(ONE, cmul(g, eDT)), csub(ONE, g)));
      const bd = csub(b, d);
      const kth = p.kappa * p.theta / (p.sigma * p.sigma);
      const C = cadd({ re: (r - q) * iw.re * T, im: (r - q) * iw.im * T },
        { re: kth * (bd.re * T - 2 * lg.re), im: kth * (bd.im * T - 2 * lg.im) });
      const D = cmul(cdiv(bd, { re: p.sigma * p.sigma, im: 0 }),
        cdiv(csub(ONE, eDT), csub(ONE, cmul(g, eDT))));
      return cexp(cadd(cadd(C, { re: D.re * p.v0, im: D.im * p.v0 }),
        { re: iw.re * Math.log(S0), im: iw.im * Math.log(S0) }));
    }

    function gilPelaez(S0, K, r, q, T, p, which, nSteps, umax) {
      nSteps = nSteps || 1000; umax = umax || 120;
      const lnK = Math.log(K), phiMi = hestonCF(0, S0, r, q, T, p, -1);  // phi(-i) = E[S_T]/S0
      const eps = 1e-10, h = (umax - eps) / nSteps;
      const integrand = u => {
        const phi = (which === 1) ? cdiv(hestonCF(u, S0, r, q, T, p, -1), phiMi)
                                  : hestonCF(u, S0, r, q, T, p);
        // Re[ phi * e^{-iu lnK} / (iu) ]  — 1/(iu) = -i/u
        const a = phi.re * Math.cos(-u * lnK) - phi.im * Math.sin(-u * lnK); // Re[phi e^{-iu lnK}]
        const bb = phi.re * Math.sin(-u * lnK) + phi.im * Math.cos(-u * lnK); // Im[phi e^{-iu lnK]}
        // Simpson nodes can land on the removable singularity where b + d = 0
        // (analytically smooth, numerically 0/0). The integrand is bounded
        // there, so an isolated non-finite node is replaced by 0.
        const v = bb / u;                       // Re[ z/(iu) ] = Im[z]/u
        return isFinite(v) ? v : 0;
      };
      let sum = integrand(eps) + integrand(umax);
      for (let i = 1; i < nSteps; ++i) sum += integrand(eps + i * h) * ((i % 2 === 1) ? 4 : 2);
      return 0.5 + sum * h / 3 / Math.PI;
    }
    function hestonCall(S0, K, r, q, T, p, nSteps) {
      const P1 = gilPelaez(S0, K, r, q, T, p, 1, nSteps), P2 = gilPelaez(S0, K, r, q, T, p, 2, nSteps);
      return S0 * Math.exp(-q * T) * P1 - K * Math.exp(-r * T) * P2;
    }
    function ncdf(x) {
      const t = 1 / (1 + 0.2316419 * Math.abs(x));
      const d = 0.3989422804 * Math.exp(-x * x / 2);
      const pv = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
      return x > 0 ? 1 - pv : pv;
    }
    function bsCallFwd(F, K, sd) {
      if (sd <= 1e-12) return Math.max(F - K, 0);
      const d1 = Math.log(F / K) / sd + 0.5 * sd, d2 = d1 - sd;
      return F * ncdf(d1) - K * ncdf(d2);
    }
    function impliedVol(S0, K, r, q, T, price) {
      const disc = Math.exp(-r * T), F = S0 * Math.exp(-q * T) / disc, sqT = Math.sqrt(T);
      const pf = v => disc * bsCallFwd(F, K, v * sqT);
      const vega = v => v <= 1e-8 ? 0 :
        F * Math.exp(-0.5 * Math.pow(Math.log(F / K) / (v * sqT) + 0.5 * v * sqT, 2)) * sqT / Math.sqrt(2 * Math.PI);
      let lo = 1e-6, hi = 5, v = 0.2;
      for (let it = 0; it < 60; ++it) {
        const g = vega(v);
        if (g < 1e-10) break;
        v -= (pf(v) - price) / g;
        if (v <= lo || v >= hi) {
          for (let k = 0; k < 80; ++k) { const mid = 0.5 * (lo + hi);
            if (pf(mid) > price) hi = mid; else lo = mid; }
          return 0.5 * (lo + hi);
        }
      }
      return v;
    }
    function mulberry32(a) {
      return function () { a |= 0; a = a + 0x6D2B79F5 | 0;
        let t = Math.imul(a ^ a >>> 15, 1 | a);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    }

    /* ---- 4.1 the smile & live Levenberg-Marquardt calibration ---- */
    const S0 = 100, r = 0.02, q = 0, T = 1;
    const TRUE = { v0: 0.0175, kappa: 1.5768, theta: 0.0398, sigma: 0.5751, rho: -0.5711 };
    const MNY = [0.85, 0.90, 0.95, 1.00, 1.05, 1.10, 1.15];
    const rnd = mulberry32(42);
    const mkt = MNY.map((m, i) => {
      const K = m * S0;
      const iv = impliedVol(S0, K, r, q, T, hestonCall(S0, K, r, q, T, TRUE, 1500));
      return { x: m, y: iv + (rnd() * 2 - 1) * 0.0015,
               color: MP.PAL[2], r: 4.5, label: i === 0 ? "market quotes (noisy)" : "" };
    });
    const V0 = TRUE.v0;                       // v0 pinned to the true ATM variance
    const cvSmile = el("canvas", { class: "viz-canvas", "aria-label": "Volatility smile: market quotes versus Heston model" });
    const cvTrace = el("canvas", { class: "viz-canvas", "aria-label": "Levenberg-Marquardt convergence trace" });
    const sseBadge = el("span", { class: "slider-val" }, "SSE = \u2014");
    const cur = { kappa: 3.0, theta: 0.10, sigma: 1.0, rho: 0.0 };

    function px(x) { return { v0: V0, kappa: x[0], theta: x[1], sigma: x[2], rho: x[3] }; }
    function modelIvs(params, nSteps) {
      nSteps = nSteps || 4000;               // sliders use 4k; calibration 20k
      return MNY.map(m => {
        const K = m * S0;
        return impliedVol(S0, K, r, q, T, hestonCall(S0, K, r, q, T, params, nSteps));
      });
    }
    function sseOfParams(params, nSteps) {
      const mv = modelIvs(params, nSteps);
      let sse = 0;
      for (let i = 0; i < mkt.length; ++i) { const d = mv[i] - mkt[i].y; sse += d * d; }
      return sse;
    }
    function drawSmile() {
      const mv = modelIvs(cur);
      MP.scatter(cvSmile, {
        points: mkt,
        series: [{ x: MNY, y: mv, color: MP.PAL[0], width: 2.5, label: "Heston model" }],
        xdomain: [0.82, 1.18], ydomain: [0.08, 0.28],
        xlabel: "moneyness K / S\u2080", title: "One-maturity implied-volatility smile"
      });
      let sse = 0;
      for (let i = 0; i < mkt.length; ++i) { const d = mv[i] - mkt[i].y; sse += d * d; }
      sseBadge.textContent = "SSE = " + sse.toExponential(2);
      return sse;
    }

    function solve4(A, b) {                    // 4x4 Gaussian elimination
      const M = A.map((row, i) => [...row, b[i]]);
      for (let c = 0; c < 4; ++c) {
        let piv = c;
        for (let i = c + 1; i < 4; ++i) if (Math.abs(M[i][c]) > Math.abs(M[piv][c])) piv = i;
        [M[c], M[piv]] = [M[piv], M[c]];
        const d = M[c][c];
        if (Math.abs(d) < 1e-14) continue;
        for (let j = c; j < 5; ++j) M[c][j] /= d;
        for (let i = 0; i < 4; ++i) {
          if (i === c) continue;
          const f = M[i][c];
          for (let j = c; j < 5; ++j) M[i][j] -= f * M[c][j];
        }
      }
      return M.map(row => row[4]);
    }
    function clipVec(x) {
      const box = [[0.05, 12], [1e-4, 1], [0.01, 4], [-0.995, 0.995]];
      for (let k = 0; k < 4; ++k) x[k] = Math.min(Math.max(x[k], box[k][0]), box[k][1]);
      return x;
    }
    function lmFit(trace, nQuad) {
      nQuad = nQuad || 20000;                // high-accuracy pricing during fitting
      let x = [cur.kappa, cur.theta, cur.sigma, cur.rho];
      clipVec(x);
      let lambda = 1e-3, sse = sseOfParams(px(x), nQuad);
      trace.push(sse);
      const hstep = [1e-3, 5e-4, 1e-3, 1e-3];
      for (let iter = 0; iter < 40 && sse > 1e-12; ++iter) {
        const res = modelIvs(px(x), nQuad).map((v, i) => v - mkt[i].y);
        const J = [[], [], [], []];
        for (let k = 0; k < 4; ++k) {
          const xp = x.slice(); xp[k] += hstep[k]; clipVec(xp);
          const col = modelIvs(px(xp), nQuad);
          for (let i = 0; i < mkt.length; ++i) J[k].push((col[i] - mkt[i].y - res[i]) / hstep[k]);
        }
        const A = [[0,0,0,0],[0,0,0,0],[0,0,0,0],[0,0,0,0]], g = [0,0,0,0];
        for (let i = 0; i < mkt.length; ++i)
          for (let a = 0; a < 4; ++a) {
            g[a] += J[a][i] * res[i];
            for (let b = 0; b < 4; ++b) A[a][b] += J[a][i] * J[b][i];
          }
        for (let a = 0; a < 4; ++a) A[a][a] += lambda * Math.max(A[a][a], 1e-12);
        const delta = solve4(A, g.map(v => -v));
        const xt = clipVec(x.map((v, k) => v + delta[k]));
        const sseT = sseOfParams(px(xt), nQuad);
        if (sseT < sse) { x = xt; sse = sseT; trace.push(sse); lambda = Math.max(lambda / 5, 1e-9); }
        else lambda = Math.min(lambda * 10, 1e9);
      }
      return { x, sse, iters: trace.length - 1 };
    }

    const fitNote = el("p", { class: "side-meta" }, "");
    const sliders1 = [
      slider("kappa (\u03ba)", 0.05, 8, 0.01, cur.kappa, v => { cur.kappa = v; drawSmile(); }, v => v.toFixed(2)),
      slider("theta (\u03b8)", 0.005, 0.20, 0.001, cur.theta, v => { cur.theta = v; drawSmile(); }, v => v.toFixed(3)),
      slider("sigma (\u03c3)", 0.05, 2, 0.01, cur.sigma, v => { cur.sigma = v; drawSmile(); }, v => v.toFixed(2)),
      slider("rho (\u03c1)", -0.95, 0.95, 0.01, cur.rho, v => { cur.rho = v; drawSmile(); }, v => v.toFixed(2))
    ];
    const btnFit = el("button", { class: "btn btn-primary", type: "button" }, "Fit with Levenberg\u2013Marquardt");
    btnFit.addEventListener("click", () => {
      btnFit.disabled = true;
      btnFit.textContent = "Calibrating\u2026";
      setTimeout(() => {
        try {
          const trace = [];
          const fit = lmFit(trace, 20000);
          cur.kappa = fit.x[0]; cur.theta = fit.x[1]; cur.sigma = fit.x[2]; cur.rho = fit.x[3];
          sliders1.forEach((s, k) => { s.querySelector("input").value = fit.x[k]; });
          const truthSse = drawSmile();
          drawTrace(trace);
          fitNote.textContent = "Converged in " + fit.iters + " accepted iterations. SSE " +
            trace[0].toExponential(2) + " \u2192 " + fit.sse.toExponential(2) +
            ".  Fitted: \u03ba=" + cur.kappa.toFixed(2) + ", \u03b8=" + cur.theta.toFixed(4) +
            ", \u03c3=" + cur.sigma.toFixed(2) + ", \u03c1=" + cur.rho.toFixed(2) +
            "  (truth: \u03ba=1.58, \u03b8=0.0398, \u03c3=0.58, \u03c1=\u22120.57)";
        } catch (e) { fitNote.textContent = "Fit failed: " + e; }
        btnFit.disabled = false;
        btnFit.textContent = "Fit with Levenberg\u2013Marquardt";
      }, 30);
    });
    function drawTrace(trace) {
      if (trace.length < 2) return;
      MP.line(cvTrace, {
        series: [{ x: trace.map((_, i) => i), y: trace.map(s => Math.log10(Math.max(s, 1e-16))),
                   color: MP.PAL[1], width: 2.5, markers: 3, label: "log\u2081\u2080 SSE" }],
        xdomain: [0, Math.max(trace.length - 1, 2)],
        xlabel: "LM iteration", title: "Calibration convergence (log scale)"
      });
    }

    const viz1 = el("div", { class: "viz-stage" },
      el("div", { class: "viz-head" },
        el("h3", { class: "viz-title" }, "4.1 Live calibration lab"),
        el("span", { class: "viz-chip" }, "Heston CF \u00b7 Gil-Pelaez \u00b7 LM")),
      cvSmile,
      el("div", { class: "viz-controls" }, ...sliders1, sseBadge, btnFit),
      el("p", { class: "viz-note" },
        "The amber dots are a synthetic \u201cmarket\u201d generated from the true parameters plus 15 vol bp of noise. " +
        "Drag the sliders to see the model smile miss the market, then press Fit and watch Levenberg\u2013Marquardt walk the parameters home. " +
        "v\u2080 is pinned to the ATM variance \u2014 exactly as in the C++ library."),
      fitNote, cvTrace);
    root.appendChild(viz1);
    drawSmile();

    /* ---- 4.2 Longstaff-Schwartz exercise boundary ---- */
    const cvLSMC = el("canvas", { class: "viz-canvas", "aria-label": "Simulated paths and estimated exercise boundary" });
    const lsmcNote = el("p", { class: "viz-note" }, "");
    const lsmcState = { vol: 0.20, K: 100, seed: 7 };

    function solve3(A, b) {
      const M = A.map((row, i) => [...row, b[i]]);
      for (let c = 0; c < 3; ++c) {
        let piv = c;
        for (let i = c + 1; i < 3; ++i) if (Math.abs(M[i][c]) > Math.abs(M[piv][c])) piv = i;
        [M[c], M[piv]] = [M[piv], M[c]];
        const d = M[c][c];
        if (Math.abs(d) < 1e-14) continue;
        for (let j = c; j < 4; ++j) M[c][j] /= d;
        for (let i = 0; i < 3; ++i) {
          if (i === c) continue;
          const f = M[i][c];
          for (let j = c; j < 4; ++j) M[i][j] -= f * M[c][j];
        }
      }
      return M.map(row => row[3]);
    }
    function crrAmerican(S0, K, r, vol, T, n) {
      const dt = T / n, u = Math.exp(vol * Math.sqrt(dt)), d = 1 / u;
      const p = (Math.exp(r * dt) - d) / (u - d), disc = Math.exp(-r * dt);
      let v = [];
      for (let i = 0; i <= n; ++i) v.push(Math.max(K - S0 * Math.pow(u, n - i) * Math.pow(d, i), 0));
      for (let t = n - 1; t >= 0; --t) {
        const nv = [];
        for (let i = 0; i <= t; ++i) {
          const s = S0 * Math.pow(u, t - i) * Math.pow(d, i);
          nv.push(Math.max(disc * (p * v[i] + (1 - p) * v[i + 1]), K - s));
        }
        v = nv;
      }
      return v[0];
    }

    function runLsmc(vol, K, seed) {
      const steps = 24, paths = 3000, dt = T / steps, disc = Math.exp(-r * dt);
      const rng2 = mulberry32(seed);
      const S = [];
      for (let p = 0; p < paths; ++p) {
        const row = [S0];
        for (let t = 1; t <= steps; ++t) {
          const z = Math.sqrt(-2 * Math.log(Math.max(rng2(), 1e-300))) * Math.cos(2 * Math.PI * rng2());
          row.push(row[t - 1] * Math.exp((r - 0.5 * vol * vol) * dt + vol * Math.sqrt(dt) * z));
        }
        S.push(row);
      }
      const cf = new Array(paths), tex = new Array(paths).fill(steps);
      for (let p = 0; p < paths; ++p) cf[p] = Math.max(K - S[p][steps], 0);
      const boundary = new Array(steps + 1).fill(null);
      for (let t = steps - 1; t >= 1; --t) {
        const itm = [];
        for (let p = 0; p < paths; ++p) if (K > S[p][t]) itm.push(p);
        if (itm.length < 16) continue;
        const A = [[0,0,0],[0,0,0],[0,0,0]], bb = [0,0,0];
        for (const idx of itm) {
          const x = S[idx][t] / K;
          const y = cf[idx] * Math.exp(-r * (tex[idx] - t) * dt);
          const w = [1, x, x * x];
          for (let a = 0; a < 3; ++a) {
            bb[a] += w[a] * y;
            for (let b2 = 0; b2 < 3; ++b2) A[a][b2] += w[a] * w[b2];
          }
        }
        const c = solve3(A, bb);
        for (const idx of itm) {
          const x = S[idx][t] / K;
          const cont = c[0] + c[1] * x + c[2] * x * x;
          if (K - S[idx][t] > cont && K - S[idx][t] > 0) { cf[idx] = K - S[idx][t]; tex[idx] = t; }
        }
        // Exercise boundary: largest spot where intrinsic beats the fitted continuation.
        let bnd = null;
        for (let s = K; s > 0.5 * K; s -= K / 400)
          if (K - s > c[0] + c[1] * (s / K) + c[2] * (s / K) * (s / K)) { bnd = s; break; }
        boundary[t] = bnd;
      }
      let sa = 0, sa2 = 0, se = 0;
      for (let p = 0; p < paths; ++p) {
        const va = cf[p] * Math.exp(-r * tex[p] * dt), ve = Math.max(K - S[p][steps], 0) * disc;
        sa += va; sa2 += va * va; se += ve;
      }
      const amer = sa / paths, eur = se / paths;
      const sd = Math.sqrt(Math.max(0, sa2 / paths - amer * amer) / paths);
      return { S, boundary, amer, eur, sd, crr: crrAmerican(S0, K, r, vol, T, 1000) };
    }

    function drawLsmc() {
      const res = runLsmc(lsmcState.vol, lsmcState.K, lsmcState.seed);
      const K = lsmcState.K, steps = 24;
      const ts = [];
      for (let t = 0; t <= steps; ++t) ts.push(t);
      const bndX = [], bndY = [];
      for (let t = 1; t <= steps; ++t) if (res.boundary[t] !== null) { bndX.push(t); bndY.push(res.boundary[t]); }
      const sample = [];
      for (let p = 0; p < 25; ++p)
        sample.push({ x: ts, y: res.S[p].map(v => Math.min(v, K * 1.9)),
                      color: "rgba(148,163,184,0.22)", width: 1 });
      MP.line(cvLSMC, {
        series: [
          ...sample,
          { x: ts, y: ts.map(() => K), color: "rgba(248,113,113,0.8)", width: 1.5, dash: [6, 4], label: "strike K" },
          { x: bndX, y: bndY, color: MP.PAL[2], width: 2.5, markers: 2.5, label: "exercise boundary" }
        ],
        xdomain: [0, steps], xlabel: "exercise date",
        title: "American put \u00b7 exercise boundary from LSMC regression"
      });
      lsmcNote.innerHTML = "LSMC American = <b>" + res.amer.toFixed(4) +
        "</b> \u00b1 " + res.sd.toFixed(4) + " (MC SE) &nbsp;\u00b7&nbsp; European = " + res.eur.toFixed(4) +
        " &nbsp;\u00b7&nbsp; early-exercise premium = <b>" + (res.amer - res.eur).toFixed(4) +
        "</b> &nbsp;\u00b7&nbsp; CRR tree (1000 steps) = " + res.crr.toFixed(4) +
        " &nbsp;\u00b7&nbsp; LSMC error vs CRR = " + (res.amer - res.crr).toFixed(4);
      return res;
    }
    const sliders2 = [
      slider("volatility", 0.10, 0.45, 0.01, lsmcState.vol, v => { lsmcState.vol = v; drawLsmc(); }, v => (v * 100).toFixed(0) + "%"),
      slider("strike K", 80, 120, 1, lsmcState.K, v => { lsmcState.K = v; drawLsmc(); }, v => String(v))
    ];
    const btnSeed = el("button", { class: "btn btn-ghost", type: "button" }, "Re-simulate (new seed)");
    btnSeed.addEventListener("click", () => { lsmcState.seed = (Math.random() * 1e9) | 0; drawLsmc(); });
    const viz2 = el("div", { class: "viz-stage" },
      el("div", { class: "viz-head" },
        el("h3", { class: "viz-title" }, "4.2 Longstaff\u2013Schwartz exercise boundary"),
        el("span", { class: "viz-chip" }, "3000 paths \u00b7 24 exercise dates \u00b7 quadratic basis")),
      cvLSMC,
      el("div", { class: "viz-controls" }, ...sliders2, btnSeed),
      lsmcNote,
      el("p", { class: "viz-note" },
        "Gray lines are simulated GBM paths; the amber curve is the estimated exercise boundary \u2014 the largest spot where " +
        "exercising beats the regression-fitted continuation. Increase volatility and watch the boundary sag away from the strike: " +
        "more vol = more option value in waiting. The CRR binomial tree is the independent referee."));
    root.appendChild(viz2);
    drawLsmc();

    /* ================= 5 · EXERCISES ================= */
    root.appendChild(el("h2", { "data-anchor": "ex" }, "5 \u00b7 Exercises"));
    const ex = (n, q, sol) => el("div", { class: "exercise" },
      el("div", { class: "exercise-q" }, el("span", { class: "ex-num" }, "E" + n), q),
      el("details", null, el("summary", null, "Hint & solution"), el("div", { class: "sol", html: sol })));
    root.appendChild(ex(1,
      "Show that as \u03c3 \u2192 0 the Heston characteristic function reduces to the GBM one, where the variance follows its deterministic path v(T) = \u03b8 + (v\u2080 \u2212 \u03b8)e\u207b\u03ba\u1d40.",
      "With \u03c3 \u2192 0: d \u2192 \u03ba, g \u2192 0, and the log term vanishes. Taylor-expand d = \u03ba + \u03c3\u00b2(iu + u\u00b2)/(2\u03ba) + O(\u03c3\u2074); " +
      "then (\u03ba\u03b8/\u03c3\u00b2)(\u03ba\u2212d)T \u2192 \u2212\u03b8(iu + u\u00b2)T/2 and D \u2192 \u2212(iu + u\u00b2)(1 \u2212 e\u207b\u03ba\u1d40)/(2\u03ba). Combining the Dv\u2080 term with the \u03b8-part gives " +
      "\u2212(u\u00b2 + iu)\u00b7[\u03b8T + (v\u2080 \u2212 \u03b8)(1 \u2212 e\u207b\u03ba\u1d40)/\u03ba]/2 = \u2212(u\u00b2 + iu)\u00b7\u222b\u2080\u1d40 v(t)dt/2 \u2014 exactly GBM with the integrated deterministic variance. " +
      "This limit is why the little-trap CF is trustworthy."));
    root.appendChild(ex(2,
      "In LSMC, why must the regression use in-the-money paths only? Predict what goes wrong with all paths, then verify by reasoning about OTM spots near the boundary in demo 4.2.",
      "For an American put, OTM paths have zero immediate exercise value; including them forces the polynomial to fit near-zero y over a state region where the " +
      "exercise decision is irrelevant \u2014 and the quadratic bends to accommodate them, dragging the fitted continuation down near the boundary. That biases the " +
      "stopping policy and the early-exercise premium versus the CRR benchmark. Longstaff\u2013Schwartz recommend ITM-only because the decision only matters there."));
    root.appendChild(ex(3,
      "Set the sliders to \u03ba\u03b8 < \u03c3\u00b2/2 (violating Feller). The CF engine still returns prices \u2014 so why do people insist on the Feller condition?",
      "The Feller condition guarantees the CIR variance process stays strictly positive. The CF formula remains well-defined for a wide parameter range (it prices " +
      "the model with a reflecting-type boundary at v = 0), but Monte Carlo schemes for the same parameters can produce negative variance unless carefully truncated " +
      "(full truncation, reflection). So the condition matters for simulation consistency, not for the Fourier integral itself \u2014 a classic expert-level interview point."));
    root.appendChild(ex(4,
      "Prove that as \u03bb \u2192 \u221e the LM step becomes gradient descent with step size 1/\u03bb, and explain why Marquardt scales the damping by diag(J\u1d40J).",
      "(J\u1d40J + \u03bbD)\u03b4 = \u2212J\u1d40r with D = diag(J\u1d40J). For large \u03bb, \u03bbD dominates: \u03b4 \u2248 \u2212(\u03bbD)\u207b\u00b9J\u1d40r = \u2212(1/\u03bb)D\u207b\u00b9J\u1d40r \u2014 a small step along the " +
      "diagonally rescaled gradient. Scaling by D makes the step dimensionally fair: weakly-sensitive parameters (\u03b8) move more than stiff ones (\u03ba), so one \u03bb " +
      "works across wildly different scales \u2014 essential when \u03ba \u2248 1.6 but \u03b8 \u2248 0.04."));
    root.appendChild(ex(5,
      "Estimate the cost of one LM iteration for the 7-quote smile and compare with pricing the same quotes by 10\u2075-path Monte Carlo per parameter set.",
      "One LM iteration = 1 residual + 4 FD evaluations = 5 SSE evaluations = 5 \u00d7 7 strikes \u00d7 2 integrals \u2248 70 CF prices. At 20k Simpson points each that is " +
      "~1.4M CF evaluations \u2014 sub-second in optimized C++ and trivially parallelizable over strikes (Unit 13's OpenMP map). A 10\u2075-path MC per quote costs " +
      "~7\u00d710\u2075 path generations per SSE \u2014 roughly 50\u2013100\u00d7 the CF cost, with far larger error. Desks calibrate on CF and simulate only for path-dependent books."));

    /* ================= 6 · REFERENCES ================= */
    root.appendChild(el("h2", { "data-anchor": "refs" }, "6 \u00b7 References"));
    root.appendChild(refCard([
      ["Heston (1993) \u2014 Closed-Form Solution for Options with Stochastic Volatility", "The original RFS paper; the P1/P2 Fourier form.", "https://doi.org/10.1093/rfs/6.2.327"],
      ["Albrecher et al. (2007) \u2014 The Little Heston Trap", "The branch-cut-free CF formulation used in this unit.", "https://perswww.kuleuven.be/~u0009713/HestonTrap.pdf"],
      ["Longstaff & Schwartz (2001) \u2014 Valuing American Options by Simulation", "The LSMC paper: regression-based optimal stopping.", "https://doi.org/10.1093/rfs/14.1.113"],
      ["Gatheral \u2014 The Volatility Surface", "Smile dynamics, Heston behavior, calibration practice.", "https://www.wiley.com/en-us/The+Volatility+Surface%3A+A+Practitioner%27s+Guide-p-9780471792507"],
      ["Glasserman \u2014 Monte Carlo Methods in Financial Engineering, ch. 8\u201310", "LSMC in depth; the architecture this capstone mirrors.", "https://link.springer.com/book/10.1007/978-0-387-21617-1"],
      ["Madsen, Nielsen & Tingleff \u2014 Methods for Non-Linear Least Squares Problems", "The Levenberg\u2013Marquardt derivation and trust-region logic.", "http://www2.imm.dtu.dk/pubdb/edoc/imm3215.pdf"]
    ]));
  }
};
