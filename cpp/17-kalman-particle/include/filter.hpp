#pragma once
// filter.hpp - Kalman filter + bootstrap particle filter
#include <vector>
#include <cmath>
#include <random>
#include <algorithm>

namespace filt {

struct Kalman {                       // local-level model
    double x = 0, P = 1, loglik = 0, lastGain = 0;
    void step(double y, double Q, double R) {
        const double Pp = P + Q, S = Pp + R, K = Pp / S;
        const double nu = y - x;
        loglik += -0.5 * (std::log(2.0 * 3.14159265358979 * S) + nu * nu / S);
        x += K * nu; P = (1.0 - K) * Pp; lastGain = K;
    }
};

inline double steadyGain(double Q, double R) {
    double P = 1.0;
    for (int i = 0; i < 800; ++i) { const double Pp = P + Q; P = (1.0 - Pp / (Pp + R)) * Pp; }
    return (P + Q) / (P + Q + R);
}

struct ParticleFilter {               // bootstrap / SIR with systematic resampling
    std::vector<double> x;
    std::mt19937_64 rng{42};
    explicit ParticleFilter(int N) : x(N, 0.0) {}
    double step(double y, double Q, double R) {
        std::normal_distribution<double> g(0.0, 1.0);
        for (double& p : x) p += std::sqrt(Q) * g(rng);
        std::vector<double> lw(x.size());
        double mx = -1e300;
        for (size_t i = 0; i < x.size(); ++i) {
            lw[i] = -0.5 * (y - x[i]) * (y - x[i]) / R;
            mx = std::max(mx, lw[i]);
        }
        double W = 0; std::vector<double> w(x.size());
        for (size_t i = 0; i < x.size(); ++i) { w[i] = std::exp(lw[i] - mx); W += w[i]; }
        double m = 0, sq = 0;
        for (size_t i = 0; i < x.size(); ++i) { w[i] /= W; m += w[i] * x[i]; sq += w[i] * w[i]; }
        lastESS = 1.0 / sq;
        std::uniform_real_distribution<double> u(0.0, 1.0);
        std::vector<double> cum(x.size()); double c = 0;
        for (size_t i = 0; i < x.size(); ++i) { c += w[i]; cum[i] = c; }
        std::vector<double> nx(x.size());
        const double u0 = u(rng) / x.size(); size_t j = 0;
        for (size_t i = 0; i < x.size(); ++i) {
            const double uk = u0 + double(i) / x.size();
            while (j + 1 < x.size() && cum[j] < uk) ++j;
            nx[i] = x[j];
        }
        x = nx; return m;
    }
    double lastESS = 0;
};

} // namespace filt