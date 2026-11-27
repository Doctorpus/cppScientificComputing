#pragma once
// blackscholes.hpp — pricing, vega, and implied volatility (Unit 02)
#include "roots.hpp"
#include <cmath>

namespace bs {

inline double ncdf(double x) { return 0.5 * std::erfc(-x / std::sqrt(2.0)); }
inline double npdf(double x) { return std::exp(-0.5 * x * x) / std::sqrt(2.0 * M_PI); }

struct Params { double S, K, r, T; };

inline double call_price(const Params& p, double sigma) {
    double d1 = (std::log(p.S / p.K) + (p.r + 0.5 * sigma * sigma) * p.T) / (sigma * std::sqrt(p.T));
    double d2 = d1 - sigma * std::sqrt(p.T);
    return p.S * ncdf(d1) - p.K * std::exp(-p.r * p.T) * ncdf(d2);
}

inline double vega(const Params& p, double sigma) {
    double d1 = (std::log(p.S / p.K) + (p.r + 0.5 * sigma * sigma) * p.T) / (sigma * std::sqrt(p.T));
    return p.S * npdf(d1) * std::sqrt(p.T);     // dPrice/dVol, always > 0
}

// Implied vol: invert call_price via safeguarded Newton (bisection fallback).
inline double implied_vol(const Params& p, double mkt_price, double tol = 1e-12) {
    auto f  = [&](double s) { return call_price(p, s) - mkt_price; };
    auto df = [&](double s) { return vega(p, s); };
    return roots::newton(f, df, /*x0*/ 0.2, /*lo*/ 1e-6, /*hi*/ 10.0, tol);
}

} // namespace bs
