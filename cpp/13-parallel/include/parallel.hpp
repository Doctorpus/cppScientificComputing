#pragma once
// parallel.hpp — OpenMP MC engine + parallel blocked GEMM (Unit 13)
#include <random>
#include <vector>
#include <cmath>
#include <chrono>
#include <algorithm>

#ifdef _OPENMP
#include <omp.h>
#endif

namespace par {

#ifndef _OPENMP
// Serial fallback when built without OpenMP.
inline int omp_get_max_threads() { return 1; }
inline double omp_get_wtime() {
    return std::chrono::duration<double>(
        std::chrono::steady_clock::now().time_since_epoch()).count();
}
#endif

// Simple row-major matrix (self-contained for this unit).
struct Mat {
    int n;
    std::vector<double> a;
    explicit Mat(int n_) : n(n_), a(static_cast<std::size_t>(n_) * n_, 0.0) {}
    double& operator()(int i, int j) { return a[static_cast<std::size_t>(i) * n + j]; }
    double operator()(int i, int j) const { return a[static_cast<std::size_t>(i) * n + j]; }
};

struct PriceResult { double price, stderr; double seconds; int threads; };

// Monte Carlo European call, parallel over paths.
// Key: each thread owns its generator (std::mt19937_64 is not thread-safe).
inline PriceResult euro_call_mc(double S0, double K, double r, double sigma,
                                double T, unsigned long long N) {
    double t0 = omp_get_wtime();
    double disc = std::exp(-r * T);
    double drift = (r - 0.5 * sigma * sigma) * T, vol = sigma * std::sqrt(T);
    double sum = 0.0, sum2 = 0.0;

#ifdef _OPENMP
    #pragma omp parallel
#endif
    {
        unsigned long long tid = 0;
#ifdef _OPENMP
        tid = static_cast<unsigned long long>(omp_get_thread_num());
#endif
        std::mt19937_64 rng(0x9E3779B97F4A7C15ULL + 0x1000ULL * tid);
        std::uniform_real_distribution<double> u(0.0, 1.0);
        double local_sum = 0.0, local_sum2 = 0.0;        // thread-local: no races
#ifdef _OPENMP
        #pragma omp for nowait schedule(static)
#endif
        for (long long i = 0; i < static_cast<long long>(N); ++i) {
            double u1 = std::max(u(rng), 1e-300), u2 = u(rng);
            double z = std::sqrt(-2.0 * std::log(u1)) * std::cos(6.283185307179586 * u2);
            double p = std::max(S0 * std::exp(drift + vol * z) - K, 0.0) * disc;
            local_sum += p;
            local_sum2 += p * p;
        }
#ifdef _OPENMP
        #pragma omp atomic
#endif
        sum += local_sum;
#ifdef _OPENMP
        #pragma omp atomic
#endif
        sum2 += local_sum2;
    }
    double mean = sum / static_cast<double>(N);
    double se = std::sqrt(std::max(0.0, sum2 / N - mean * mean) / N);
    return { mean, se, omp_get_wtime() - t0, omp_get_max_threads() };
}

// Serial blocked GEMM (for timing comparison).
inline void gemm_blocked(const Mat& A, const Mat& B, Mat& C, int bs = 64) {
    int n = A.n;
    for (int ii = 0; ii < n; ii += bs)
        for (int jj = 0; jj < n; jj += bs)
            for (int kk = 0; kk < n; kk += bs) {
                int i_max = std::min(ii + bs, n), j_max = std::min(jj + bs, n),
                    k_max = std::min(kk + bs, n);
                for (int i = ii; i < i_max; ++i)
                    for (int k = kk; k < k_max; ++k) {
                        double a = A(i, k);
                        for (int j = jj; j < j_max; ++j)
                            C(i, j) += a * B(k, j);
                    }
            }
}

// Parallel + blocked GEMM: outer tile loops across threads, SIMD inner.
inline void gemm_parallel(const Mat& A, const Mat& B, Mat& C, int bs = 64) {
    int n = A.n;
#ifdef _OPENMP
    #pragma omp parallel for collapse(2) schedule(static)
#endif
    for (int ii = 0; ii < n; ii += bs)
        for (int jj = 0; jj < n; jj += bs)
            for (int kk = 0; kk < n; kk += bs) {
                int i_max = std::min(ii + bs, n), j_max = std::min(jj + bs, n),
                    k_max = std::min(kk + bs, n);
                for (int i = ii; i < i_max; ++i)
                    for (int k = kk; k < k_max; ++k) {
                        double a = A(i, k);
#ifdef _OPENMP
                        #pragma omp simd
#endif
                        for (int j = jj; j < j_max; ++j) // contiguous j: vectorizable
                            C(i, j) += a * B(k, j);
                    }
            }
}

// SIMD-friendly dot product (compiler auto-vectorizes with -O3).
inline double dot(const std::vector<double>& x, const std::vector<double>& y) {
    double s = 0.0;
    const std::size_t n = std::min(x.size(), y.size());
    for (std::size_t i = 0; i < n; ++i) s += x[i] * y[i];
    return s;
}

} // namespace par
