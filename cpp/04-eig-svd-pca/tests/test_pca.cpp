// test_pca.cpp — assert-based unit tests for Unit 04
#include "pca.hpp"
#include <cassert>
#include <iostream>
#include <cmath>
#include <random>

using namespace ml;

int main() {
    // 1) power iteration on a diagonal matrix: exact eigenpair
    {
        Mat A = { {3.0, 0}, {0, 1.0} };
        auto [l, v] = power_iteration(A);
        assert(std::fabs(l - 3.0) < 1e-10);
        assert(std::fabs(std::fabs(v[0]) - 1.0) < 1e-10);
    }

    // 2) known 2x2 symmetric eigenvalues (analytic)
    {
        // A = [[2,1],[1,2]] -> eigenvalues 3 and 1
        Mat A = { {2.0, 1.0}, {1.0, 2.0} };
        auto [l1, v1] = power_iteration(A);
        assert(std::fabs(l1 - 3.0) < 1e-10);
        Mat deflated = A;
        for (int i = 0; i < 2; ++i)
            for (int j = 0; j < 2; ++j) deflated[i][j] -= l1 * v1[i] * v1[j];
        auto [l2, v2] = power_iteration(deflated);
        assert(std::fabs(l2 - 1.0) < 1e-6);
    }

    // 3) eigenvector really is an eigenvector: ||A v - lambda v|| tiny
    {
        std::mt19937 rng(3);
        std::normal_distribution<double> g(0, 1);
        int n = 30;
        Mat B(n, Vec(n));
        for (auto& row : B) for (double& x : row) x = g(rng);
        Mat A(n, Vec(n, 0.0));
        for (int i = 0; i < n; ++i)
            for (int j = 0; j < n; ++j)
                A[i][j] = B[i][j] + B[j][i];             // symmetric
        auto [l, v] = power_iteration(A, 99);
        double err = 0.0;
        for (int i = 0; i < n; ++i) {
            double Avi = 0.0;
            for (int j = 0; j < n; ++j) Avi += A[i][j] * v[j];
            err = std::max(err, std::fabs(Avi - l * v[i]));
        }
        assert(err < 1e-8);
    }

    // 4) PCA on perfectly correlated 2D data: PC1 explains ~100%
    {
        Mat X;
        for (int i = 0; i < 500; ++i) {
            double t = i * 0.01;
            X.push_back({ t, 2.0 * t });                 // y = 2x exactly
        }
        PCA p(X, 2);
        assert(p.explained_ratio() > 0.999);
    }

    // 5) PCA projection removes the second dimension
    {
        Mat X;
        for (int i = 0; i < 200; ++i) X.push_back({ double(i), 2.0 * i + 1e-9 });
        PCA p(X, 1);
        Vec z = p.project({ 5.0, 10.0 });
        assert(z.size() == 1);
    }

    std::cout << "unit04 tests: ALL PASSED\n";
    return 0;
}
