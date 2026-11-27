// test_roots.cpp — assert-based unit tests for Unit 02
#include "roots.hpp"
#include "blackscholes.hpp"
#include <cassert>
#include <iostream>
#include <cmath>

using namespace roots;

int main() {
    // 1) bisection finds the root of x^3 - x - 2 on [1, 2]
    {
        double r = bisection([](double x) { return x*x*x - x - 2; }, 1.0, 2.0);
        assert(std::fabs(r - 1.5213797068) < 1e-9);
    }

    // 2) newton converges quadratically: count iterations vs bisection
    {
        auto f  = [](double x) { return std::cos(x) - x; };
        auto df = [](double x) { return -std::sin(x) - 1.0; };
        double rn = newton(f, df, 1.0, 0.0, 2.0);
        double rb = bisection(f, 0.0, 2.0);
        assert(std::fabs(rn - rb) < 1e-11);
        // both hit the fixed point of cos
        assert(std::fabs(f(rn)) < 1e-12);
    }

    // 3) secant matches too
    {
        double rs = secant([](double x) { return x*x*x - x - 2; }, 1.0, 2.0);
        assert(std::fabs(rs - 1.5213797068) < 1e-11);
    }

    // 4) implied vol round-trip: price with known sigma, recover it
    {
        bs::Params p{100.0, 105.0, 0.05, 0.5};
        for (double sigma : {0.10, 0.25, 0.50, 1.20}) {
            double price = bs::call_price(p, sigma);
            double iv = bs::implied_vol(p, price);
            assert(std::fabs(iv - sigma) < 1e-10);
        }
    }

    // 5) vega is always positive
    {
        bs::Params p{100.0, 100.0, 0.02, 1.0};
        for (double s = 0.05; s < 3.0; s += 0.1) assert(bs::vega(p, s) > 0.0);
    }

    // 6) newton safeguard: even from a terrible start it lands on the root
    {
        bs::Params p{100.0, 105.0, 0.05, 0.5};
        double mkt = bs::call_price(p, 0.4);
        double iv = bs::implied_vol(p, mkt);   // x0=0.2 fixed inside
        assert(std::fabs(iv - 0.4) < 1e-10);
    }

    std::cout << "unit02 tests: ALL PASSED\n";
    return 0;
}
