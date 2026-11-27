// main.cpp — demo driver for Unit 03
#include "linalg.hpp"
#include <chrono>
#include <iostream>
#include <iomanip>
#include <random>
#include <vector>

using namespace la;

static Mat random_spd(int n, unsigned seed) {
    std::mt19937 rng(seed);
    std::normal_distribution<double> dist(0.0, 1.0);
    Mat A(n);
    for (int i = 0; i < n; ++i)
        for (int j = 0; j <= i; ++j) {
            double v = dist(rng);
            A(i, j) = v; A(j, i) = v;
        }
    for (int i = 0; i < n; ++i) A(i, i) += n;      // diagonally dominant -> SPD
    return A;
}

template <typename F>
static double timeit(F&& f) {
    auto t0 = std::chrono::steady_clock::now();
    f();
    auto t1 = std::chrono::steady_clock::now();
    return std::chrono::duration<double>(t1 - t0).count();
}

int main() {
    std::cout << std::setprecision(3);

    // --- solve a random SPD system (like a covariance matrix) ---
    const int n = 500;
    Mat A = random_spd(n, 7);
    std::vector<double> b(n), x, x2;
    std::mt19937 rng(99);
    std::normal_distribution<double> dist(0.0, 1.0);
    for (double& v : b) v = dist(rng);

    std::vector<int> piv;
    lu_factor(A, piv);
    lu_solve(A, piv, b, x);

    // residual must be measured against the ORIGINAL A — rebuild it (same seed):
    Mat A0 = random_spd(n, 7);
    double resid = 0.0;
    for (int i = 0; i < n; ++i) {
        double s = 0.0;
        for (int j = 0; j < n; ++j) s += A0(i, j) * x[j];
        resid += (s - b[i]) * (s - b[i]);
    }
    std::cout << "LU factor+solve  n=" << n << " : residual ||Ax-b|| = "
              << std::sqrt(resid) << '\n';

    Mat A2 = random_spd(n, 7);
    std::cout << "condition estimate (1-norm) : " << cond_estimate(A2) << "\n\n";

    // --- GEMM benchmark ---
    const int m = 512;
    Mat R1 = random_spd(m, 1), R2 = random_spd(m, 2);
    Mat C1(m), C2(m);
    double t1 = timeit([&] { gemm_naive(R1, R2, C1); });
    double t2 = timeit([&] { gemm_blocked(R1, R2, C2, 64); });
    double gf = 2.0 * m * m * m / 1e9;
    std::cout << "GEMM  n=" << m << "  naive   : " << t1 << " s   ("
              << gf / t1 << " GFLOP/s)\n"
              << "GEMM  n=" << m << "  blocked : " << t2 << " s   ("
              << gf / t2 << " GFLOP/s)   speedup " << t1 / t2 << "x\n";

    double maxdiff = 0.0;
    for (std::size_t i = 0; i < C1.a.size(); ++i)
        maxdiff = std::max(maxdiff, std::fabs(C1.a[i] - C2.a[i]));
    std::cout << "verify blocked == naive : max|diff| = " << maxdiff << '\n';
    return 0;
}
