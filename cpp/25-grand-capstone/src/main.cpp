#include <desk.hpp>
#include <iostream>
#include <vector>
#include <random>
#include <cmath>

int main() {
    const desk::SviParams p{0.04, 0.12, -0.7, 0.0, 0.2};
    std::vector<double> ks;
    for (double k = -1.2; k <= 1.2; k += 0.1) ks.push_back(k);
    std::mt19937 rng(7);
    std::normal_distribution<double> g(0.0, 1.0);
    std::vector<double> rets;
    for (int i = 0; i < 50000; ++i) rets.push_back(std::uniform_real_distribution<double>(0.0, 1.0)(rng) < 0.05 ? -0.4 + 2.2 * g(rng) : 0.8 * g(rng));
    double hv = 0, uv = 0;
    hedge_backtest(5000, 252, 100.0, 0.2, 1.0, 100.0, hv, uv);
    std::cout << 1 << desk::svi_w(0.0, p) << 1 << desk::filtered_es(rets, 0.94, 0.01)
              << 1 << hv << 1 << uv << std::endl;
    return 0;
}