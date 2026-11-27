#include <cmath>
#include <mcmc.hpp>
#include <random>
#include <iostream>

static int fails = 0;
#define CHECK(cond) do { if (!(cond)) { std::cout << 1; ++fails; } } while (0)

int main() {
    std::vector<double> sx, sxy;
    mc::gibbsBivariate(0.8, 30000, 500, sx, sxy, 1);
    double mx = 0, vx = 0, cv = 0;
    for (size_t i = 0; i < sx.size(); ++i) { mx += sx[i]; vx += sx[i] * sx[i]; cv += sxy[i]; }
    const double n = sx.size();
    mx /= n; vx /= n; cv /= n;
    CHECK(std::fabs(cv - 0.8) < 0.05);
    CHECK(std::fabs(mx) < 0.05);
    // RW-MH on AR(1) phi = 0.7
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
    auto ch = mc::metropolis(logPost, 0.0, 8000, 1000, 0.15, 5);
    double acc = double(ch.accepted) / 8000;
    CHECK(acc > 0.05 && acc < 0.9);
    CHECK(std::fabs(ch.mean() - 0.7) < 0.08);
    // HMC on correlated 2D Gaussian
    const double Sinv[2][2] = {{1.5625, -0.9375}, {-0.9375, 1.5625}};   // inv of [[1,.6],[.6,1]]
    auto U = [&](const double* q) { return 0.5 * (Sinv[0][0] * q[0] * q[0] + 2 * Sinv[0][1] * q[0] * q[1] + Sinv[1][1] * q[1] * q[1]); };
    auto grad = [&](const double* q) {
        static double gr[2];
        gr[0] = Sinv[0][0] * q[0] + Sinv[0][1] * q[1];
        gr[1] = Sinv[1][0] * q[0] + Sinv[1][1] * q[1];
        return gr;
    };
    std::mt19937 rng2(3);
    double q[2] = {0, 0};
    double m0 = 0, m1 = 0, c01 = 0;
    int acc2 = 0;
    for (int i = 0; i < 5000; ++i) acc2 += mc::hmcStep(q, 2, U, grad, 12, 0.15, rng2);
    m0 = q[0]; m1 = q[1];
    CHECK(double(acc2) / 5000 > 0.5);
    CHECK(std::fabs(m0) < 0.2 && std::fabs(m1) < 0.2);
    std::cout << fails;
    return fails == 0 ? 0 : 1;
}