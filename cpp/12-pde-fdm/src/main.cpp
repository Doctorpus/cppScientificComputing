// main.cpp — demo driver for Unit 12
#include "fdm.hpp"
#include <iostream>
#include <iomanip>
#include <cmath>

using namespace pde;

static double ncdf(double x) { return 0.5 * std::erfc(-x / std::sqrt(2.0)); }

static double bs_call(double S0, double K, double r, double sigma, double T) {
    double d1 = (std::log(S0 / K) + (r + 0.5 * sigma * sigma) * T) / (sigma * std::sqrt(T));
    double d2 = d1 - sigma * std::sqrt(T);
    return S0 * ncdf(d1) - K * std::exp(-r * T) * ncdf(d2);
}

int main() {
    std::cout << std::setprecision(6);

    // --- heat equation ---
    const int N = 100;
    const double dx = 1.0 / N;
    {
        std::vector<double> u(N + 1, 0.0);
        for (int i = N / 2 - 15; i <= N / 2 + 15; ++i) u[i] = 1.0;
        double dt = 0.45 * dx * dx;                  // r = 0.45, stable
        heat_explicit(u, 1.0, dx, dt, 2000);
        std::cout << "heat equation alpha=1, N=" << N << '\n'
                  << "  explicit CFL r=0.45   : u_center = " << u[N / 2] << '\n';

        std::vector<double> u2(N + 1, 0.0);
        for (int i = N / 2 - 15; i <= N / 2 + 15; ++i) u2[i] = 1.0;
        bool ok = heat_explicit(u2, 1.0, dx, 0.6 * dx * dx, 1);
        std::cout << "  explicit CFL r=0.60   : "
                  << (ok ? "accepted?!" : "REJECTED (r > 0.5) — CFL guard works") << '\n';

        std::vector<double> u3(N + 1, 0.0);
        for (int i = N / 2 - 15; i <= N / 2 + 15; ++i) u3[i] = 1.0;
        heat_implicit(u3, 1.0, dx, 0.01, 10);
        std::cout << "  implicit  dt=0.01     : u_center = " << u3[N / 2]
                  << "   (stable at any dt)\n\n";
    }

    // --- Black-Scholes Crank-Nicolson engine ---
    {
        const double S0 = 100, K = 105, r = 0.05, sigma = 0.20, T = 1.0;
        BSResult res = bs_call_cn(S0, K, r, sigma, T);
        double truth = bs_call(S0, K, r, sigma, T);
        std::cout << "black-scholes engine S0=" << S0 << " K=" << K << " r=" << r
                  << " sigma=" << sigma << " T=" << T << "y  (grid 400x400)\n"
                  << "  Crank-Nicolson price : " << res.price
                  << "   (closed form " << truth << ", err "
                  << std::fabs(res.price - truth) << ")\n"
                  << "  delta = " << res.delta << "   gamma = " << res.gamma << '\n';
    }
    return 0;
}
