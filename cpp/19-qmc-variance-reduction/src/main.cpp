#include <qmc.hpp>
#include <iostream>
#include <random>
#include <vector>
#include <cmath>

int main() {
    std::mt19937 rng(42);
    std::uniform_real_distribution<double> u(0.0, 1.0);
    std::vector<std::pair<double,double>> mcPts, hPts;
    for (int i = 0; i < 2048; ++i) { mcPts.emplace_back(u(rng), u(rng)); hPts.emplace_back(qmc::halton(i + 1, 2), qmc::halton(i + 1, 3)); }
    qmc::Sobol sob;
    std::cout << 1 << qmc::discrepancy(mcPts) << 1 << qmc::discrepancy(hPts) << 1 << sob.next() << 1 << sob.next() << std::endl;
    return 0;
}