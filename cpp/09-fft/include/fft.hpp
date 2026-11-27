#pragma once
// fft.hpp — iterative radix-2 Cooley-Tukey FFT (Unit 09)
#include <vector>
#include <complex>
#include <cmath>
#include <algorithm>
#include <stdexcept>

namespace dsp {

using C = std::complex<double>;
constexpr double PI = 3.141592653589793;

// In-place iterative radix-2 FFT (n must be a power of 2).
// inverse=true performs the inverse transform (with 1/n scaling).
inline void fft(std::vector<C>& a, bool inverse = false) {
    int n = static_cast<int>(a.size());
    if (n <= 1 || (n & (n - 1)) != 0)
        throw std::invalid_argument("fft: size must be a power of two");

    for (int i = 1, j = 0; i < n; ++i) {           // bit-reversal permutation
        int bit = n >> 1;
        for (; j & bit; bit >>= 1) j ^= bit;
        j ^= bit;
        if (i < j) std::swap(a[i], a[j]);
    }
    for (int len = 2; len <= n; len <<= 1) {       // butterfly passes
        double ang = 2 * PI / len * (inverse ? 1 : -1);
        C wlen(std::cos(ang), std::sin(ang));
        for (int i = 0; i < n; i += len) {
            C w(1.0, 0.0);
            for (int k = 0; k < len / 2; ++k) {
                C u = a[i + k];
                C v = a[i + k + len / 2] * w;
                a[i + k] = u + v;
                a[i + k + len / 2] = u - v;
                w *= wlen;
            }
        }
    }
    if (inverse) for (C& x : a) x /= static_cast<double>(n);
}

// Real signal spectrum magnitudes (bins 0..n/2).
inline std::vector<double> spectrum(const std::vector<double>& x) {
    int n = static_cast<int>(x.size());
    std::vector<C> a(n);
    for (int i = 0; i < n; ++i) a[i] = C(x[i], 0.0);
    fft(a);
    std::vector<double> mag(n / 2 + 1);
    for (int k = 0; k <= n / 2; ++k) mag[k] = std::abs(a[k]) / n;
    return mag;
}

// Zero-threshold denoising: keep bins above keep_frac*max, invert.
inline std::vector<double> denoise(const std::vector<double>& x, double keep_frac) {
    int n = static_cast<int>(x.size());
    std::vector<C> a(n);
    for (int i = 0; i < n; ++i) a[i] = C(x[i], 0.0);
    fft(a);
    std::vector<double> mags(n);
    for (int k = 0; k < n; ++k) mags[k] = std::abs(a[k]);
    double thr = keep_frac * *std::max_element(mags.begin(), mags.end());
    for (int k = 0; k < n; ++k)
        if (mags[k] < thr) a[k] = C(0.0, 0.0);
    fft(a, true);
    std::vector<double> out(n);
    for (int i = 0; i < n; ++i) out[i] = a[i].real();
    return out;
}

// Circular convolution via the convolution theorem.
inline std::vector<double> convolve_fft(const std::vector<double>& x,
                                        const std::vector<double>& y) {
    int n = static_cast<int>(x.size());
    std::vector<C> a(n), b(n);
    for (int i = 0; i < n; ++i) { a[i] = C(x[i], 0.0); b[i] = C(y[i], 0.0); }
    fft(a); fft(b);
    for (int i = 0; i < n; ++i) a[i] *= b[i];
    fft(a, true);
    std::vector<double> out(n);
    for (int i = 0; i < n; ++i) out[i] = a[i].real();
    return out;
}

} // namespace dsp
