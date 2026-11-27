#pragma once
// splines.hpp — Lagrange evaluation + natural cubic spline (Unit 05)
#include <vector>
#include <cmath>
#include <algorithm>
#include <stdexcept>

namespace curve {

// Natural cubic spline via tridiagonal solve for second derivatives.
class CubicSpline {
public:
    CubicSpline(const std::vector<double>& x, const std::vector<double>& y)
        : x_(x), y_(y), n_(static_cast<int>(x.size())) {
        if (x.size() != y.size() || n_ < 3) throw std::invalid_argument("need >= 3 knots");
        std::vector<double> M(n_, 0.0), lower(n_, 0.0), diag(n_, 0.0), upper(n_, 0.0), rhs(n_, 0.0);
        diag[0] = 1.0; diag[n_ - 1] = 1.0;                // natural BC: M0 = Mn-1 = 0
        for (int i = 1; i < n_ - 1; ++i) {
            double h1 = x_[i] - x_[i - 1], h2 = x_[i + 1] - x_[i];
            lower[i] = h1;
            diag[i]  = 2.0 * (h1 + h2);
            upper[i] = h2;
            rhs[i]   = 6.0 * ((y_[i + 1] - y_[i]) / h2 - (y_[i] - y_[i - 1]) / h1);
        }
        thomas(lower, diag, upper, rhs, M);
        M_ = M;
    }

    double operator()(double t) const {
        int i = clamp_segment(t);
        double h = x_[i + 1] - x_[i];
        double A = (x_[i + 1] - t) / h, B = (t - x_[i]) / h;
        return A * y_[i] + B * y_[i + 1]
             + ((A * A * A - A) * M_[i] + (B * B * B - B) * M_[i + 1]) * h * h / 6.0;
    }

    double derivative(double t) const {
        int i = clamp_segment(t);
        double h = x_[i + 1] - x_[i];
        double A = (x_[i + 1] - t) / h, B = (t - x_[i]) / h;
        return (y_[i + 1] - y_[i]) / h
             + (-(3 * A * A - 1) * M_[i] + (3 * B * B - 1) * M_[i + 1]) * h / 6.0;
    }

private:
    int clamp_segment(double t) const {
        int i = static_cast<int>(std::lower_bound(x_.begin(), x_.end(), t) - x_.begin()) - 1;
        return std::max(0, std::min(i, n_ - 2));
    }
    static void thomas(std::vector<double> a, std::vector<double> b,
                       std::vector<double> c, std::vector<double> d, std::vector<double>& out) {
        int n = static_cast<int>(b.size());
        for (int i = 1; i < n; ++i) {
            double m = a[i] / b[i - 1];
            b[i] -= m * c[i - 1];
            d[i] -= m * d[i - 1];
        }
        out[n - 1] = d[n - 1] / b[n - 1];
        for (int i = n - 2; i >= 0; --i) out[i] = (d[i] - c[i] * out[i + 1]) / b[i];
    }

    std::vector<double> x_, y_, M_;
    int n_;
};

// Lagrange evaluation at a single point (educational).
inline double lagrange(const std::vector<double>& x, const std::vector<double>& y, double t) {
    double p = 0.0;
    for (std::size_t i = 0; i < x.size(); ++i) {
        double term = y[i];
        for (std::size_t j = 0; j < x.size(); ++j)
            if (j != i) term *= (t - x[j]) / (x[i] - x[j]);
        p += term;
    }
    return p;
}

// Chebyshev-Gauss nodes on [-1, 1].
inline std::vector<double> chebyshev_nodes(int n) {
    std::vector<double> out(n);
    for (int k = 0; k < n; ++k) out[k] = std::cos((2 * k + 1) * 3.141592653589793 / (2 * n));
    return out;
}

} // namespace curve
