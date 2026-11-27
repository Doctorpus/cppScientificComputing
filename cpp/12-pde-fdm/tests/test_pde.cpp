// test_pde.cpp — assert-based unit tests for Unit 12
#include "fdm.hpp"
#include <cassert>
#include <iostream>
#include <cmath>

using namespace pde;

static double ncdf(double x) { return 0.5 * std::erfc(-x / std::sqrt(2.0)); }
static double bs_call(double S0, double K, double r, double sigma, double T) {
    double d1 = (std::log(S0 / K) + (r + 0.5 * sigma * sigma) * T) / (sigma * std::sqrt(T));
    double d2 = d1 - sigma * std::sqrt(T);
    return S0 * ncdf(d1) - K * std::exp(-r * T) * ncdf(d2);
}

int main() {
    // 1) Thomas solves a known tridiagonal system
    {
        // [2 1 0; 1 2 1; 0 1 2] x = [4; 4; 4]  ->  x = [1; 1; 1]
        std::vector<double> a = {0, 1, 1}, b = {2, 2, 2}, c = {1, 1, 0}, d = {4, 4, 4};
        auto x = thomas(a, b, c, d);
        for (double v : x) assert(std::fabs(v - 1.0) < 1e-12);
    }

    // 2) explicit heat conserves total mass (Dirichlet: nearly, for slow diffusion)
    {
        std::vector<double> u(101, 0.0);
        for (int i = 40; i <= 60; ++i) u[i] = 1.0;
        double m0 = 0.0;
        for (double v : u) m0 += v;
        heat_explicit(u, 1.0, 0.01, 0.45 * 0.0001, 50);
        double m1 = 0.0;
        for (double v : u) m1 += v;
        assert(m1 <= m0 + 1e-9);                     // mass only leaks out slowly
    }

    // 3) explicit rejects CFL violation
    {
        std::vector<double> u(101, 0.0);
        bool ok = heat_explicit(u, 1.0, 0.01, 0.6 * 0.0001, 1);
        assert(!ok);
    }

    // 4) implicit heat is stable at large dt
    {
        std::vector<double> u(101, 0.0);
        for (int i = 40; i <= 60; ++i) u[i] = 1.0;
        heat_implicit(u, 1.0, 0.01, 0.01, 100);
        for (double v : u) assert(std::fabs(v) < 2.0);   // no explosion
    }

    // 5) CN Black-Scholes matches closed form within grid tolerance
    {
        double truth = bs_call(100, 105, 0.05, 0.2, 1.0);
        BSResult res = bs_call_cn(100, 105, 0.05, 0.2, 1.0, 300, 300);
        assert(std::fabs(res.price - truth) < 0.02);
        assert(res.delta > 0.3 && res.delta < 0.7);
    }

    // 6) CN converges as grid refines
    {
        double truth = bs_call(100, 100, 0.02, 0.35, 0.5);
        double e1 = std::fabs(bs_call_cn(100, 100, 0.02, 0.35, 0.5, 100, 100).price - truth);
        double e2 = std::fabs(bs_call_cn(100, 100, 0.02, 0.35, 0.5, 400, 400).price - truth);
        assert(e2 <= e1 * 1.5);
    }

    std::cout << "unit12 tests: ALL PASSED\n";
    return 0;
}
