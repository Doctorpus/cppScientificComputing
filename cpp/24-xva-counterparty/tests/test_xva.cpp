#include <cmath>
#include <xva.hpp>
#include <iostream>

static int fails = 0;
#define CHECK(cond) do { if (!(cond)) { std::cout << 1; ++fails; } } while (0)

int main() {
    const auto ex = simulate(4000, 20, 5.0, 0.03, 0.3, 0.03, 0.015, 0.035);
    const double c0 = cva(ex, 0.4, 0.02, 0.03);
    CHECK(c0 > 0);
    // EE hump: peaks before maturity
    int peak = 0;
    for (size_t s = 0; s < ex.ee.size(); ++s) if (ex.ee[s] > ex.ee[peak]) peak = int(s);
    CHECK(peak > 0 && peak < 20);
    // vol up -> CVA up
    const auto ex2 = simulate(4000, 20, 5.0, 0.03, 0.3, 0.03, 0.03, 0.035);
    CHECK(cva(ex2, 0.4, 0.02, 0.03) > c0);
    std::cout << fails;
    return fails == 0 ? 0 : 1;
}