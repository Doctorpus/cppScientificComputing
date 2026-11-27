// test_pricing.cpp — assert-based unit tests for Unit 06
#include "quadrature.hpp"
#include "mc.hpp"
#include <cassert>
#include <iostream>
#include <cmath>

static double bs_ref(double S0, double K, double r, double sigma, double T);

int main() {
    // 1) quadrature on a known integral: ∫₀¹ x⁴ dx = 0.2
    {
        auto f = [](double x) { return x * x * x * x; };
        assert(std::fabs(quad::trapezoid(f, 0, 1, 10000) - 0.2) < 1e-6);
        assert(std::fabs(quad::simpson(f, 0, 1, 100) - 0.2) < 1e-10);
        assert(std::fabs(quad::adaptive_simpson(f, 0, 1) - 0.2) < 1e-12);
    }

    // 2) Simpson beats trapezoid at equal point budget
    {
        auto f = [](double x) { return std::exp(-x * x); };
        double t = std::fabs(quad::trapezoid(f, -3, 3, 200) - std::sqrt(M_PI));
        double s = std::fabs(quad::simpson(f, -3, 3, 200) - std::sqrt(M_PI));
        assert(s < t);
    }

    // 3) MC estimator is statistically right: |estimate - truth| within 4 SE
    {
        const double S0 = 100, K = 105, r = 0.05, sigma = 0.2, T = 1.0;
        double bs = bs_ref(S0, K, r, sigma, T);
        mc::PriceResult pr = mc::euro_call(S0, K, r, sigma, T, 2'000'000, 777);
        assert(std::fabs(pr.price - bs) < 4 * pr.stderr);
        assert(pr.ci_lo < pr.price && pr.price < pr.ci_hi);
    }

    // 4) MC standard error shrinks like 1/sqrt(N)
    {
        mc::PriceResult a = mc::euro_call(100, 100, 0.03, 0.25, 0.5, 100000, 5);
        mc::PriceResult b = mc::euro_call(100, 100, 0.03, 0.25, 0.5, 16000000, 5);
        double ratio = a.stderr / b.stderr;
        assert(ratio > 8 && ratio < 20);   // sqrt(160) ~ 12.6, MC noise tolerance
    }

    std::cout << "unit06 tests: ALL PASSED\n";
    return 0;
}

// local BS reference (kept out of headers to avoid circular includes)
static double bs_ref(double S0, double K, double r, double sigma, double T) {
    auto ncdf = [](double x) { return 0.5 * std::erfc(-x / std::sqrt(2.0)); };
    double d1 = (std::log(S0 / K) + (r + 0.5 * sigma * sigma) * T) / (sigma * std::sqrt(T));
    double d2 = d1 - sigma * std::sqrt(T);
    return S0 * ncdf(d1) - K * std::exp(-r * T) * ncdf(d2);
}
