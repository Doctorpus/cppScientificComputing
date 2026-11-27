#include <mcmc.hpp>
#include <iostream>
#include <vector>
#include <cmath>
#include <random>

int main() {
    std::vector<double> sx, sxy;
    mc::gibbsBivariate(0.8, 20000, 500, sx, sxy);
    double cv = 0; for (double v : sxy) cv += v;
    std::mt19937 rng(11);
    std::normal_distribution<double> g(0.0, 1.0);
    std::vector<double> y{0.0};
    for (int t = 1; t < 300; ++t) y.push_back(0.7 * y[t - 1] + g(rng));
    auto logPost = [&](double phi) {
        if (phi <= -0.995 || phi >= 0.995) return -1e18;
        double s = 0;
        for (size_t t = 1; t < y.size(); ++t) { const double e = y[t] - phi * y[t - 1]; s += e * e; }
        return -s / 2.0;
    };
    auto ch = mc::metropolis(logPost, 0.0, 5000, 500, 0.15, 5);
    std::cout << 1 << cv / sxy.size() << 1 << ch.mean() << 1 << double(ch.accepted) / 5000 << std::endl;
    return 0;
}