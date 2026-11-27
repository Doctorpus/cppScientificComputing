#include <cmath>
#include <random>
#include <vector>
#include <iostream>
#include <complex>

static int fails = 0;
#define CHECK(cond) do { if (!(cond)) { std::cout << 1; ++fails; } } while (0)

static double nc(double x) { return 0.5 * std::erfc(-x / std::sqrt(2.0)); }
static double bsCall(double S, double K, double r, double sig, double T) {
    const double d1 = (std::log(S / K) + (r + 0.5 * sig * sig) * T) / (sig * std::sqrt(T));
    return S * nc(d1) - K * std::exp(-r * T) * nc(d1 - sig * std::sqrt(T));
}

int main() {
    const double S0 = 100, K = 100, r = 0.02, T = 1;
    const double sig = 0.18, lam = 0.5, muJ = -0.08, sigJ = 0.12;
    auto bsP = [&](double spot, double kk, double sn, double tt) { return bsCall(spot, kk, r, sn, tt); };
    const double mtilde = std::exp(muJ + 0.5 * sigJ * sigJ) - 1.0;
    double w = std::exp(-lam * T), series = 0;
    for (int n = 0; n < 60; ++n) {
        if (w < 1e-16) break;
        const double sigN = std::sqrt(sig * sig + n * sigJ * sigJ / T);
        const double spotN = S0 * std::exp(-lam * mtilde * T + n * (muJ + 0.5 * sigJ * sigJ));
        series += w * bsP(spotN, K, sigN, T);
        w *= (lam * T) / double(n + 1);
    }
    std::mt19937_64 rng(11);
    std::normal_distribution<double> g(0.0, 1.0);
    const int N = 200000, steps = 64;
    const double dt = T / steps;
    double sum = 0, sum2 = 0, meanST = 0;
    for (int i = 0; i < N; ++i) {
        double x = std::log(S0);
        for (int s = 0; s < steps; ++s) {
            int nJ = 0;
            const double L = std::exp(-lam * dt);
            double pr = 1; do { ++nJ; pr *= std::uniform_real_distribution<double>(0.0, 1.0)(rng); } while (pr > L);
            --nJ;
            double jump = 0;
            for (int j = 0; j < nJ; ++j) jump += muJ + sigJ * g(rng);
            x += (r - 0.5 * sig * sig - lam * mtilde) * dt + sig * std::sqrt(dt) * g(rng) + jump;
        }
        const double ST = std::exp(x);
        meanST += ST;
        const double p = std::exp(-r * T) * std::max(ST - K, 0.0);
        sum += p; sum2 += p * p;
    }
    meanST /= N;
    const double mcSe = std::exp(-r * T) * std::sqrt(std::max(sum2 / N - (sum / N) * (sum / N), 0.0) / N);
    CHECK(std::fabs(series - sum / N) < 3.5 * mcSe);
    CHECK(std::fabs(meanST - S0 * std::exp(r * T)) < 4.0 * mcSe * 10);
    std::cout << fails;
    return fails == 0 ? 0 : 1;
}