#include <cassert>
#include <cmath>
#include <filter.hpp>
#include <vector>
#include <random>

static int fails = 0;
#define CHECK(cond) do { if (!(cond)) { std::cout << 1; ++fails; } } while (0)

int main() {
    // KF gain converges to the closed-form steady state
    std::mt19937_64 rng(7);
    std::normal_distribution<double> g(0.0, 1.0);
    const double Q = 0.05, R = 0.3;
    filt::Kalman kf;
    double x = 0;
    for (int t = 0; t < 500; ++t) {
        x += std::sqrt(Q) * g(rng);
        kf.step(x + std::sqrt(R) * g(rng), Q, R);
    }
    CHECK(std::fabs(kf.lastGain - filt::steadyGain(Q, R)) < 0.01);
    // particle filter tracks the linear-Gaussian state about as well as the KF
    std::vector<double> y;
    x = 0;
    std::mt19937_64 rng2(7);
    std::normal_distribution<double> g2(0.0, 1.0);
    for (int t = 0; t < 160; ++t) { x += std::sqrt(Q) * g2(rng2); y.push_back(x + std::sqrt(R) * g2(rng2)); }
    filt::ParticleFilter pf(600);
    double errPF = 0; x = 0;
    std::mt19937_64 rng3(7);
    std::normal_distribution<double> g3(0.0, 1.0);
    filt::Kalman kf2; double errKF = 0;
    for (int t = 0; t < 160; ++t) {
        x += std::sqrt(Q) * g3(rng3);
        errPF += std::fabs(pf.step(y[t], Q, R) - x);
        kf2.step(y[t], Q, R);
        errKF += std::fabs(kf2.x - x);
    }
    errPF /= 160; errKF /= 160;
    CHECK(errPF < 1.5 * errKF);
    CHECK(kf.loglik < 0);
    std::cout << fails;
    return fails == 0 ? 0 : 1;
}