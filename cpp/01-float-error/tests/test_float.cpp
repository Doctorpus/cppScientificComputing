// test_float.cpp — assert-based unit tests for Unit 01
#include "kahan.hpp"
#include <cassert>
#include <iostream>

int main() {
    // 1) machine epsilon values match the IEEE 754 constants
    assert(std::fabs(fp::machine_epsilon<float>() - 1.1920929e-7) < 1e-10);
    assert(std::fabs(fp::machine_epsilon<double>() - 2.2204460e-16) < 1e-22);

    // 2) P&L experiment: kahan beats naive massively for 0.1 in float
    {
        std::vector<float> flows(1'000'000, 0.1f);
        const double truth = 100000.0;
        double e_naive = fp::rel_err<double>(fp::naive_sum(flows), truth);
        double e_kahan = fp::rel_err<double>(fp::kahan_sum(flows), truth);
        assert(e_naive > 1e-4);   // naive is visibly wrong
        assert(e_kahan < 1e-6);   // kahan is fine
    }

    // 3) random doubles: all methods within bounds
    {
        std::mt19937 rng(42);
        std::uniform_real_distribution<double> dist(-1.0, 1.0);
        std::vector<double> v(500'000);
        for (double& x : v) x = dist(rng);

        double truth = fp::pairwise_sum(v);       // pairwise is our reference
        double en = fp::rel_err(fp::naive_sum(v), truth);
        double ek = fp::rel_err(fp::kahan_sum(v), truth);
        assert(en < 1e-10);                       // sanity bound
        assert(ek <= en * 10.0);                  // kahan never catastrophically worse
    }

    // 4) pairwise is exact for representable integers
    {
        std::vector<double> v(1'000'000, 1.0);
        assert(fp::pairwise_sum(v) == 1'000'000.0);
        assert(fp::kahan_sum(v) == 1'000'000.0);
    }

    std::cout << "unit01 tests: ALL PASSED\n";
    return 0;
}
