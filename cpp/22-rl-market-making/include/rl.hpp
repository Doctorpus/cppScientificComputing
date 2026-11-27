#pragma once
// rl.hpp - tabular Q-learning on the market-making grid
#include <array>
#include <cmath>
#include <random>
#include <algorithm>
#include <utility>

namespace rl {

constexpr int IMAX = 3;                       // inventory states -3..3
constexpr double SPREADS[3] = {1.0, 2.0, 3.0};

struct Env {
    std::mt19937 rng{42};
    std::uniform_real_distribution<double> u{0.0, 1.0};
    std::pair<double,int> step(int i, int a) {
        double reward = -0.05 * i * i;
        int ni = i;
        if (u(rng) < 0.6 / SPREADS[a]) {
            reward += 0.5 * SPREADS[a];
            ni = i + ((u(rng) < 0.5 + 0.08 * i) ? -1 : 1);
            ni = std::clamp(ni, -IMAX, IMAX);
        }
        return {reward, ni};
    }
};

class QAgent {
public:
    std::array<std::array<double,3>, 2*IMAX+1> Q {};
    double meanTD = 0;
    void train(int episodes, double alpha, double gamma, Env& env) {
        double eps = 1.0;
        for (int ep = 0; ep < episodes; ++ep) {
            int i = 0; double deltaSum = 0;
            for (int s = 0; s < 60; ++s) {
                const int si = i + IMAX;
                const int a = (env.u(env.rng) < eps)
                    ? int(3 * env.u(env.rng))
                    : int(std::max_element(Q[si].begin(), Q[si].end()) - Q[si].begin());
                auto [r, ni] = env.step(i, a);
                const int nsi = ni + IMAX;
                const double target = r + gamma * *std::max_element(Q[nsi].begin(), Q[nsi].end());
                deltaSum += std::fabs(target - Q[si][a]);
                Q[si][a] += alpha * (target - Q[si][a]);
                i = ni;
            }
            eps = std::max(0.05, eps * 0.999);
            meanTD = deltaSum / 60.0;
        }
    }
    int greedy(int i) const {
        return int(std::max_element(Q[i + IMAX].begin(), Q[i + IMAX].end()) - Q[i + IMAX].begin());
    }
};

} // namespace rl