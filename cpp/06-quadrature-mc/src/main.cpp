// main.cpp — demo driver for Unit 06
#include "quadrature.hpp"
#include "mc.hpp"
#include <iostream>
#include <iomanip>
#include <cmath>

using namespace quad;
using namespace mc;

// Black-Scholes closed form (from Unit 02) as the ground truth.
static double ncdf(double x) { return 0.5 * std::erfc(-x / std::sqrt(2.0)); }

static double bs_call(double S0, double K, double r, double sigma, double T) {
    double d1 = (std::log(S0 / K) + (r + 0.5 * sigma * sigma) * T) / (sigma * std::sqrt(T));
    double d2 = d1 - sigma * std::sqrt(T);
    return S0 * ncdf(d1) - K * std::exp(-r * T) * ncdf(d2);
}

// Price by integrating payoff against the lognormal terminal density:
// V = e^{-rT} ∫ max(S0 e^{m + s x} - K, 0) φ(x) dx over x = ln-return.
static double quadrature_call(double S0, double K, double r, double sigma, double T) {
    double m = (r - 0.5 * sigma * sigma) * T;
    double s = sigma * std::sqrt(T);
    auto phi = [](double x) { return std::exp(-0.5 * x * x) / std::sqrt(2 * M_PI); };
    auto payoff = [&](double x) {
        double ST = S0 * std::exp(m + s * x);
        return std::max(ST - K, 0.0) * phi(x);
    };
    return std::exp(-r * T) * adaptive_simpson(payoff, -10.0, 10.0, 1e-12);
}

int main() {
    std::cout << std::setprecision(6);
    const double S0 = 100, K = 105, r = 0.05, sigma = 0.20, T = 1.0;

    std::cout << "European call  S0=" << S0 << " K=" << K << " r=" << r
              << " sigma=" << sigma << " T=" << T << "y\n";
    std::cout << "black-scholes closed form : " << bs_call(S0, K, r, sigma, T) << '\n';
    std::cout << "quadrature (adaptive)     : " << quadrature_call(S0, K, r, sigma, T) << "\n\n";

    for (unsigned long long N : {1000ULL, 100000ULL, 10000000ULL}) {
        PriceResult pr = euro_call(S0, K, r, sigma, T, N);
        std::cout << "MC  N = " << std::setw(12) << N << " : "
                  << pr.price << " ± " << pr.stderr
                  << "   (95% CI [" << pr.ci_lo << ", " << pr.ci_hi << "])\n";
    }
    return 0;
}
