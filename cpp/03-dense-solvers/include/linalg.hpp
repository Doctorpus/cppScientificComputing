#pragma once
// linalg.hpp — dense LU solver + GEMM kernels (Unit 03)
#include <vector>
#include <cmath>
#include <algorithm>

namespace la {

struct Mat {                      // dense row-major
    int n;
    std::vector<double> a;
    explicit Mat(int n_) : n(n_), a(static_cast<std::size_t>(n_) * n_, 0.0) {}
    double& operator()(int i, int j) { return a[static_cast<std::size_t>(i) * n + j]; }
    double  operator()(int i, int j) const { return a[static_cast<std::size_t>(i) * n + j]; }
};

// LU with partial pivoting, in place: A <- L\U (unit diag on L).
// Returns false if exactly singular.
inline bool lu_factor(Mat& A, std::vector<int>& piv) {
    piv.resize(A.n);
    for (int i = 0; i < A.n; ++i) piv[i] = i;
    for (int k = 0; k < A.n; ++k) {
        int p = k;                                        // partial pivoting
        for (int i = k + 1; i < A.n; ++i)
            if (std::fabs(A(i, k)) > std::fabs(A(p, k))) p = i;
        if (A(p, k) == 0.0) return false;
        if (p != k) {
            for (int j = 0; j < A.n; ++j) std::swap(A(k, j), A(p, j));
            std::swap(piv[k], piv[p]);
        }
        double d = A(k, k);
        for (int i = k + 1; i < A.n; ++i) {
            double m = A(i, k) / d;                       // L multiplier
            A(i, k) = m;
            for (int j = k + 1; j < A.n; ++j) A(i, j) -= m * A(k, j);
        }
    }
    return true;
}

// Solve using stored LU (permute, forward, backward).
inline void lu_solve(const Mat& LU, const std::vector<int>& piv,
                     std::vector<double> b, std::vector<double>& x) {
    int n = LU.n;
    x.resize(n);
    for (int i = 0; i < n; ++i) x[i] = b[piv[i]];         // apply P
    for (int i = 0; i < n; ++i)                           // Ly = Pb
        for (int j = 0; j < i; ++j) x[i] -= LU(i, j) * x[j];
    for (int i = n - 1; i >= 0; --i) {                    // Ux = y
        for (int j = i + 1; j < n; ++j) x[i] -= LU(i, j) * x[j];
        x[i] /= LU(i, i);
    }
}

// 1-norm condition estimate via inverse action on random vectors
// (a poor-man's LAPACK condest — fine for teaching).
inline double cond_estimate(const Mat& A) {
    int n = A.n;
    Mat LU = A; std::vector<int> piv;
    if (!lu_factor(LU, piv)) return 1e300;
    double normA = 0.0;
    for (int j = 0; j < n; ++j) {
        double s = 0.0;
        for (int i = 0; i < n; ++i) s += std::fabs(A(i, j));
        normA = std::max(normA, s);
    }
    std::mt19937_64 rng(12345);
    std::uniform_real_distribution<double> dist(-1.0, 1.0);
    double normInv = 0.0;
    for (int trial = 0; trial < 8; ++trial) {
        std::vector<double> b(n), x;
        for (double& v : b) v = dist(rng);
        lu_solve(LU, piv, b, x);
        double s = 0.0;
        for (double v : x) s += std::fabs(v);
        normInv = std::max(normInv, s);
    }
    return normA * normInv;
}

// Naive GEMM: C += A*B. Simple, portable — and slow (stride-n access).
inline void gemm_naive(const Mat& A, const Mat& B, Mat& C) {
    int n = A.n;
    for (int i = 0; i < n; ++i)
        for (int j = 0; j < n; ++j) {
            double s = 0.0;
            for (int k = 0; k < n; ++k) s += A(i, k) * B(k, j);
            C(i, j) += s;
        }
}

// Cache-blocked GEMM: BxB tiles keep hot data in L1/L2.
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
                for (int j = jj; j < j_max; ++j)          // contiguous in j
                    C(i, j) += a * B(k, j);
            }
        }
}

} // namespace la
