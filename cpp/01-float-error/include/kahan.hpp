#pragma once
// kahan.hpp — summation algorithms with error analysis
// Unit 01: Floating-Point Arithmetic & Error Analysis
#include <cmath>
#include <vector>
#include <random>
#include <iostream>
#include <iomanip>

namespace fp {

// Naive left-to-right summation (what the buggy risk system did).
template <typename T>
T naive_sum(const std::vector<T>& v) {
    T s = T(0);
    for (T x : v) s += x;            // rounding absorbed at every step
    return s;
}

// Kahan (1965) compensated summation.
template <typename T>
T kahan_sum(const std::vector<T>& v) {
    T s = T(0), c = T(0);            // c = running compensation
    for (T x : v) {
        T y = x - c;                 // recover what was lost last time
        T t = s + y;                 // this add may lose low bits again...
        c = (t - s) - y;             // ...capture exactly what vanished
        s = t;
    }
    return s;
}

// Pairwise (recursive) summation: error grows like O(log n).
template <typename T>
T pairwise_sum(const std::vector<T>& v, std::size_t lo, std::size_t hi) {
    if (hi - lo <= 64) {
        T s = T(0);
        for (std::size_t i = lo; i < hi; ++i) s += v[i];
        return s;
    }
    std::size_t mid = lo + (hi - lo) / 2;
    return pairwise_sum(v, lo, mid) + pairwise_sum(v, mid, hi);
}
template <typename T>
T pairwise_sum(const std::vector<T>& v) {
    return pairwise_sum(v, 0, v.size());
}

// Machine epsilon: smallest eps such that 1 + eps != 1.
template <typename T>
T machine_epsilon() {
    T eps = T(1);
    while (T(1) + T(0.5) * eps != T(1)) eps *= T(0.5);
    return eps;
}

// Relative error helper.
template <typename T>
T rel_err(T approx, T truth) {
    return std::fabs(approx - truth) / std::fabs(truth);
}

// The P&L experiment: n cash flows of 0.10 in single precision.
inline void pnl_experiment(std::size_t n = 10'000'000) {
    std::vector<float> flows(n, 0.1f);
    const double truth = static_cast<double>(n) * 0.1;

    float s_naive = naive_sum(flows);
    float s_kahan = kahan_sum(flows);
    float s_pair  = pairwise_sum(flows);

    std::cout << std::setprecision(8);
    std::cout << "P&L experiment   n = " << n << " flows of 0.1\n";
    std::cout << "  naive    float sum = " << s_naive
              << "   rel.err = " << rel_err<double>(s_naive, truth) << '\n';
    std::cout << "  kahan    float sum = " << s_kahan
              << "   rel.err = " << rel_err<double>(s_kahan, truth) << '\n';
    std::cout << "  pairwise float sum = " << s_pair
              << "   rel.err = " << rel_err<double>(s_pair, truth) << '\n';
}

} // namespace fp
