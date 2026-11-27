// main.cpp — demo driver for Unit 04
#include "pca.hpp"
#include <iostream>
#include <iomanip>
#include <random>
#include <cmath>

using namespace ml;

int main() {
    std::cout << std::setprecision(4);

    // --- synthetic return panel: 500 days x 10 stocks ---
    // true model: r_i = beta_i * mkt + sector_i + noise
    const int days = 500, stocks = 10;
    std::mt19937 rng(2024);
    std::normal_distribution<double> g(0.0, 1.0);

    std::vector<double> beta(stocks);
    for (double& b : beta) b = 0.5 + g(rng) * 0.25;
    auto sector = [&](int i) { return (i % 2 == 0) ? 1.0 : -1.0; };

    Mat X(days, Vec(stocks, 0.0));
    for (int d = 0; d < days; ++d) {
        double mkt = g(rng);
        double sec = g(rng);
        for (int i = 0; i < stocks; ++i)
            X[d][i] = beta[i] * mkt + 0.35 * sector(i) * sec + 0.1 * g(rng);
    }

    PCA pca(X, 4);
    std::cout << "synthetic panel: " << days << " days x " << stocks << " stocks\n";
    std::cout << "eigenvalues (top 4): ";
    for (auto& [l, v] : pca.components) std::cout << l << "  ";
    std::cout << "\nexplained variance top-2: "
              << 100 * pca.explained_ratio() << "%\n";

    // correlate PC1 with the true market betas
    const Vec& pc1 = pca.components[0].second;
    // sign-align
    double corr = 0.0;
    double mb = 0, mp = 0, vb = 0, vp = 0;
    for (int i = 0; i < stocks; ++i) { mb += beta[i] / stocks; mp += pc1[i] / stocks; }
    for (int i = 0; i < stocks; ++i) {
        vb += (beta[i] - mb) * (beta[i] - mb);
        vp += (pc1[i] - mp) * (pc1[i] - mp);
        corr += (beta[i] - mb) * (pc1[i] - mp);
    }
    corr /= std::sqrt(vb * vp);
    std::cout << "PC1 loadings vs true market betas : corr = " << corr << "\n";

    // --- PCA dimensionality intuition ---
    std::cout << "\n2D check: for rho=0.7 bivariate normal, PC1 should explain ~85%\n";
    Mat P2;
    for (int d = 0; d < 2000; ++d) {
        double z1 = g(rng), z2 = g(rng);
        double x = z1;
        double y = 0.7 * z1 + std::sqrt(1 - 0.49) * z2;
        P2.push_back({ x, y });
    }
    PCA p2(P2, 2);
    std::cout << "PC1 share = " << 100 * p2.explained_ratio() << "%\n";
    return 0;
}
