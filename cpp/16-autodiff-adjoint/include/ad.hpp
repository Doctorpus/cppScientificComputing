#pragma once
// ad.hpp - dual numbers (forward) + tape adjoints (reverse)
#include <vector>
#include <cmath>
#include <utility>

namespace ad {

template <class T> struct Dual {
    T v{}, d{};
    Dual() = default;
    Dual(T vv, T dd = T{0}) : v(vv), d(dd) {}
};
template <class T> Dual<T> operator+(Dual<T> a, Dual<T> b) { return {a.v + b.v, a.d + b.d}; }
template <class T> Dual<T> operator-(Dual<T> a, Dual<T> b) { return {a.v - b.v, a.d - b.d}; }
template <class T> Dual<T> operator*(Dual<T> a, Dual<T> b) { return {a.v * b.v, a.v * b.d + a.d * b.v}; }
template <class T> Dual<T> exp(Dual<T> a) { return {std::exp(a.v), std::exp(a.v) * a.d}; }
template <class T> Dual<T> log(Dual<T> a) { return {std::log(a.v), a.d / a.v}; }
template <class T> Dual<T> sigmoid(Dual<T> a) { double s = 1.0/(1.0+std::exp(-a.v)); return {s, s*(1.0-s)*a.d}; }

struct Tape {
    std::vector<double> val {0.0};
    std::vector<std::vector<std::pair<int,double>>> par {{}};
    int var(double v) { val.push_back(v); par.push_back({}); return (int)val.size() - 1; }
    int op(double v, std::vector<std::pair<int,double>> ps) {
        val.push_back(v); par.push_back(std::move(ps)); return (int)val.size() - 1;
    }
    int add(int a, int b) { return op(val[a]+val[b], {{a, 1.0}, {b, 1.0}}); }
    int mul(int a, int b) { return op(val[a]*val[b], {{a, val[b]}, {b, val[a]}}); }
    int scale(int a, double k) { return op(k*val[a], {{a, k}}); }
    int expn(int a) { double e = std::exp(val[a]); return op(e, {{a, e}}); }
    int sig(int a) { double s = 1.0/(1.0+std::exp(-val[a])); return op(s, {{a, s*(1.0-s)}}); }
    std::vector<double> backward(int out) {
        std::vector<double> a(val.size(), 0.0); a[out] = 1.0;
        for (int i = (int)val.size() - 1; i > 0; --i)
            for (auto& [p, w] : par[i]) a[p] += a[i] * w;
        return a;
    }
};

} // namespace ad