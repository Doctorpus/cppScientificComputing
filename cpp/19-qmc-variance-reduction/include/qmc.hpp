#pragma once
// qmc.hpp - Halton sequence + Sobol (Gray-code) + importance-sampled pricer
#include <vector>
#include <cmath>
#include <cstdint>
#include <algorithm>
#include <random>

namespace qmc {

inline double halton(uint64_t index, uint64_t base) {
    double f = 1.0, r = 0.0;
    while (index > 0) { f /= double(base); r += f * double(index % base); index /= base; }
    return r;
}

struct Sobol {                       // dim 0: Van der Corput base 2 via Gray code
    uint32_t x = 0; uint64_t n = 0;
    double next() {
        ++n;
        x ^= 0x80000000u >> __builtin_ctzll(n);
        return double(x) * (1.0 / 4294967296.0);
    }
};

// star-discrepancy proxy: G x G grid cell counts
inline double discrepancy(const std::vector<std::pair<double,double>>& pts, int G = 12) {
    std::vector<int> cnt(G * G, 0);
    for (auto& [px, py] : pts) {
        const int cx = std::min(G - 1, int(px * G)), cy = std::min(G - 1, int(py * G));
        ++cnt[cx * G + cy];
    }
    double dev = 0;
    for (int c : cnt) dev = std::max(dev, std::abs(double(c) / pts.size() - 1.0 / (G * G)));
    return dev;
}

// importance-sampled deep-OTM put: Z ~ N(shift,1), likelihood-ratio weights
template <class Payoff>
double isEstimate(Payoff f, double shift, int N, unsigned seed = 42) {
    std::mt19937 rng(seed);
    std::normal_distribution<double> g(0.0, 1.0);
    double sum = 0, sum2 = 0;
    for (int i = 0; i < N; ++i) {
        const double z = shift + g(rng);
        const double w = std::exp(-shift * z + 0.5 * shift * shift);
        const double p = f(z) * w;
        sum += p; sum2 += p * p;
    }
    return sum / N;
}

} // namespace qmc