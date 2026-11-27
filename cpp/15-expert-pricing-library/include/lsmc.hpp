#pragma once
// lsmc.hpp — Longstaff-Schwartz Least-Squares Monte Carlo (Unit 15)
//
// Prices American/Bermudan options by backward induction: at every exercise
// date, the continuation value of in-the-money paths is estimated by
// ordinary least squares on a small polynomial basis, and exercised when the
// realized intrinsic value beats the estimate. Regression is the ML link —
// the same machinery as Units 10/11, applied to optimal stopping.
//
// Reference: Longstaff & Schwartz (2001), "Valuing American Options by
// Simulation: A Simple Least-Squares Approach", RFS 14(1).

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
        // Collect in-the-money path indices — regression on ITM only.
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

// CRR binomial American put — the validation benchmark (Unit 08).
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

// European put on the CRR lattice (no early exercise) — for comparisons.
inline double european_put_crr(double S0, double K, double r, double sigma,
                               double T, int n) {
    const double dt = T / n, u = std::exp(sigma * std::sqrt(dt)), d = 1.0 / u;
    const double p = (std::exp(r * dt) - d) / (u - d);
    const double disc = std::exp(-r * dt);
    std::vector<double> v(n + 1);
    for (int i = 0; i <= n; ++i)
        v[i] = std::max(K - S0 * std::pow(u, n - i) * std::pow(d, i), 0.0);
    for (int t = n - 1; t >= 0; --t)
        for (int i = 0; i <= t; ++i)
            v[i] = disc * (p * v[i] + (1.0 - p) * v[i + 1]);
    return v[0];
}

} // namespace cap
