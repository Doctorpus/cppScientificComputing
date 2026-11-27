#pragma once
// stoch.hpp — GBM, Euler–Maruyama, CRR tree, variance reduction (Unit 08)
#include <random>
#include <vector>
#include <cmath>
#include <functional>
#include <algorithm>

namespace stoch {

struct NormalGen {                                     // MT19937_64 + Box-Muller
    std::mt19937_64 rng;
    std::uniform_real_distribution<double> u{0.0, 1.0};
    bool have = false;
    double cache = 0.0;
    explicit NormalGen(unsigned long long seed) : rng(seed) {}
    double next() {
        if (have) { have = false; return cache; }
        double u1 = std::max(u(rng), 1e-300);
        double u2 = u(rng);
        double r = std::sqrt(-2.0 * std::log(u1));
        cache = r * std::sin(6.283185307179586 * u2);
        have = true;
        return r * std::cos(6.283185307179586 * u2);
    }
};

// One exact GBM path with n steps.
inline std::vector<double> gbm_path(NormalGen& g, double S0, double mu,
                                    double sigma, double T, int n) {
    std::vector<double> path(n + 1);
    path[0] = S0;
    double dt = T / n;
    for (int i = 1; i <= n; ++i)
        path[i] = path[i - 1] * std::exp((mu - 0.5 * sigma * sigma) * dt
                                         + sigma * std::sqrt(dt) * g.next());
    return path;
}

// Euler–Maruyama step for dX = a(x) dt + b(x) dW.
inline double em_step(double x, double dt,
                      const std::function<double(double)>& a,
                      const std::function<double(double)>& b,
                      NormalGen& g) {
    return x + a(x) * dt + b(x) * std::sqrt(dt) * g.next();
}

struct PriceResult { double price, stderr; };

// European call MC with variance-reduction options.
inline PriceResult euro_call_mc(double S0, double K, double r, double sigma,
                                double T, unsigned long long N, NormalGen& g,
                                bool antithetic = false) {
    double disc = std::exp(-r * T);
    double drift = (r - 0.5 * sigma * sigma) * T, vol = sigma * std::sqrt(T);
    double sum = 0.0, sum2 = 0.0;
    unsigned long long samples = 0;
    for (unsigned long long i = 0; i < N; ++i) {
        double z = g.next();
        double p = std::max(S0 * std::exp(drift + vol * z) - K, 0.0) * disc;
        if (antithetic) {
            double z2 = -z;
            p = 0.5 * (p + std::max(S0 * std::exp(drift + vol * z2) - K, 0.0) * disc);
        }
        sum += p;
        sum2 += p * p;
        ++samples;
    }
    double mean = sum / static_cast<double>(samples);
    double se = std::sqrt(std::max(0.0, sum2 / samples - mean * mean) / samples);
    return { mean, se };
}

// CRR binomial tree European call.
inline double crr_call(double S0, double K, double r, double sigma,
                       double T, int n) {
    double dt = T / n;
    double u = std::exp(sigma * std::sqrt(dt)), d = 1.0 / u;
    double disc = std::exp(-r * dt);
    double p = (std::exp(r * dt) - d) / (u - d);
    std::vector<double> values(n + 1);
    for (int i = 0; i <= n; ++i) {
        double ST = S0 * std::pow(u, n - i) * std::pow(d, i);
        values[i] = std::max(ST - K, 0.0);
    }
    for (int step = n - 1; step >= 0; --step)
        for (int i = 0; i <= step; ++i)
            values[i] = disc * (p * values[i] + (1 - p) * values[i + 1]);
    return values[0];
}

} // namespace stoch
