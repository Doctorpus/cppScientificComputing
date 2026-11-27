#include <cmath>
#include <random>
#include <vector>
#include <qmc.hpp>
#include <iostream>

static int fails = 0;
#define CHECK(cond) do { if (!(cond)) { std::cout << 1; ++fails; } } while (0)

static double nc(double x) { return 0.5 * std::erfc(-x / std::sqrt(2.0)); }

int main() {
    std::mt19937 rng(42);
    std::uniform_real_distribution<double> u(0.0, 1.0);
    std::vector<std::pair<double,double>> mcPts, hPts;
    for (int i = 0; i < 2048; ++i) { mcPts.emplace_back(u(rng), u(rng)); hPts.emplace_back(qmc::halton(i + 1, 2), qmc::halton(i + 1, 3)); }
    const double dMC = qmc::discrepancy(mcPts);
    const double dH = qmc::discrepancy(hPts);
    CHECK(dH < dMC);
    // European call: QMC error < MC standard error
    const double S0 = 100, K = 100, r = 0.02, sig = 0.2, T = 1;
    const double bs = S0 * nc((std::log(S0 / K) + (r + 0.5 * sig * sig) * T) / (sig * std::sqrt(T)))
                    - K * std::exp(-r * T) * nc((std::log(S0 / K) + (r + 0.5 * sig * sig) * T) / (sig * std::sqrt(T)) - sig * std::sqrt(T));
    int N = 4096;
    std::mt19937_64 rng2(1000);
    std::normal_distribution<double> g(0.0, 1.0);
    double sum = 0, sum2 = 0;
    for (int i = 0; i < N; ++i) {
        const double ST = S0 * std::exp((r - 0.5 * sig * sig) * T + sig * std::sqrt(T) * g(rng2));
        const double p = std::exp(-r * T) * std::max(ST - K, 0.0);
        sum += p; sum2 += p * p;
    }
    const double mcSe = std::exp(-r * T) * std::sqrt(std::max(sum2 / N - (sum / N) * (sum / N), 0.0) / N);
    double qSum = 0;
    for (int i = 0; i < N / 2; ++i) {
        const double u1 = qmc::halton(i + 1, 2), u2 = qmc::halton(i + 1, 3);
        const double rr = std::sqrt(-2.0 * std::log(std::max(u1, 1e-300)));
        const double zz[2] = {rr * std::cos(6.283185307 * u2), rr * std::sin(6.283185307 * u2)};
        for (double z : zz) {
            const double ST = S0 * std::exp((r - 0.5 * sig * sig) * T + sig * std::sqrt(T) * z);
            qSum += std::exp(-r * T) * std::max(ST - K, 0.0);
        }
    }
    const double qPrice = qSum / N;
    CHECK(std::fabs(qPrice - bs) < mcSe);
    // importance sampling reduces variance on a deep OTM put
    auto payoff = [&](double z) { return std::exp(-r * T) * std::max(70.0 - S0 * std::exp((r - 0.5 * sig * sig) * T + sig * std::sqrt(T) * z), 0.0); };
    const int M = 200000;
    double s1 = 0, s2 = 0;
    std::mt19937_64 rng3(77);
    std::normal_distribution<double> g3(0.0, 1.0);
    for (int i = 0; i < M; ++i) { const double p = payoff(g3(rng3)); s1 += p; s2 += p * p; }
    const double plainSe = std::sqrt(std::max(s2 / M - (s1 / M) * (s1 / M), 0.0) / M);
    const double shift = (std::log(70.0 / S0) - (r - 0.5 * sig * sig) * T) / (sig * std::sqrt(T));
    auto wIs = [&](double z) { return std::exp(-shift * z + 0.5 * shift * shift); };
    double s3 = 0, s4 = 0;
    std::mt19937_64 rng4(78);
    for (int i = 0; i < M; ++i) {
        const double z = shift + g3(rng4);
        const double p = payoff(z) * wIs(z);
        s3 += p; s4 += p * p;
    }
    const double isSe = std::sqrt(std::max(s4 / M - (s3 / M) * (s3 / M), 0.0) / M);
    CHECK(isSe < plainSe);
    CHECK(std::fabs(s3 / M - s1 / M) < 4.0 * std::sqrt(plainSe * plainSe + isSe * isSe));
    std::cout << fails;
    return fails == 0 ? 0 : 1;
}