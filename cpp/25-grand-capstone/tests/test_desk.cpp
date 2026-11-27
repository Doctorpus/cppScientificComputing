#include <cmath>
#include <desk.hpp>
#include <iostream>
#include <vector>
#include <random>

static int fails = 0;
#define CHECK(cond) do { if (!(cond)) { std::cout << 1; ++fails; } } while (0)

int main() {
    const desk::SviParams p{0.04, 0.12, -0.7, 0.0, 0.2};
    std::vector<double> ks;
    for (double k = -1.2; k <= 1.2; k += 0.1) ks.push_back(k);
    CHECK(no_butterfly_arbitrage(p, ks));
    const desk::SviParams bad{-0.10, 0.30, -0.95, 0.0, 0.1};
    CHECK(!no_butterfly_arbitrage(bad, ks));
    // AD bond DV01 vs analytic
    const std::vector<std::pair<double,double>> cash{{3, 0.5}, {3, 1.0}, {103, 1.5}};
    const double dv = bond_dv01_ad(0.03, cash);
    double analytic = 0;
    for (auto& [c, t] : cash) analytic -= t * c * std::exp(-0.03 * t);
    CHECK(std::fabs(dv - analytic) < 1e-10);
    // ES more extreme than VaR in the loss tail
    std::mt19937 rng(7);
    std::normal_distribution<double> g(0.0, 1.0);
    std::vector<double> rets;
    for (int i = 0; i < 20000; ++i) rets.push_back(std::uniform_real_distribution<double>(0.0, 1.0)(rng) < 0.05 ? -0.4 + 2.2 * g(rng) : 0.8 * g(rng));
    const double es = filtered_es(rets, 0.94, 0.01);
    CHECK(es < -0.5);   // losses-as-negative: tail average beyond the 1% quantile
    double hv = 0, uv = 0;
    hedge_backtest(2000, 252, 100.0, 0.2, 1.0, 100.0, hv, uv);
    CHECK(hv < 0.01 * uv);
    std::cout << fails;
    return fails == 0 ? 0 : 1;
}