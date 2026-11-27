// main.cpp — capstone benchmark driver for Unit 14
#include "sparse.hpp"
#include <random>
#include <chrono>
#include <iostream>
#include <iomanip>
#include <cmath>
#include <algorithm>
#ifdef _OPENMP
#include <omp.h>
#endif

using namespace sparse;

int main() {
    std::cout << std::setprecision(4);

    // --- Poisson 2D: three solvers race ---
    const int g = 64;
    const double h = 1.0 / (g + 1);
    CSR A = poisson_2d(g, h);
    std::vector<double> b(A.n, 0.0);
    // unit-ish source: positive gaussian bump
    for (int i = 0; i < g; ++i)
        for (int j = 0; j < g; ++j)
            b[i * g + j] = std::exp(-((double(i)/g - 0.4) * (double(i)/g - 0.4)
                                    + (double(j)/g - 0.5) * (double(j)/g - 0.5)) * 50.0);

    auto t0 = std::chrono::steady_clock::now();
    int itJ = 0, itC = 0;
    auto xj = jacobi(A, b, 50000, 1e-10, &itJ);
    auto t1 = std::chrono::steady_clock::now();
    auto xc = cg(A, b, 50000, 1e-10, &itC);
    auto t2 = std::chrono::steady_clock::now();

    double tj = std::chrono::duration<double>(t1 - t0).count();
    double tc = std::chrono::duration<double>(t2 - t1).count();

    double maxdiff = 0.0;
    for (std::size_t i = 0; i < xj.size(); ++i)
        maxdiff = std::max(maxdiff, std::fabs(xj[i] - xc[i]));

    std::cout << "2-D Poisson (gaussian source), grid " << g << "x" << g << ", tol 1e-10\n"
              << "  jacobi : " << itJ << " iters  " << tj << "s\n"
              << "  CG     : " << itC << " iters  " << tc << "s"
              << "   (Krylov wins by " << tj / tc << "x)\n"
              << "  solvers agree: max|x_j - x_c| = " << maxdiff << "\n\n";

    // --- capstone benchmark: parallel MC pricing (50M paths) ---
    {
        const unsigned long long N = 50'000'000ULL;
        const double S0 = 100, K = 105, r = 0.05, sigma = 0.20, T = 1.0;
        double t3 = std::chrono::duration<double>(
            std::chrono::steady_clock::now().time_since_epoch()).count();
        double disc = std::exp(-r * T);
        double drift = (r - 0.5 * sigma * sigma) * T, vol = sigma * std::sqrt(T);
        double sum = 0.0, sum2 = 0.0;
        int threads = 1;
#ifdef _OPENMP
        threads = omp_get_max_threads();
        #pragma omp parallel
        {
            std::mt19937_64 rng(0x9E3779B97F4A7C15ULL + 0x1000ULL * omp_get_thread_num());
            std::uniform_real_distribution<double> u(0.0, 1.0);
            double ls = 0.0, ls2 = 0.0;
            #pragma omp for nowait schedule(static)
            for (long long i = 0; i < (long long)N; ++i) {
                double u1 = std::max(u(rng), 1e-300), u2 = u(rng);
                double z = std::sqrt(-2.0 * std::log(u1)) * std::cos(6.283185307179586 * u2);
                double p = std::max(S0 * std::exp(drift + vol * z) - K, 0.0) * disc;
                ls += p; ls2 += p * p;
            }
            #pragma omp atomic
            sum += ls;
            #pragma omp atomic
            sum2 += ls2;
        }
#else
        std::mt19937_64 rng(123);
        std::uniform_real_distribution<double> u(0.0, 1.0);
        for (unsigned long long i = 0; i < N; ++i) {
            double u1 = std::max(u(rng), 1e-300), u2 = u(rng);
            double z = std::sqrt(-2.0 * std::log(u1)) * std::cos(6.283185307179586 * u2);
            double p = std::max(S0 * std::exp(drift + vol * z) - K, 0.0) * disc;
            sum += p; sum2 += p * p;
        }
#endif
        double t4 = std::chrono::duration<double>(
            std::chrono::steady_clock::now().time_since_epoch()).count();
        double mean = sum / N;
        double se = std::sqrt(std::max(0.0, sum2 / N - mean * mean) / N);
        std::cout << "capstone: parallel MC " << N / 1'000'000 << "M paths ("
                  << threads << " threads)\n"
                  << "  price " << mean << " ± " << se
                  << "   wall " << t4 - t3 << "s\n"
                  << "  total pipeline wall: " << (t4 - t3) + tc + tj << "s\n";
    }
    return 0;
}
