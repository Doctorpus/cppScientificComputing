// test_stoch.cpp — assert-based unit tests for Unit 08
#include "stoch.hpp"
#include <cassert>
#include <iostream>
#include <cmath>

using namespace stoch;

static double ncdf(double x) { return 0.5 * std::erfc(-x / std::sqrt(2.0)); }
static double bs_call(double S0, double K, double r, double sigma, double T) {
    double d1 = (std::log(S0 / K) + (r + 0.5 * sigma * sigma) * T) / (sigma * std::sqrt(T));
    double d2 = d1 - sigma * std::sqrt(T);
    return S0 * ncdf(d1) - K * std::exp(-r * T) * ncdf(d2);
}

int main() {
    // 1) Box-Muller normals: sample mean ~ 0, variance ~ 1
    {
        NormalGen g(1);
        const int n = 100000;
        double s = 0, s2 = 0;
        for (int i = 0; i < n; ++i) { double z = g.next(); s += z; s2 += z * z; }
        double m = s / n, v = s2 / n - m * m;
        assert(std::fabs(m) < 0.02);
        assert(std::fabs(v - 1.0) < 0.04);
    }

    // 2) GBM terminal mean matches S0*exp(mu*T) (law of large numbers)
    {
        NormalGen g(2);
        const double S0 = 100, mu = 0.05, sigma = 0.2, T = 1.0;
        double s = 0;
        const int n = 200000;
        for (int i = 0; i < n; ++i)
            s += S0 * std::exp((mu - 0.5 * sigma * sigma) * T + sigma * std::sqrt(T) * g.next());
        assert(std::fabs(s / n - S0 * std::exp(mu * T)) < 1.0);
    }

    // 3) CRR tree converges to Black-Scholes
    {
        double bs = bs_call(100, 105, 0.05, 0.2, 1.0);
        double p1 = crr_call(100, 105, 0.05, 0.2, 1.0, 1000);
        assert(std::fabs(p1 - bs) < 0.005);
    }

    // 4) antithetic variance ratio < 1
    {
        NormalGen g(3);
        PriceResult plain = euro_call_mc(100, 105, 0.05, 0.2, 1.0, 300000, g, false);
        NormalGen g2(33);
        PriceResult anti = euro_call_mc(100, 105, 0.05, 0.2, 1.0, 300000, g2, true);
        assert(anti.stderr < plain.stderr);
    }

    // 5) Euler-Maruyama on GBM is close to exact (weak sense)
    {
        NormalGen g(5);
        const double S0 = 100, r = 0.05, sigma = 0.2, T = 1.0;
        const int steps = 252;
        double dt = T / steps;
        auto a = [](double) { return 0.05; };            // mu*~ constant drift rate
        auto b = [sigma](double x) { return sigma * x; };
        double s = 0;
        const int M = 50000;
        for (int i = 0; i < M; ++i) {
            double x = S0;
            for (int k = 0; k < steps; ++k) x = em_step(x, dt, a, b, g);
            s += x;
        }
        assert(std::fabs(s / M - S0 * std::exp(r * T)) < 2.0);
    }

    std::cout << "unit08 tests: ALL PASSED\n";
    return 0;
}
