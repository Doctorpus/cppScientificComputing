// test_fft.cpp — assert-based unit tests for Unit 09
#include "fft.hpp"
#include <cassert>
#include <iostream>
#include <cmath>

using namespace dsp;

int main() {
    // 1) round trip: ifft(fft(x)) == x
    {
        std::vector<double> x = { 1.0, 2.0, 3.0, 4.0, 5.0, 6.0, 7.0, 8.0 };
        std::vector<C> a(x.size());
        for (std::size_t i = 0; i < x.size(); ++i) a[i] = C(x[i], 0.0);
        fft(a);
        fft(a, true);
        for (std::size_t i = 0; i < x.size(); ++i) assert(std::fabs(a[i].real() - x[i]) < 1e-12);
    }

    // 2) single tone lands in the right bin
    {
        const int N = 64;
        std::vector<double> x(N);
        for (int i = 0; i < N; ++i) x[i] = std::sin(2 * PI * 4 * i / N);   // bin 4
        auto mag = spectrum(x);
        int best = 1;
        for (int k = 1; k <= N / 2; ++k) if (mag[k] > mag[best]) best = k;
        assert(best == 4);
        assert(mag[4] > 0.49);                                             // ~0.5
    }

    // 3) Parseval: energy conserved
    {
        const int N = 32;
        std::vector<double> x(N);
        for (int i = 0; i < N; ++i) x[i] = std::cos(2 * PI * i / N) * i * 0.1;
        double tE = 0.0;
        for (double v : x) tE += v * v;
        std::vector<C> a(N);
        for (int i = 0; i < N; ++i) a[i] = C(x[i], 0.0);
        fft(a);
        double fE = 0.0;
        for (const C& c : a) fE += std::norm(c) / N;
        assert(std::fabs(tE - fE) / tE < 1e-10);
    }

    // 4) convolution theorem: fft-convolution == direct convolution
    {
        const int N = 16;
        std::vector<double> x(N), y(N);
        for (int i = 0; i < N; ++i) { x[i] = std::sin(i); y[i] = std::cos(0.5 * i); }
        auto fast = convolve_fft(x, y);
        for (int k = 0; k < N; ++k) {
            double s = 0.0;
            for (int i = 0; i < N; ++i) s += x[i] * y[(k - i + N) % N];
            assert(std::fabs(fast[k] - s) < 1e-9);
        }
    }

    // 5) denoise removes broadband noise, keeps tones
    {
        const int N = 256;
        std::vector<double> x(N);
        unsigned seed = 7;
        auto rnd = [&]() { seed = seed * 1664525u + 1013904223u; return (seed >> 8) / 16777216.0; };
        for (int i = 0; i < N; ++i) {
            double t = double(i) / N;
            x[i] = 2.0 * std::sin(2 * PI * 8 * t) + 0.8 * (rnd() * 2 - 1);
        }
        auto clean = denoise(x, 0.05);
        double eBefore = 0, eAfter = 0;
        for (int i = 0; i < N; ++i) {
            double truth = 2.0 * std::sin(2 * PI * 8 * double(i) / N);
            eBefore += (x[i] - truth) * (x[i] - truth);
            eAfter += (clean[i] - truth) * (clean[i] - truth);
        }
        assert(eAfter < eBefore * 0.5);
    }

    std::cout << "unit09 tests: ALL PASSED\n";
    return 0;
}
