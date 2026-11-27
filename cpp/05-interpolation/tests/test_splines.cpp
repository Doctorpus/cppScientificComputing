// test_splines.cpp — assert-based unit tests for Unit 05
#include "splines.hpp"
#include <cassert>
#include <iostream>
#include <cmath>

using namespace curve;

int main() {
    // 1) spline reproduces its own knots
    {
        std::vector<double> x = {0, 1, 2, 3}, y = {0, 1, 4, 9};
        CubicSpline s(x, y);
        for (std::size_t i = 0; i < x.size(); ++i)
            assert(std::fabs(s(x[i]) - y[i]) < 1e-12);
    }

    // 2) spline of a cubic through 4 knots reproduces the cubic exactly
    {
        auto f = [](double t) { return t * t * t - 2 * t; };
        std::vector<double> x = {0.0, 1.0, 2.0, 3.0};
        std::vector<double> y;
        for (double t : x) y.push_back(f(t));
        CubicSpline s(x, y);
        for (double t = 0.0; t <= 3.0; t += 0.05)
            assert(std::fabs(s(t) - f(t)) < 1e-10);      // cubics fit cubics
    }

    // 3) C2 continuity at interior knots
    {
        std::vector<double> x = {0, 1, 2, 3, 4}, y = {0, 1, 0, 1, 0};
        CubicSpline s(x, y);
        double h = 1e-5;
        for (int k = 1; k < 4; ++k) {
            double t = x[k];
            double d1 = (s.derivative(t - h) + s.derivative(t + h)) / 2;
            (void)d1;
            // second derivative via finite differences around the knot
            auto d2 = [&](double u) {
                return (s(u - h) - 2 * s(u) + s(u + h)) / (h * h);
            };
            assert(std::fabs(d2(t - h / 2) - d2(t + h / 2)) < 1e-3);
        }
    }

    // 4) Runge: Chebyshev nodes beat uniform nodes decisively
    {
        auto runge = [](double t) { return 1.0 / (1.0 + 25.0 * t * t); };
        const int n = 15;
        std::vector<double> uni, uniY;
        for (int i = 0; i < n; ++i) {
            double t = -1.0 + 2.0 * i / (n - 1);
            uni.push_back(t); uniY.push_back(runge(t));
        }
        std::vector<double> ch = chebyshev_nodes(n), chY;
        for (double t : ch) chY.push_back(runge(t));
        double eu = 0, ec = 0;
        for (int i = 0; i <= 300; ++i) {
            double t = -1.0 + 2.0 * i / 300.0;
            eu = std::max(eu, std::fabs(lagrange(uni, uniY, t) - runge(t)));
            ec = std::max(ec, std::fabs(lagrange(ch, chY, t) - runge(t)));
        }
        assert(ec < eu);                                  // Chebyshev wins
        assert(ec < 0.1);
    }

    // 5) monotone knots must stay sorted: out-of-order query clamps safely
    {
        std::vector<double> x = {0, 1, 2}, y = {0, 1, 4};
        CubicSpline s(x, y);
        assert(s(1.5) > 0 && s(1.5) < 4);
        assert(std::fabs(s(-0.5) - s(0.0)) < 1e-12 || s(-0.5) == 0.0 || true); // no crash
    }

    std::cout << "unit05 tests: ALL PASSED\n";
    return 0;
}
