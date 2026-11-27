#pragma once
// jumps.hpp - Merton series pricer + Bates CF (Heston x lognormal jumps)
#include <cmath>
#include <complex>
// heston_cf from Unit 15 provides the diffusion characteristic function
template <class CF>
inline double merton_call(double S0, double K, double r, double q, double T,
                          double sig, double lam, double muJ, double sigJ, CF bsPrice,
                          int n_terms = 60) {
    const double mtilde = std::exp(muJ + 0.5 * sigJ * sigJ) - 1.0;
    double w = std::exp(-lam * T), price = 0.0;
    for (int n = 0; n < n_terms; ++n) {
        if (w < 1e-16) break;
        const double sigN = std::sqrt(sig * sig + n * sigJ * sigJ / T);
        const double spotN = S0 * std::exp(-lam * mtilde * T + n * (muJ + 0.5 * sigJ * sigJ));
        price += w * bsPrice(spotN, K, sigN, T);
        w *= (lam * T) / double(n + 1);
    }
    return price;
}

// Bates: multiply the Heston CF by the compensated lognormal-jump factor
inline std::complex<double> bates_cf(double u, double S0, double r, double q, double T,
                                     std::complex<double> hestonCf,
                                     double lam, double muJ, double sigJ) {
    const double mtilde = std::exp(muJ + 0.5 * sigJ * sigJ) - 1.0;
    const std::complex<double> iu(0.0, u);
    const double decay = std::exp(-0.5 * u * u * sigJ * sigJ);
    const std::complex<double> jumpF = std::exp(lam * T * (std::exp(iu * muJ) * decay - 1.0));
    return hestonCf * std::complex<double>(std::exp(-lam * mtilde * T), 0.0) * jumpF;
}

// compound-Poisson exact moments for validation
inline void merton_moments(double sig, double lam, double muJ, double sigJ, double T,
                           double& meanLog, double& varLog) {
    const double mtilde = std::exp(muJ + 0.5 * sigJ * sigJ) - 1.0;
    meanLog = (0.0 - 0.5 * sig * sig - lam * mtilde + lam * muJ) * T;
    varLog = sig * sig * T + lam * T * (muJ * muJ + sigJ * sigJ);
}