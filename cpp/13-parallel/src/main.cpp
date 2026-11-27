// main.cpp — demo driver for Unit 13
#include "parallel.hpp"
#include <iostream>
#include <iomanip>
#include <random>
#include <chrono>

using namespace par;

static double timeit_serial_gemm(int n) {
    Mat A(n), B(n), C(n);
    std::mt19937 rng(1);
    std::normal_distribution<double> g(0, 1);
    for (int i = 0; i < n; ++i)
        for (int j = 0; j < n; ++j) { A(i, j) = g(rng); B(i, j) = g(rng); }
    auto t0 = std::chrono::steady_clock::now();
    gemm_blocked(A, B, C, 64);
    auto t1 = std::chrono::steady_clock::now();
    return std::chrono::duration<double>(t1 - t0).count();
}

int main() {
    std::cout << std::setprecision(5);
    const unsigned long long N = 20'000'000ULL;

    std::cout << "Monte Carlo N=" << N << " paths (S0=100 K=105 sigma=20% T=1y)\n";
    PriceResult one = euro_call_mc(100, 105, 0.05, 0.2, 1.0, N);
    std::cout << "  threads : " << one.threads << "   time " << one.seconds << "s"
              << "   price " << one.price << " ± " << one.stderr << '\n';
    std::cout << "  (re-run with OMP_NUM_THREADS=8/16 to see speedup; "
              << "statistically identical prices expected)\n\n";

    {
        Mat A(512), B(512), C1(512), C2(512);
        std::mt19937 rng(2);
        std::normal_distribution<double> g(0, 1);
        for (int i = 0; i < 512; ++i)
            for (int j = 0; j < 512; ++j) { A(i, j) = g(rng); B(i, j) = g(rng); }

        auto t0 = std::chrono::steady_clock::now();
        gemm_blocked(A, B, C1, 64);
        auto t1 = std::chrono::steady_clock::now();
        gemm_parallel(A, B, C2, 64);
        auto t2 = std::chrono::steady_clock::now();

        double ts = std::chrono::duration<double>(t1 - t0).count();
        double tp = std::chrono::duration<double>(t2 - t1).count();
        double maxdiff = 0.0;
        for (std::size_t k = 0; k < C1.a.size(); ++k)
            maxdiff = std::max(maxdiff, std::fabs(C1.a[k] - C2.a[k]));
        std::cout << "GEMM n=512: serial blocked " << ts << "s, parallel(" << omp_get_max_threads()
                  << ") " << tp << "s  -> " << ts / tp << "x   max|diff| = " << maxdiff << '\n';
    }
    return 0;
}
