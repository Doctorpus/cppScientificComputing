#pragma once
// curve.hpp - sequential bootstrap with log-linear DF interpolation
#include <vector>
#include <cmath>
#include <algorithm>
#include <stdexcept>

namespace fi {

struct Instrument { double T; double rate; bool isSwap; int freq = 1; };

class Curve {
public:
    explicit Curve(const std::vector<Instrument>& mkt) { bootstrap(mkt); }

    double df(double t) const {                 // log-linear in DF
        auto it = std::upper_bound(pts_.begin(), pts_.end(), t,
            [](double v, const Pt& p) { return v < p.T; });
        if (it == pts_.end()) --it;
        if (it == pts_.begin()) return std::exp(-it->df2zero() * t);  // flat-zero extrapolation
        const Pt& b = *it; const Pt& a = *(it - 1);
        const double w = (t - a.T) / (b.T - a.T);
        return std::exp((1.0 - w) * std::log(a.df) + w * std::log(b.df));
    }
    double zero(double t) const { return -std::log(df(t)) / t; }
    double forward(double t1, double t2) const { return df(t1) / df(t2) - 1.0; }
    double swapRate(double n) const {
        double ann = 0;
        for (int i = 1; i <= (int)n; ++i) ann += df(double(i));
        return (1.0 - df(n)) / ann;
    }

private:
    struct Pt { double T, df; };
    std::vector<Pt> pts_ { {0.0, 1.0} };
    void bootstrap(const std::vector<Instrument>& mkt) {
        for (const auto& inst : mkt) {
            if (!inst.isSwap) {
                pts_.push_back({inst.T, std::exp(-inst.rate * inst.T)});
            } else {
                const int n = (int)inst.T;
                double ann = 0;
                for (int i = 1; i < n; ++i) ann += df(double(i));   // solved pillars only
                pts_.push_back({inst.T, (1.0 - inst.rate * ann) / (1.0 + inst.rate)});
            }
        }
    }
};

} // namespace fi