// main.cpp — demo driver for Unit 08
#include "stoch.hpp"
#include <iostream>
#include <iomanip>
#include <cmath>

using namespace stoch;

static double ncdf(double x) { return 0.5 * std::erfc(-x / std::sqrt(2.0)); }

static double bs_call(double S0, double K, double r, double sigma, double T) {
    double d1 = (std::log(S0 / K) + (r + 0.5 * sigma * sigma) * T) / (sigma * std::sqrt(T));
    double d2 = d1 - sigma * std::sqrt(T);
    return S0 * ncdf(d1) - K * std::exp(-r * T) * ncdf(d2);
}

int main() {
    std::cout << std::setprecision(5);
    const double S0 = 100, K = 105, r = 0.05, sigma = 0.20, T = 1.0;
    const unsigned long long N = 200000;

    std::cout << "European call S0=" << S0 << " K=" << K << " r=" << r
              << " sigma=" << sigma << " T=" << T << "y, N=" << N << " paths\n";
    std::cout << "  black-scholes : " << bs_call(S0, K, r, sigma, T) << '\n';
    std::cout << "  binomial n=1000 : " << crr_call(S0, K, r, sigma, T, 1000) << '\n';

    NormalGen gen(42);
    PriceResult plain = euro_call_mc(S0, K, r, sigma, T, N, gen, false);
    PriceResult anti  = euro_call_mc(S0, K, r, sigma, T, N, gen, true);
    std::cout << "  MC plain        : " << plain.price << " ± " << plain.stderr << '\n';
    std::cout << "  MC antithetic   : " << anti.price << " ± " << anti.stderr
              << "   variance ratio " << (anti.stderr * anti.stderr) / (plain.stderr * plain.stderr) << '\n';

    // control variate: use e^{-rT} S_T, whose expectation is S0
    {
        const unsigned long long M = N;
        NormalGen g2(4242);
        double disc = std::exp(-r * T);
        double drift = (r - 0.5 * sigma * sigma) * T, vol = sigma * std::sqrt(T);
        double sp = 0, sp2 = 0, sc = 0, sc2 = 0;      // payoff, control
        double cpc = 0;                                // covariance numerator
        for (unsigned long long i = 0; i < M; ++i) {
            double z = g2.next();
            double ST = S0 * std::exp(drift + vol * z);
            double p = std::max(ST - K, 0.0) * disc;
            double c = ST * disc - S0;
            sp += p; sp2 += p * p; sc += c; sc2 += c * c; cpc += p * c;
        }
        double mp = sp / M, mc = sc / M;
        double cov = cpc / M - mp * mc;
        double varc = sc2 / M - mc * mc;
        double cstar = (varc > 0) ? cov / varc : 0.0;
        // recompute adjusted payoffs with optimal c
        NormalGen g3(4242);                            // same seed = same paths
        double s = 0, s2 = 0;
        for (unsigned long long i = 0; i < M; ++i) {
            double z = g3.next();
            double ST = S0 * std::exp(drift + vol * z);
            double p = std::max(ST - K, 0.0) * disc;
            double c = ST * disc - S0;
            double adj = p - cstar * c;
            s += adj; s2 += adj * adj;
        }
        double m = s / M;
        double se = std::sqrt(std::max(0.0, s2 / M - m * m) / M);
        std::cout << "  MC control var. : " << m + cstar * S0 - cstar * 0 << " ± " << se << '\n';
        // note: E[c] = 0 by construction, so mean adjusted = price
    }

    // Asian option via Euler–Maruyama path simulation
    {
        const int steps = 252;
        NormalGen g4(777);
        const unsigned long long M = 100000;
        double dt = T / steps, disc = std::exp(-r * T);
        double sum = 0.0, sum2 = 0.0;
        for (unsigned long long i = 0; i < M; ++i) {
            double S = S0, logsum = 0.0;
            for (int k = 0; k < steps; ++k) {
                S *= std::exp((r - 0.5 * sigma * sigma) * dt + sigma * std::sqrt(dt) * g4.next());
                logsum += S;
            }
            double avg = logsum / steps;
            double p = std::max(avg - K, 0.0) * disc;
            sum += p; sum2 += p * p;
        }
        double m = sum / M;
        double se = std::sqrt(std::max(0.0, sum2 / M - m * m) / M);
        std::cout << "  asian call (avg price, dt=1/252): " << m << " ± " << se << '\n';
    }
    return 0;
}
