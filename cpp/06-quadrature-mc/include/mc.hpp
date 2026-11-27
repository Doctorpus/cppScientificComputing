#pragma once
// mc.hpp — PRNG + normal sampling + European call pricing (Unit 06)
#include <random>
#include <cmath>
#include <vector>

namespace mc {

// Box-Muller transform: 2 uniforms -> 2 normals.
struct NormalGen {
    std::mt19937_64 rng;
    std::uniform_real_distribution<double> u{0.0, 1.0};
    bool have = false;
    double cache = 0.0;
    explicit NormalGen(unsigned seed) : rng(seed) {}

    double next() {
        if (have) { have = false; return cache; }
        double u1 = u(rng), u2 = u(rng);
        double r = std::sqrt(-2.0 * std::log(u1));
        double th = 2.0 * 3.141592653589793 * u2;
        cache = r * std::sin(th);
        have = true;
        return r * std::cos(th);
    }
};

struct PriceResult { double price, stderr, ci_lo, ci_hi; };

// Price European call by exact GBM terminal sampling.
inline PriceResult euro_call(double S0, double K, double r, double sigma,
                             double T, unsigned long long N, unsigned seed = 1) {
    NormalGen gen(seed);
    double drift = (r - 0.5 * sigma * sigma) * T;
    double vol = sigma * std::sqrt(T);
    double disc = std::exp(-r * T);
    double sum = 0.0, sum2 = 0.0;
    for (unsigned long long i = 0; i < N; ++i) {
        double ST = S0 * std::exp(drift + vol * gen.next());
        double payoff = std::max(ST - K, 0.0) * disc;
        sum += payoff;
        sum2 += payoff * payoff;
    }
    double mean = sum / static_cast<double>(N);
    double var = (sum2 / N - mean * mean) / N;           // variance of the mean
    double se = std::sqrt(std::max(var, 0.0));
    return { mean, se, mean - 1.96 * se, mean + 1.96 * se };
}

} // namespace mc
