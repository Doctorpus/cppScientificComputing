#pragma once
// calibrate.hpp — Levenberg-Marquardt calibration of Heston to a smile (Unit 15)
//
// Objective:  SSE(x) = sum_i ( iv_model(K_i; x) - iv_market(K_i) )^2
// over the free parameter vector x = {kappa, theta, sigma, rho}
// (v0 is pinned to the squared ATM implied variance — standard practice,
//  because v0 and theta are nearly degenerate on a single maturity).
//
// LM iteration:  (J^T J + lambda * diag(J^T J)) delta = -J^T r
// with a numerically-differentiated Jacobian. lambda is the trust-region
// dial: shrink on success (towards Gauss-Newton), grow on failure (towards
// safe gradient descent). Reference: Madsen, Nielsen & Tingleff, "Methods
// for Non-Linear Least Squares Problems" (KU 2004).

#include "heston.hpp"
#include <vector>
#include <cmath>
#include <algorithm>

#ifdef SCU_HAVE_OPENMP
#include <omp.h>
#endif

namespace cap {

struct MarketQuote { double K; double iv; };

// Model implied vols for one maturity: CF price -> Newton IV inversion.
inline std::vector<double> model_ivs(double S0, double r, double q, double T,
                                     const HestonParams& p,
                                     const std::vector<MarketQuote>& mkt,
                                     int n_quad = 6000) {
    std::vector<double> ivs(mkt.size());
#ifdef SCU_HAVE_OPENMP
    #pragma omp parallel for schedule(static)
#endif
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
    for (size_t i = 0; i < ivs.size(); ++i) {
        const double d = ivs[i] - target[i];
        sse += d * d;
    }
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
        {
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
