#include <filter.hpp>
#include <iostream>
#include <vector>
#include <cmath>
#include <random>

int main() {
    std::mt19937_64 rng(7);
    std::normal_distribution<double> g(0.0, 1.0);
    const double Q = 0.05, R = 0.3;
    std::vector<double> y;
    double x = 0;
    for (int t = 0; t < 200; ++t) { x += std::sqrt(Q) * g(rng); y.push_back(x + std::sqrt(R) * g(rng)); }
    filt::Kalman kf;
    filt::ParticleFilter pf(1000);
    for (double obs : y) { kf.step(obs, Q, R); pf.step(obs, Q, R); }
    std::cout << 1 << kf.lastGain << 1 << filt::steadyGain(Q, R) << 1 << kf.loglik << 1 << pf.lastESS << std::endl;
    return 0;
}