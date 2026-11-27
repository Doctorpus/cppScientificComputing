// test_linalg.cpp — assert-based unit tests for Unit 03
#include "linalg.hpp"
#include <cassert>
#include <iostream>
#include <random>

using namespace la;

int main() {
    // 1) exact small system
    {
        Mat A(3);
        A(0,0)=2; A(0,1)=1; A(0,2)=1;
        A(1,0)=4; A(1,1)=-6; A(1,2)=0;
        A(2,0)=-2; A(2,1)=7; A(2,2)=2;
        std::vector<int> piv; lu_factor(A, piv);
        std::vector<double> x, b{5, -2, 9};
        lu_solve(A, piv, b, x);
        assert(std::fabs(x[0] - 1) < 1e-12);
        assert(std::fabs(x[1] - 1) < 1e-12);
        assert(std::fabs(x[2] - 2) < 1e-12);
    }

    // 2) pivoting rescues a zero-pivot matrix
    {
        Mat A(2);
        A(0,0)=0; A(0,1)=1;
        A(1,0)=1; A(1,1)=0;
        std::vector<int> piv; assert(lu_factor(A, piv));
        std::vector<double> x, b{2, 3};
        lu_solve(A, piv, b, x);
        assert(std::fabs(x[0] - 3) < 1e-12 && std::fabs(x[1] - 2) < 1e-12);
    }

    // 3) random SPD: rebuild original A from same seed, check residual
    {
        const int n = 120;
        auto build = [n](unsigned seed) {
            std::mt19937 rng(seed);
            std::normal_distribution<double> dist(0, 1);
            Mat M(n);
            for (int i = 0; i < n; ++i)
                for (int j = 0; j <= i; ++j) { double v = dist(rng); M(i,j)=v; M(j,i)=v; }
            for (int i = 0; i < n; ++i) M(i,i) += n;
            return M;
        };
        Mat A = build(5);
        std::mt19937 rng(6);
        std::normal_distribution<double> dist(0, 1);
        std::vector<double> b(n), x;
        for (double& v : b) v = dist(rng);
        std::vector<int> piv; lu_factor(A, piv); lu_solve(A, piv, b, x);
        Mat A0 = build(5);                    // pristine copy
        double resid = 0.0;
        for (int i = 0; i < n; ++i) {
            double s = 0.0;
            for (int j = 0; j < n; ++j) s += A0(i,j)*x[j];
            resid = std::max(resid, std::fabs(s - b[i]));
        }
        assert(resid < 1e-8);
    }

    // 4) blocked GEMM == naive GEMM bit-for-bit here
    {
        const int n = 100;
        std::mt19937 rng(11);
        std::normal_distribution<double> dist(0, 1);
        Mat A(n), B(n), C1(n), C2(n);
        for (int i = 0; i < n; ++i)
            for (int j = 0; j < n; ++j) {
                A(i,j) = dist(rng); B(i,j) = dist(rng);
                C1(i,j) = C2(i,j) = dist(rng);
            }
        gemm_naive(A, B, C1);
        gemm_blocked(A, B, C2, 16);
        for (std::size_t k = 0; k < C1.a.size(); ++k) assert(C1.a[k] == C2.a[k]);
    }

    // 5) condition number of diagonal scaling behaves as expected
    {
        Mat D(2);
        D(0,0)=1e6; D(0,1)=0;
        D(1,0)=0;   D(1,1)=1e-6;
        assert(cond_estimate(D) > 1e10);
    }

    std::cout << "unit03 tests: ALL PASSED\n";
    return 0;
}
