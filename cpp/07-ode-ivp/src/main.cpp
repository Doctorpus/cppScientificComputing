// main.cpp — demo driver for Unit 07
#include "ode.hpp"
#include <iostream>
#include <iomanip>
#include <cmath>

using namespace ode;

// Pendulum: theta'' = -g/L sin(theta) -> first-order system y = (theta, v)
static State pendulum(double, const State& y) {
    return { y[1], -1.0 * std::sin(y[0]) };            // g/L = 1
}

static double pendulum_energy(const State& y) {
    return 0.5 * y[1] * y[1] + (1.0 - std::cos(y[0]));
}

int main() {
    std::cout << std::setprecision(4);

    const double T = 20.0, h = 0.05;
    State y0 = { 1.0, 0.0 };
    const double E0 = pendulum_energy(y0);

    // Euler
    State ye = y0;
    for (double t = 0; t < T; t += h) ye = euler_step(pendulum, t, ye, h);
    std::cout << "pendulum g/L=1, theta0=1.0 rad, T=20s\n"
              << "  euler   h=0.05 : energy drift " << std::showpos
              << 100 * (pendulum_energy(ye) - E0) / E0 << "%\n" << std::noshowpos;

    // RK4
    State yr = y0;
    for (double t = 0; t < T; t += h) yr = rk4_step(pendulum, t, yr, h);
    std::cout << "  rk4     h=0.05 : energy drift " << std::showpos
              << 100 * (pendulum_energy(yr) - E0) / E0 << "%\n" << std::noshowpos;

    // implicit Euler
    State yi = y0;
    for (double t = 0; t < T; t += h) yi = implicit_euler_step(pendulum, t, yi, h);
    std::cout << "  implicit h=0.05: energy drift " << std::showpos
              << 100 * (pendulum_energy(yi) - E0) / E0 << "%\n\n" << std::noshowpos;

    // --- stiffness: y' = -1000(y - cos t) - sin t ; exact y = cos t ---
    auto stiff = [](double, const State& s) {
        return State{ -1000.0 * (s[0] - std::cos(s[1])) - std::sin(s[1]) };
    };
    auto exact = [](double t) { return std::cos(t); };

    auto maxerr = [&](State (*stepper)(RHS, double, const State&, double), double hh) {
        State y{ 1.0 };                                  // y(0) = cos 0 = 1
        double err = 0.0;
        double t = 0.0;
        while (t < 3.0) {
            double st = std::min(hh, 3.0 - t);
            y = stepper(stiff, t, y, st);
            t += st;
            err = std::max(err, std::fabs(y[0] - exact(t)));
        }
        return err;
    };
    std::cout << "stiff test y' = -1000(y - cos t) - sin t, T=3\n"
              << "  euler    h=0.01 : " << maxerr(euler_step, 0.01) << '\n'
              << "  implicit h=0.01 : " << maxerr(implicit_euler_step, 0.01) << '\n'
              << "  implicit h=0.001: " << maxerr(implicit_euler_step, 0.001) << '\n';

    // --- Vasicek mean reversion (non-stiff sanity): dr = a(b - r) dt ---
    const double a = 0.15, b = 0.05;
    auto vasicek = [&](double, const State& s) { return State{ a * (b - s[0]) }; };
    State rv{ 0.08 };
    for (double t = 0; t < 10.0; t += h) rv = rk4_step(vasicek, t, rv, h);
    std::cout << "\nvasicek r(10y) via rk4 : " << rv[0]
              << "   (exact b + (r0-b)e^{-aT} = " << b + (0.08 - b) * std::exp(-a * 10.0) << ")\n";
    return 0;
}
