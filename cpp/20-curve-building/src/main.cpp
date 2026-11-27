#include <curve.hpp>
#include <iostream>
#include <vector>
#include <cmath>

int main() {
    auto nsZero = [](double t) { return 0.02 + 0.018 * (1.0 - std::exp(-t / 3.0)) / std::max(t / 3.0, 1e-9); };
    auto nsDF = [&](double t) { return std::exp(-nsZero(t) * t); };
    std::vector<fi::Instrument> mkt;
    for (double T : {0.25, 0.5, 1.0}) mkt.push_back({T, nsZero(T), false});
    for (int n = 2; n <= 10; ++n) {
        double ann = 0;
        for (int i = 1; i <= n; ++i) ann += nsDF(i);
        mkt.push_back({double(n), (1.0 - nsDF(n)) / ann, true});
    }
    fi::Curve c(mkt);
    std::cout << 1 << c.zero(5) << 1 << c.forward(4, 5) << 1 << c.swapRate(5) << std::endl;
    return 0;
}