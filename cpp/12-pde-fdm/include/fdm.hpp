#pragma once
// fdm.hpp — heat equation solvers + Crank-Nicolson BS pricer (Unit 12)
#include <vector>
#include <cmath>
#include <algorithm>
#include <stdexcept>

namespace pde {

constexpr double PI = 3.141592653589793;

// Thomas algorithm: tridiagonal solve (diagonally dominant systems).
inline std::vector<double> thomas(const std::vector<double>& a,
                                  const std::vector<double>& b,
                                  const std::vector<double>& c,
                                  std::vector<double> d) {
    int n = static_cast<int>(b.size());
    std::vector<double> c2(n, 0.0), d2(n, 0.0);
    c2[0] = c[0] / b[0];
    d2[0] = d[0] / b[0];
    for (int i = 1; i < n; ++i) {
        double m = b[i] - a[i] * c2[i - 1];
        c2[i] = c[i] / m;
        d2[i] = (d[i] - a[i] * d2[i - 1]) / m;
    }
    std::vector<double> x(n, 0.0);
    x[n - 1] = d2[n - 1];
    for (int i = n - 2; i >= 0; --i) x[i] = d2[i] - c2[i] * x[i + 1];
    return x;
}

// Explicit heat step; returns false when CFL is violated (r > 0.5).
inline bool heat_explicit(std::vector<double>& u, double alpha,
                          double dx, double dt, int steps) {
    double r = alpha * dt / (dx * dx);
    if (r > 0.5) return false;
    for (int s = 0; s < steps; ++s) {
        std::vector<double> un = u;
        for (std::size_t i = 1; i + 1 < u.size(); ++i)
            u[i] = un[i] + r * (un[i + 1] - 2 * un[i] + un[i - 1]);
    }
    return true;
}

// Implicit (backward Euler) heat step via Thomas solve.
inline void heat_implicit(std::vector<double>& u, double alpha,
                          double dx, double dt, int steps) {
    int n = static_cast<int>(u.size()) - 2;
    double r = alpha * dt / (dx * dx);
    std::vector<double> a(n, -r), b(n, 1 + 2 * r), c(n, -r);
    for (int s = 0; s < steps; ++s) {
        std::vector<double> rhs(u.begin() + 1, u.end() - 1);
        rhs[0] += r * u[0];
        rhs[n - 1] += r * u.back();
        auto x = thomas(a, b, c, rhs);
        for (int i = 0; i < n; ++i) u[i + 1] = x[i];
    }
}

struct BSResult { double price, delta, gamma; };

// Crank-Nicolson Black-Scholes European call on a log-space grid.
// Rannacher startup: first 2 steps fully implicit to damp payoff corner.
inline BSResult bs_call_cn(double S0, double K, double r, double sigma,
                           double T, int n_S = 400, int n_t = 400) {
    double Smax = 4.0 * K;
    double dx = std::log(Smax) / n_S;
    double dt = T / n_t;
    double nu = r - 0.5 * sigma * sigma;             // drift in log space

    auto payoff = [&]() {
        std::vector<double> V(n_S + 1);
        for (int i = 0; i <= n_S; ++i) V[i] = std::max(std::exp(i * dx) - K, 0.0);
        return V;
    };
    std::vector<double> V = payoff();
    auto apply_boundary = [&]() {
        V[0] = 0.0;
        V[n_S] = Smax - K * std::exp(-r * 0.0);
    };

    auto step = [&](double theta) {                  // theta=0.5 CN, theta=1 implicit
        double d = 0.5 * sigma * sigma * theta * dt / (dx * dx);
        double e = 0.5 * nu * theta * dt / dx;
        double decay = r * theta * dt;
        int n = n_S - 1;
        std::vector<double> a(n, -(d + e)), b(n, 1 + 2 * d + decay), c(n, -(d - e));
        std::vector<double> rhs(n);
        for (int i = 0; i < n; ++i) {
            double d2 = 0.5 * sigma * sigma * (1 - theta) * dt / (dx * dx);
            double e2 = 0.5 * nu * (1 - theta) * dt / dx;
            double lap = V[i] - 2 * V[i + 1] + V[i + 2];
            double grad = V[i + 2] - V[i];
            rhs[i] = V[i + 1] + d2 * lap + e2 * grad - r * (1 - theta) * dt * V[i + 1];
        }
        rhs[0] += (d + e) * V[0];
        rhs[n - 1] += (d - e) * (Smax - K * std::exp(-r * 0.0));
        auto x = thomas(a, b, c, rhs);
        for (int i = 0; i < n; ++i) V[i + 1] = x[i];
        apply_boundary();
    };

    for (int s = 0; s < 2; ++s) step(1.0);           // Rannacher startup
    for (int s = 2; s < n_t; ++s) step(0.5);

    int i0 = std::max(1, std::min(static_cast<int>(std::log(S0) / dx), n_S - 1));
    double w = (std::log(S0) - (i0 - 1) * dx) / dx;
    double price = V[i0 - 1] + w * (V[i0] - V[i0 - 1]);
    double delta = (V[i0] - V[i0 - 1]) / (std::exp(i0 * dx) - std::exp((i0 - 1) * dx));
    double gamma = (V[i0 + 1] - 2 * V[i0] + V[i0 - 1]) /
                   std::pow(std::exp(i0 * dx), 2) / (std::exp(dx) - std::exp(-dx) + 1e-300);
    return { price, delta, gamma };
}

} // namespace pde
