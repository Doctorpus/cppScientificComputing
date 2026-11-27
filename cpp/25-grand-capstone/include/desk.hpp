#pragma once
// desk.hpp - SVI no-arb check, AD DV01, filtered ES, delta-hedge backtest
#include <cmath>
#include <random>
#include <vector>
#include <algorithm>
#include <numeric>
#include <ad.hpp>     // Unit 16

namespace desk {

struct SviParams { double a, b, rho, m, s; };

inline double svi_w(double k, const SviParams& p) {
    return p.a + p.b * (p.rho * (k - p.m) + std::sqrt((k - p.m) * (k - p.m) + p.s * p.s));
}
inline bool no_butterfly_arbitrage(const SviParams& p, const std::vector<double>& grid) {
    for (double k : grid) {
        const double w = svi_w(k, p);
        const double wp = p.b * (p.rho + (k - p.m) / std::sqrt((k - p.m) * (k - p.m) + p.s * p.s));
        const double h = 1.0 - k * wp / (2.0 * w);
        if (w <= 0.0 || h * h - (wp * wp / 4.0) * (1.0 / w + 0.25) < 0.0) return false;
    }
    return p.b >= 0.0 && std::fabs(p.rho) < 1.0 && p.a + p.b * p.s * std::sqrt(1.0 - p.rho * p.rho) >= 0.0;
}

// bond DV01 via forward-mode duals
inline double bond_dv01_ad(double y0, const std::vector<std::pair<double,double>>& cash) {
    ad::Dual<double> sum(0.0, 0.0);
    for (auto& [c, t] : cash) {
        ad::Dual<double> disc = ad::exp(ad::Dual<double>(-t, 0.0) * ad::Dual<double>(y0, 1.0));
        sum = sum + ad::Dual<double>(c, 0.0) * disc;
    }
    return sum.d;
}

// EWMA-filtered expected shortfall
inline double filtered_es(std::vector<double> rets, double lambda, double alpha) {
    double var = 0.0, mu = 0.0;
    for (double& r : rets) {
        var = lambda * var + (1.0 - lambda) * (r - mu) * (r - mu);
        mu = lambda * mu + (1.0 - lambda) * r;
        r /= std::sqrt(std::max(var, 1e-12));
    }
    std::sort(rets.begin(), rets.end());
    const size_t idx = std::max<size_t>(1, size_t(alpha * rets.size())) - 1;
    double es = 0; int cnt = 0;
    for (size_t i = 0; i <= idx; ++i) { es += rets[i]; ++cnt; }
    return es / cnt;
}

// delta-hedge backtest: short ATM call, daily rehedge
inline void hedge_backtest(int paths, int steps, double S0, double sig, double T, double K,
                           double& hedgedVar, double& unhedgedVar) {
    std::mt19937_64 rng{42};
    std::normal_distribution<double> g(0.0, 1.0);
    const double dt = T / steps;
    auto nc = [](double x) { return 0.5 * std::erfc(-x / std::sqrt(2.0)); };
    std::vector<double> hPnl(paths), uPnl(paths);
    for (int p = 0; p < paths; ++p) {
        double S = S0, hedge = 0;
        for (int s = 0; s < steps; ++s) {
            const double tau = T - s * dt;
            const double d1 = (std::log(S / K) + 0.5 * sig * sig * tau) / (sig * std::sqrt(tau));
            const double dS = S * sig * std::sqrt(dt) * g(rng);
            hedge += nc(d1) * dS;
            S += dS;
        }
        hPnl[p] = hedge - std::max(S - K, 0.0);
        uPnl[p] = -std::max(S - K, 0.0);
    }
    auto var = [](std::vector<double>& v) {
        const double m = std::accumulate(v.begin(), v.end(), 0.0) / v.size();
        double s = 0;
        for (double x : v) s += (x - m) * (x - m);
        return s / v.size();
    };
    hedgedVar = var(hPnl); unhedgedVar = var(uPnl);
}

} // namespace desk