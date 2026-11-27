// test_ode.cpp — assert-based unit tests for Unit 07
#include "ode.hpp"
#include <cassert>
#include <iostream>
#include <cmath>

using namespace ode;

int main() {
    // 1) RK4 order check on y' = -y, y(0)=1: error ~ h^4
    {
        auto f = [](double, const State& s) { return State{ -s[0] }; };
        double e1 = 0, e2 = 0;
        {
            State y{ 1.0 };
            const double h = 0.1;
            for (double t = 0; t < 1.0; t += h) y = rk4_step(f, t, y, h);
            e1 = std::fabs(y[0] - std::exp(-1.0));
        }
        {
            State y{ 1.0 };
            const double h = 0.05;
            for (double t = 0; t < 1.0; t += h) y = rk4_step(f, t, y, h);
            e2 = std::fabs(y[0] - std::exp(-1.0));
        }
        double ratio = e1 / e2;
        assert(ratio > 8 && ratio < 30);                 // ~2^4 = 16
    }

    // 2) Euler is only O(h): halving h halves the error
    {
        auto f = [](double, const State& s) { return State{ -s[0] }; };
        double e1 = 0, e2 = 0;
        {
            State y{ 1.0 };
            for (double t = 0; t < 1.0; t += 0.05) y = euler_step(f, t, y, 0.05);
            e1 = std::fabs(y[0] - std::exp(-1.0));
        }
        {
            State y{ 1.0 };
            for (double t = 0; t < 1.0; t += 0.025) y = euler_step(f, t, y, 0.025);
            e2 = std::fabs(y[0] - std::exp(-1.0));
        }
        assert(e1 / e2 > 1.5 && e1 / e2 < 3.5);          // ~2
    }

    // 3) implicit Euler is stable where explicit explodes
    {
        auto f = [](double, const State& s) { return State{ -1000.0 * s[0] }; };
        State yi{ 1.0 };
        for (double t = 0; t < 1.0; t += 0.05)           // h >> 2/lambda!
            yi = implicit_euler_step(f, t, yi, 0.05);
        assert(std::fabs(yi[0] - std::exp(-1000.0)) < 1e-6);
        assert(std::fabs(yi[0]) < 1e-6);
    }

    // 4) pendulum energy drift: rk4 << euler over T=20
    {
        State y0{ 1.0, 0.0 };
        auto energy = [](const State& s) {
            return 0.5 * s[1] * s[1] + (1.0 - std::cos(s[0]));
        };
        State ye = y0, yr = y0;
        const double h = 0.05, T = 20.0;
        for (double t = 0; t < T; t += h) {
            ye = euler_step(pendulum, t, ye, h);
            yr = rk4_step(pendulum, t, yr, h);
        }
        double E0 = energy(y0);
        assert(std::fabs(energy(ye) - E0) > 0.05);       // euler drifts a lot
        assert(std::fabs(energy(yr) - E0) < 0.01);       // rk4 nearly conserves
    }

    // 5) Vasicek converges to level b
    {
        const double a = 0.15, b = 0.05;
        auto f = [&](double, const State& s) { return State{ a * (b - s[0]) }; };
        State y{ 0.10 };
        for (double t = 0; t < 100.0; t += 0.1) y = rk4_step(f, t, y, 0.1);
        assert(std::fabs(y[0] - b) < 1e-3);
    }

    std::cout << "unit07 tests: ALL PASSED\n";
    return 0;
}

static State pendulum(double, const State& y) {
    return { y[1], -1.0 * std::sin(y[0]) };
}
