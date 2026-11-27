#pragma once
// heston.hpp — Heston stochastic-volatility pricing engine (Unit 15)
//
//   dS = (r - q) S dt + sqrt(v) S dW1
//   dv = kappa (theta - v) dt + sigma sqrt(v) dW2,   E[dW1 dW2] = rho dt
//
// European options are priced by Fourier inversion of the characteristic
// function of ln S_T (Gil-Pelaez / Lewis), using the numerically stable
// "little trap" formulation of Albrecher, Mayer, Oosterlee & 't Hooft (2007).
// The sigma -> 0 limit reproduces the GBM characteristic function exactly,
// which is why this form survives long maturities where the original 1993
// formulation crosses a complex-log branch cut.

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

// ---------------------------------------------------------------- CF -----
// Risk-neutral characteristic function E[exp(iw ln S_T)] evaluated at the
// COMPLEX argument w = ure + i*uim (real u gives the plain CF; w = u - i
// gives the share-measure CF for P1). Little trap form.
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

// ------------------------------------------------------- Gil-Pelaez integral
// P_j in [0,1] via composite Simpson on [eps, umax]:
//   P_j = 1/2 + (1/pi) * Int_0^inf Re[ e^{-iu lnK} * phi_j(u) / (iu) ] du
//   phi_2 = phi(u);   phi_1 = phi(u - i) / phi(-i)   and phi(-i) = e^{(r-q)T}.
inline double gil_pelaez(double S0, double K, double r, double q, double T,
                         const HestonParams& p, int which,
                         int n_steps = 20000, double umax = 150.0) {
    const double lnK = std::log(K);
    const CX phi_mi = heston_cf_z(0.0, -1.0, S0, r, q, T, p);   // phi(-i) = E[S_T]/S0
    const double eps = 1e-10;
    const double h = (umax - eps) / n_steps;

    auto integrand = [&](double u) {
        CX phi = (which == 1) ? heston_cf_z(u, -1.0, S0, r, q, T, p) / phi_mi
                              : heston_cf(u, S0, r, q, T, p);
        // A Simpson node can land on the removable singularity where b + d = 0
        // (analytically smooth, numerically 0/0). The integrand is bounded
        // there, so an isolated non-finite node is replaced by 0.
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

// European put by Fourier inversion (mirrors the call).
inline double heston_put(double S0, double K, double r, double q, double T,
                         const HestonParams& p, int n_steps = 20000) {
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
    // P = K e^{-rT} (1 - P2) - S0 e^{-qT} (1 - P1),  Pj = 1/2 + integral
    return K * std::exp(-r * T) * (0.5 - half_integral(false))
         - S0 * std::exp(-q * T) * (0.5 - half_integral(true));
}

// ------------------------------------------- Black-Scholes + implied vol --
inline double ncdf(double x) { return 0.5 * std::erfc(-x / std::sqrt(2.0)); }

// Call price on the forward with total sd = sigma*sqrt(T).
inline double bs_call_fwd(double F, double K, double sd) {
    if (sd <= 1e-12) return std::max(F - K, 0.0);
    const double d1 = std::log(F / K) / sd + 0.5 * sd;
    const double d2 = d1 - sd;
    return F * ncdf(d1) - K * ncdf(d2);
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

} // namespace cap
