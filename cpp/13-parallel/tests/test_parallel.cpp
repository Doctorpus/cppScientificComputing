// test_parallel.cpp — assert-based unit tests for Unit 13
#include "parallel.hpp"
#include <cassert>
#include <iostream>
#include <cmath>

using namespace par;

static double ncdf(double x) { return 0.5 * std::erfc(-x / std::sqrt(2.0)); }

int main() {
    // 1) parallel MC lands within 4 standard errors of Black-Scholes
    {
        double d1 = (std::log(100.0 / 105.0) + (0.05 + 0.02) * 1.0) / 0.2;
        double d2 = d1 - 0.2;
        double truth = 100 * ncdf(d1) - 105 * std::exp(-0.05) * ncdf(d2);
        PriceResult pr = euro_call_mc(100, 105, 0.05, 0.2, 1.0, 2'000'000);
        assert(std::fabs(pr.price - truth) < 4 * pr.stderr);
    }

    // 2) parallel GEMM == serial GEMM
    {
        const int n = 100;
        std::mt19937 rng(9);
        std::normal_distribution<double> g(0, 1);
        Mat A(n), B(n), C1(n), C2(n);
        for (int i = 0; i < n; ++i)
            for (int j = 0; j < n; ++j) {
                A(i, j) = g(rng); B(i, j) = g(rng);
                C1(i, j) = C2(i, j) = g(rng);
            }
        gemm_blocked(A, B, C1, 16);
        gemm_parallel(A, B, C2, 16);
        for (std::size_t k = 0; k < C1.a.size(); ++k) assert(C1.a[k] == C2.a[k]);
    }

    // 3) dot product correctness
    {
        std::vector<double> x(1000, 1.0), y(1000, 2.0);
        assert(std::fabs(dot(x, y) - 2000.0) < 1e-9);
    }

    // 4) MC standard error consistent with theory (sqrt(N) scaling)
    {
        PriceResult a = euro_call_mc(100, 100, 0.03, 0.25, 0.5, 100000);
        PriceResult b = euro_call_mc(100, 100, 0.03, 0.25, 0.5, 16000000);
        double ratio = a.stderr / b.stderr;
        assert(ratio > 8 && ratio < 20);
    }

    std::cout << "unit13 tests: ALL PASSED (threads=" << omp_get_max_threads() << ")\n";
    return 0;
}
