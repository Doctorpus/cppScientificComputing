#pragma once
// xva.hpp - exposure simulation + CVA default leg
#include <cmath>
#include <random>
#include <vector>
#include <algorithm>
#include <numeric>

namespace xva {

struct Exposure {
    std::vector<double> ee;       // E[max(V,0)] per grid time
    std::vector<double> pfe;      // 95th percentile per grid time
    double dt;
};

inline Exposure simulate(int paths, int steps, double T,
                         double r0, double a, double b, double sig, double k) {
    std::mt19937_64 rng{42};
    std::normal_distribution<double> g(0.0, 1.0);
    const double dt = T / steps;
    std::vector<std::vector<double>> V(steps + 1, std::vector<double>(paths, 0.0));
    for (int p = 0; p < paths; ++p) {
        double r = r0;
        for (int s = 1; s <= steps; ++s) {
            r += a * (b - r) * dt + sig * std::sqrt(dt) * g(rng);
            double ann = 0;
            for (int i = s + 1; i <= steps; ++i) ann += dt * std::exp(-r * (i - s) * dt);
            V[s][p] = (k - r) * ann * 100.0;
        }
    }
    Exposure out; out.dt = dt;
    for (int s = 0; s <= steps; ++s) {
        double sum = 0;
        std::vector<double> vs = V[s];
        for (double v : vs) sum += std::max(v, 0.0);
        out.ee.push_back(sum / paths);
        std::nth_element(vs.begin(), vs.begin() + (int)(0.95 * paths), vs.end());
        out.pfe.push_back(vs[(int)(0.95 * paths)]);
    }
    return out;
}

inline double cva(const Exposure& ex, double R, double hazard, double b) {
    double total = 0, surv = 1.0;
    for (size_t s = 0; s < ex.ee.size(); ++s) {
        total += (1.0 - R) * ex.ee[s] * hazard * ex.dt * surv * std::exp(-b * s * ex.dt);
        surv *= std::exp(-hazard * ex.dt);
    }
    return total;
}

} // namespace xva