// main.cpp — demo driver for Unit 09
#include "fft.hpp"
#include <iostream>
#include <iomanip>
#include <chrono>
#include <cmath>
#include <random>

using namespace dsp;

int main() {
    std::cout << std::setprecision(4);
    const int N = 4096;

    // synthetic signal: two tones + noise
    std::mt19937 rng(9);
    std::uniform_real_distribution<double> noise(-0.5, 0.5);
    std::vector<double> x(N);
    for (int i = 0; i < N; ++i) {
        double t = double(i) / N;
        x[i] = 2.0 * std::sin(2 * PI * 5 * t)
             + 0.7 * std::sin(2 * PI * 23 * t)
             + noise(rng);
    }

    auto mag = spectrum(x);
    // find top-2 bins
    int k1 = 1, k2 = 1;
    for (int k = 1; k <= N / 2; ++k) {
        if (mag[k] > mag[k1]) { k2 = k1; k1 = k; }
        else if (mag[k] > mag[k2]) k2 = k;
    }
    std::cout << "synthetic signal: 2.0 sin(2pi*5t) + 0.7 sin(2pi*23t) + noise, N=" << N << '\n'
              << "  FFT peak bins: " << k1 << " (mag " << mag[k1] << ")  "
              << k2 << " (mag " << mag[k2] << ")\n\n";

    // round trip
    std::vector<C> a(N);
    for (int i = 0; i < N; ++i) a[i] = C(x[i], 0.0);
    fft(a); fft(a, true);
    double err = 0.0;
    for (int i = 0; i < N; ++i) err = std::max(err, std::fabs(a[i].real() - x[i]));
    std::cout << "  inverse(fft(x)) vs x : max err = " << err << "\n\n";

    // naive DFT vs FFT timing
    auto t0 = std::chrono::steady_clock::now();
    std::vector<C> naive(N);
    for (int k = 0; k < N; ++k)
        for (int n2 = 0; n2 < N; ++n2)
            naive[k] += x[n2] * std::exp(C(0, -2 * PI * k * n2 / N));
    auto t1 = std::chrono::steady_clock::now();
    auto t2 = std::chrono::steady_clock::now();
    { std::vector<C> b(N);
      for (int i = 0; i < N; ++i) b[i] = C(x[i], 0.0);
      fft(b); }
    auto t3 = std::chrono::steady_clock::now();
    double tn = std::chrono::duration<double, std::milli>(t1 - t0).count();
    double tf = std::chrono::duration<double, std::milli>(t3 - t2).count();
    std::cout << "  DFT naive timing   : " << tn << " ms\n"
              << "  FFT timing         : " << tf << " ms     speedup "
              << tn / tf << "x\n\n";

    // denoise
    auto clean = denoise(x, 0.01);
    double e = 0.0;
    for (int i = 0; i < N; ++i) {
        double t = double(i) / N;
        double truth = 2.0 * std::sin(2 * PI * 5 * t) + 0.7 * std::sin(2 * PI * 23 * t);
        e += (clean[i] - truth) * (clean[i] - truth);
    }
    std::cout << "  denoising (keep top 1% bins): reconstruction error = "
              << std::sqrt(e / N) << '\n';
    return 0;
}
