#pragma once
// quadrature.hpp — trapezoid, Simpson, adaptive Simpson (Unit 06)
#include <cmath>
#include <functional>

namespace quad {

using Fn = std::function<double(double)>;

inline double trapezoid(Fn f, double a, double b, int n) {
    double h = (b - a) / n, s = 0.5 * (f(a) + f(b));
    for (int i = 1; i < n; ++i) s += f(a + i * h);
    return s * h;
}

inline double simpson(Fn f, double a, double b, int n) {   // n even
    double h = (b - a) / n, s = f(a) + f(b);
    for (int i = 1; i < n; ++i) s += f(a + i * h) * (i % 2 ? 4.0 : 2.0);
    return s * h / 3.0;
}

// Adaptive Simpson: recurse until panel error estimate < eps.
namespace detail {
inline double asimp(Fn f, double a, double b, double fa, double fb,
                    double fm, double whole, double eps, int depth) {
    double m = 0.5 * (a + b);
    double fl = f(0.5 * (a + m)), fr = f(0.5 * (m + b));
    double left  = (fa + 4 * fl + fm) * (m - a) / 6.0;
    double right = (fm + 4 * fr + fb) * (b - m) / 6.0;
    double delta = left + right - whole;
    if (depth <= 0 || std::fabs(delta) <= 15 * eps)
        return left + right + delta / 15.0;
    return asimp(f, a, m, fa, fm, fl, left, eps / 2, depth - 1)
         + asimp(f, m, b, fm, fb, fr, right, eps / 2, depth - 1);
}
}

inline double adaptive_simpson(Fn f, double a, double b, double eps = 1e-10, int depth = 24) {
    double m = 0.5 * (a + b);
    double fa = f(a), fb = f(b), fm = f(m);
    double whole = (fa + 4 * fm + fb) * (b - a) / 6.0;
    return detail::asimp(f, a, b, fa, fb, fm, whole, eps, depth);
}

} // namespace quad
