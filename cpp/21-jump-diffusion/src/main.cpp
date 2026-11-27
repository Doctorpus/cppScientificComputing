#include <complex>
#include <iostream>
#include <cmath>
#include <random>
#include <vector>

int main() {
    const double S0 = 100, K = 100, r = 0.02, T = 1;
    const double sig = 0.18, lam = 0.5, muJ = -0.08, sigJ = 0.12;
    const double mtilde = std::exp(muJ + 0.5 * sigJ * sigJ) - 1.0;
    double w = std::exp(-lam * T), price = 0;
    auto nc = [](double x) { return 0.5 * std::erfc(-x / std::sqrt(2.0)); };
    for (int n = 0; n < 60; ++n) {
        const double sigN = std::sqrt(sig * sig + n * sigJ * sigJ / T);
        const double spotN = S0 * std::exp(-lam * mtilde * T + n * (muJ + 0.5 * sigJ * sigJ));
        const double d1 = (std::log(spotN / K) + (r + 0.5 * sigN * sigN) * T) / (sigN * std::sqrt(T));
        price += w * (spotN * nc(d1) - K * std::exp(-r * T) * nc(d1 - sigN * std::sqrt(T)));
        w *= (lam * T) / double(n + 1);
    }
    const double u = 1.1;
    const std::complex<double> iu(0.0, u);
    const std::complex<double> jumpF = std::exp(lam * T * (std::exp(iu * muJ) * std::exp(-0.5 * u * u * sigJ * sigJ) - 1.0));
    std::cout << 1 << price << 1 << jumpF.real() << 1 << jumpF.imag() << std::endl;
    return 0;
}