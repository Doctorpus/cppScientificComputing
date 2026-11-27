#pragma once
// ode.hpp — Euler, RK4, implicit Euler for first-order systems (Unit 07)
#include <vector>
#include <functional>
#include <cmath>
#include <algorithm>

namespace ode {

using State = std::vector<double>;
using RHS = std::function<State(double, const State&)>;

inline State euler_step(RHS f, double t, const State& y, double h) {
    State dy = f(t, y);
    State out(y.size());
    for (std::size_t i = 0; i < y.size(); ++i) out[i] = y[i] + h * dy[i];
    return out;
}

inline State rk4_step(RHS f, double t, const State& y, double h) {
    State k1 = f(t, y);
    State y2(y.size());
    for (std::size_t i = 0; i < y.size(); ++i) y2[i] = y[i] + 0.5 * h * k1[i];
    State k2 = f(t + 0.5 * h, y2);
    for (std::size_t i = 0; i < y.size(); ++i) y2[i] = y[i] + 0.5 * h * k2[i];
    State k3 = f(t + 0.5 * h, y2);
    for (std::size_t i = 0; i < y.size(); ++i) y2[i] = y[i] + h * k3[i];
    State k4 = f(t + h, y2);
    State out(y.size());
    for (std::size_t i = 0; i < y.size(); ++i)
        out[i] = y[i] + h / 6.0 * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]);
    return out;
}

// Solve dense n x n linear system A x = b by Gaussian elimination w/ pivoting.
inline std::vector<double> gauss_solve(std::vector<std::vector<double>> A, std::vector<double> b) {
    std::size_t n = b.size();
    for (std::size_t k = 0; k < n; ++k) {
        std::size_t p = k;
        for (std::size_t i = k + 1; i < n; ++i)
            if (std::fabs(A[i][k]) > std::fabs(A[p][k])) p = i;
        std::swap(A[k], A[p]);
        std::swap(b[k], b[p]);
        for (std::size_t i = k + 1; i < n; ++i) {
            double m = A[i][k] / A[k][k];
            for (std::size_t j = k; j < n; ++j) A[i][j] -= m * A[k][j];
            b[i] -= m * b[k];
        }
    }
    std::vector<double> x(n, 0.0);
    for (int i = static_cast<int>(n) - 1; i >= 0; --i) {
        double s = b[i];
        for (std::size_t j = static_cast<std::size_t>(i) + 1; j < n; ++j) s -= A[i][j] * x[j];
        x[i] = s / A[i][i];
    }
    return x;
}

// Implicit (backward) Euler: y1 = y + h*f(t+h, y1), via Newton.
inline State implicit_euler_step(RHS f, double t, const State& y, double h,
                                 int newton_iters = 8) {
    std::size_t n = y.size();
    State z = y;                                       // predictor
    for (int it = 0; it < newton_iters; ++it) {
        State fz = f(t + h, z);
        State g(n);
        for (std::size_t i = 0; i < n; ++i) g[i] = z[i] - y[i] - h * fz[i];
        double gnorm = 0.0;
        for (double v : g) gnorm = std::max(gnorm, std::fabs(v));
        if (gnorm < 1e-13) break;
        // Jacobian of G(z) = z - y - h*f(t+h,z) by finite differences
        std::vector<std::vector<double>> J(n, std::vector<double>(n, 0.0));
        for (std::size_t j = 0; j < n; ++j) {
            State zp = z, zm = z;
            double dj = 1e-7 * (1.0 + std::fabs(z[j]));
            zp[j] += dj;
            zm[j] -= dj;
            State fp = f(t + h, zp), fm = f(t + h, zm);
            for (std::size_t i = 0; i < n; ++i)
                J[i][j] = 1.0 - h * (fp[i] - fm[i]) / (2 * dj);
        }
        std::vector<double> b(n);
        for (std::size_t i = 0; i < n; ++i) b[i] = -g[i];
        std::vector<double> dz = gauss_solve(J, b);
        for (std::size_t i = 0; i < n; ++i) z[i] += dz[i];
    }
    return z;
}

// Integrate a system from t0 to t1 with fixed steps, collecting trajectory.
inline std::vector<std::pair<double, State>> integrate(
        RHS f, State y0, double t0, double t1, double h,
        State (*stepper)(RHS, double, const State&, double)) {
    std::vector<std::pair<double, State>> traj;
    traj.emplace_back(t0, y0);
    double t = t0;
    State y = y0;
    while (t < t1 - 1e-14) {
        h = std::min(h, t1 - t);
        y = stepper(f, t, y, h);
        t += h;
        traj.emplace_back(t, y);
    }
    return traj;
}

} // namespace ode
