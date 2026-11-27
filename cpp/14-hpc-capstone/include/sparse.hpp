#pragma once
// sparse.hpp — CSR + Jacobi + Gauss-Seidel + CG (Unit 14)
#include <vector>
#include <cmath>
#include <algorithm>

namespace sparse {

struct CSR {
    int n;
    std::vector<double> val;
    std::vector<int> col;
    std::vector<int> row;        // size n+1

    // y = A x
    std::vector<double> spmv(const std::vector<double>& x) const {
        std::vector<double> y(n, 0.0);
        for (int i = 0; i < n; ++i)
            for (int k = row[i]; k < row[i + 1]; ++k)
                y[i] += val[k] * x[col[k]];
        return y;
    }
};

// Build the 2-D Poisson Laplacian (5-point stencil) on a g x g grid.
inline CSR poisson_2d(int g, double h) {
    CSR A;
    A.n = g * g;
    A.row.push_back(0);
    for (int i = 0; i < g; ++i)
        for (int j = 0; j < g; ++j) {
            int idx = i * g + j;
            A.val.push_back(4.0 / (h * h));
            A.col.push_back(idx);
            if (i > 0)     { A.val.push_back(-1.0 / (h * h)); A.col.push_back(idx - g); }
            if (i < g - 1) { A.val.push_back(-1.0 / (h * h)); A.col.push_back(idx + g); }
            if (j > 0)     { A.val.push_back(-1.0 / (h * h)); A.col.push_back(idx - 1); }
            if (j < g - 1) { A.val.push_back(-1.0 / (h * h)); A.col.push_back(idx + 1); }
            A.row.push_back(static_cast<int>(A.val.size()));
        }
    return A;
}

// Jacobi iteration. Returns iterations used (via pointer if given).
inline std::vector<double> jacobi(const CSR& A, const std::vector<double>& b,
                                  int maxit, double tol, int* iters = nullptr) {
    std::vector<double> x(A.n, 0.0);
    int used = 0;
    for (int it = 0; it < maxit; ++it) {
        std::vector<double> xn(x);
        for (int i = 0; i < A.n; ++i) {
            double s = 0.0, diag = 0.0;
            for (int k = A.row[i]; k < A.row[i + 1]; ++k) {
                if (A.col[k] == i) diag = A.val[k];
                else s += A.val[k] * x[A.col[k]];
            }
            xn[i] = (b[i] - s) / diag;
        }
        x = xn;
        used = it + 1;
        double resid = 0.0;
        for (int i = 0; i < A.n; ++i) {
            double axi = 0.0;
            for (int k = A.row[i]; k < A.row[i + 1]; ++k) axi += A.val[k] * x[A.col[k]];
            resid = std::max(resid, std::fabs(axi - b[i]));
        }
        if (resid < tol) break;
    }
    if (iters) *iters = used;
    return x;
}

// Conjugate Gradient (SPD matrices).
inline std::vector<double> cg(const CSR& A, const std::vector<double>& b,
                              int maxit, double tol, int* iters = nullptr) {
    std::vector<double> x(A.n, 0.0), r = b, p = b;
    double rr = 0.0;
    for (double v : r) rr += v * v;
    double rr0 = rr;
    int used = 0;
    for (int it = 0; it < maxit; ++it) {
        used = it + 1;
        if (std::sqrt(rr / rr0) < tol) break;
        std::vector<double> Ap = A.spmv(p);
        double pAp = 0.0;
        for (int i = 0; i < A.n; ++i) pAp += p[i] * Ap[i];
        double alpha = rr / pAp;
        for (int i = 0; i < A.n; ++i) { x[i] += alpha * p[i]; r[i] -= alpha * Ap[i]; }
        double rr_new = 0.0;
        for (double v : r) rr_new += v * v;
        double beta = rr_new / rr;
        for (int i = 0; i < A.n; ++i) p[i] = r[i] + beta * p[i];
        rr = rr_new;
    }
    if (iters) *iters = used;
    return x;
}

} // namespace sparse
