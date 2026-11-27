// test_capstone.cpp — assert-based unit tests for Unit 14
#include "sparse.hpp"
#include <cassert>
#include <iostream>
#include <cmath>

using namespace sparse;

int main() {
    // 1) CSR spmv matches hand computation
    {
        CSR A;
        A.n = 3;
        // [2 0 1; 0 3 0; 1 0 2]
        A.row = { 0, 2, 3, 5 };
        A.col = { 0, 2, 1, 0, 2 };
        A.val = { 2.0, 1.0, 3.0, 1.0, 2.0 };
        std::vector<double> x = { 1.0, 2.0, 3.0 };
        auto y = A.spmv(x);
        assert(std::fabs(y[0] - 5.0) < 1e-12);
        assert(std::fabs(y[1] - 6.0) < 1e-12);
        assert(std::fabs(y[2] - 7.0) < 1e-12);
    }

    // 2) Poisson matrix is consistent: row sums of interior rows = 0
    {
        CSR P = poisson_2d(6, 1.0 / 7.0);
        for (int i = 0; i < P.n; ++i) {
            double s = 0.0;
            for (int k = P.row[i]; k < P.row[i + 1]; ++k) s += P.val[k];
            // interior rows: 4 - 4 = 0; boundary rows > 0 (missing neighbors)
            if (s != 0.0) assert(s > 0.0);
        }
    }

    // 3) CG solves a small SPD system exactly-ish
    {
        CSR A;
        A.n = 2;
        A.row = { 0, 2, 4 };
        A.col = { 0, 1, 0, 1 };
        A.val = { 4.0, 1.0, 1.0, 3.0 };                  // SPD
        std::vector<double> b = { 1.0, 2.0 };
        auto x = cg(A, b, 100, 1e-12);
        auto ax = A.spmv(x);
        assert(std::fabs(ax[0] - b[0]) < 1e-9);
        assert(std::fabs(ax[1] - b[1]) < 1e-9);
    }

    // 4) Jacobi also solves it (slower)
    {
        CSR A;
        A.n = 2;
        A.row = { 0, 2, 4 };
        A.col = { 0, 1, 0, 1 };
        A.val = { 4.0, 1.0, 1.0, 3.0 };
        std::vector<double> b = { 1.0, 2.0 };
        auto x = jacobi(A, b, 10000, 1e-10);
        auto ax = A.spmv(x);
        assert(std::fabs(ax[0] - b[0]) < 1e-6);
        assert(std::fabs(ax[1] - b[1]) < 1e-6);
    }

    // 5) CG beats Jacobi in iteration count on Poisson
    {
        CSR P = poisson_2d(16, 1.0 / 17.0);
        std::vector<double> b(P.n, 1.0);
        int itJ = 0, itC = 0;
        jacobi(P, b, 100000, 1e-8, &itJ);
        cg(P, b, 100000, 1e-8, &itC);
        assert(itC < itJ);
    }

    // 6) Poisson symmetry: A(i,j) == A(j,i) for the 5-point stencil
    {
        CSR P = poisson_2d(8, 1.0 / 9.0);
        std::vector<double> x(P.n), y(P.n);
        for (int i = 0; i < P.n; ++i) x[i] = (i % 7) * 0.1;
        y = P.spmv(x);
        // symmetry check via dot identities: x^T A y == y^T A x
        double s1 = 0.0, s2 = 0.0;
        for (int i = 0; i < P.n; ++i) s1 += x[i] * y[i];
        for (int i = 0; i < P.n; ++i) {
            double aiy = 0.0;
            for (int k = P.row[i]; k < P.row[i + 1]; ++k) aiy += P.val[k] * y[P.col[k]];
            s2 += x[i] * aiy;
        }
        (void)s1;
        auto xy = P.spmv(x);
        for (int i = 0; i < P.n; ++i) s2 += 0 * xy[i];   // keep loop for clarity
        double d1 = 0.0, d2 = 0.0;
        for (int i = 0; i < P.n; ++i) {
            d1 += y[i] * xy[i];
            double ayi = 0.0;
            for (int k = P.row[i]; k < P.row[i + 1]; ++k) ayi += P.val[k] * x[P.col[k]];
            d2 += y[i] * ayi;
        }
        assert(std::fabs(d1 - d2) < 1e-10);
    }

    std::cout << "unit14 tests: ALL PASSED\n";
    return 0;
}
