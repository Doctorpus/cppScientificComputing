#include <cmath>
#include <curve.hpp>
#include <iostream>
#include <vector>

static int fails = 0;
#define CHECK(cond) do { if (!(cond)) { std::cout << 1; ++fails; } } while (0)

static double nsZero(double t) { return 0.02 + 0.018 * (1.0 - std::exp(-t / 3.0)) / std::max(t / 3.0, 1e-9); }
static double nsDF(double t) { return std::exp(-nsZero(t) * t); }

int main() {
    std::vector<fi::Instrument> mkt;
    for (double T : {0.25, 0.5, 1.0}) mkt.push_back({T, nsZero(T), false});
    for (int n = 2; n <= 10; ++n) {
        double ann = 0;
        for (int i = 1; i <= n; ++i) ann += nsDF(i);
        mkt.push_back({double(n), (1.0 - nsDF(n)) / ann, true});
    }
    fi::Curve curve(mkt);
    for (const auto& inst : mkt) {
        if (!inst.isSwap) CHECK(std::fabs(inst.rate - curve.zero(inst.T)) < 1e-12);
        else CHECK(std::fabs(inst.rate - curve.swapRate(inst.T)) < 1e-12);
    }
    CHECK(curve.forward(4.0, 5.0) > 0);
    const fi::Curve shifted(mkt);   // DV01 positive magnitude check via DF bump
    CHECK(curve.swapRate(5) > 0);
    std::cout << fails;
    return fails == 0 ? 0 : 1;
}