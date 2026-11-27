#pragma once
// roots.hpp — generic root finders (Unit 02)
#include <cmath>
#include <functional>

namespace roots {

using Fn = std::function<double(double)>;

// Bisection: guaranteed on [a,b] when f(a)*f(b) < 0. Linear convergence.
inline double bisection(Fn f, double a, double b, double tol = 1e-12, int maxit = 200) {
    double fa = f(a);
    for (int it = 0; it < maxit; ++it) {
        double m = 0.5 * (a + b), fm = f(m);
        if (fm == 0.0 || 0.5 * (b - a) < tol) return m;
        if ((fa > 0) == (fm > 0)) { a = m; fa = fm; }
        else b = m;
    }
    return 0.5 * (a + b);
}

// Newton with bracket safeguard: falls back to bisection when unsafe.
inline double newton(Fn f, Fn df, double x0, double lo, double hi,
                     double tol = 1e-12, int maxit = 100) {
    double x = x0;
    for (int it = 0; it < maxit; ++it) {
        double fx = f(x), dx = df(x);
        if (std::fabs(fx) < tol) return x;
        double x1 = (dx != 0.0) ? x - fx / dx : x;      // Newton step
        if (!(x1 > lo && x1 < hi) || x1 == x)           // escaped or stalled
            x1 = 0.5 * (lo + x);                        // bisect instead
        lo = ((f(lo) > 0) == (f(x1) > 0)) ? x1 : lo;
        hi = ((f(hi) > 0) == (f(x1) > 0)) ? x1 : hi;
        x = x1;
    }
    return x;
}

// Secant: derivative-free, convergence order phi ~= 1.618.
inline double secant(Fn f, double x0, double x1, double tol = 1e-12, int maxit = 100) {
    double f0 = f(x0), f1 = f(x1);
    for (int it = 0; it < maxit; ++it) {
        if (std::fabs(f1) < tol) return x1;
        if (f1 == f0) return x1;                        // stalled
        double x2 = x1 - f1 * (x1 - x0) / (f1 - f0);
        x0 = x1; f0 = f1; x1 = x2; f1 = f(x2);
    }
    return x1;
}

} // namespace roots
