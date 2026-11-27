// main.cpp - Unit 27 demo: field wisdom, made executable
#include "wisdom.hpp"
#include <cstdio>
#include <vector>

int main() {
    std::printf("=== Unit 27: field wisdom — what textbooks never teach ===\n\n");

    // LAW 1: summation hygiene — the classic 1e16-absorbs-the-ones array
    std::vector<double> classic = { 1e16, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, -1e16 };
    std::printf("[sum]  classic [1e16, 1 x10, -1e16]: naive=%.1f  kahan=%.1f  (truth 10)\n",
                wis::naiveSum(classic), wis::kahanSum(classic));
    // error growth: 1e8 accumulator swallowing n tiny coupons
    for (int n : { 100, 1000000 }) {
        std::vector<double> a = { 1e8 };
        for (int i = 0; i < n; ++i) a.push_back(1e-8);
        double exact = 1e8 + n * 1e-8;
        std::printf("[sum]  n=%d: naive rel err %.2e   kahan rel err %.2e\n", n,
                    std::abs(wis::naiveSum(a) - exact) / exact,
                    std::abs(wis::kahanSum(a) - exact) / exact);
    }

    // LAW: benchmark harness — warmup, median, min
    auto bb = wis::bench([] { double s = 0; for (int i = 0; i < 100000; ++i) s += 1e-8; return s; },
                         25, 3);
    std::printf("[bench] median=%.1fus min=%.1fus mean=%.1fus max=%.1fus  (report the median)\n",
                bb.median, bb.min, bb.mean, bb.max);

    // LAW: tolerance triage — 2 ulps at 1e12 breaks absolute, not relative
    double a = 1e12 + 0x1p-13 * 2;                     // exactly 2 ulps above 1e12
    auto v = wis::tolVerdict(a, 1e12, 1e-9, 1e-15);
    std::printf("[tol]  2 ulps at 1e12: diff=%.2e absOK=%d relOK=%d ulps=%.0f\n",
                v.diff, v.absOK, v.relOK, v.ulps);
    auto v2 = wis::tolVerdict(1e-300, 1e-300 + 1e-310, 1e-9, 1e-15);
    std::printf("[tol]  tiny scale: diff=%.2e absOK=%d (trivially!) relOK=%d ulps=%.0f\n",
                v2.diff, v2.absOK, v2.relOK, v2.ulps);

    // LAW: determinism — the failure report carries its repro recipe
    auto lr = wis::loggedRun([](std::mt19937_64& r) {
        std::normal_distribution<double> g(0.0, 1.0);
        return g(r);
    }, 18347, "overnight-batch");
    std::printf("[repro] %s\n", lr.repr.c_str());

    // LAW: sentinel guard band
    wis::GuardedBuffer buf(8);
    for (size_t i = 0; i < buf.n; ++i) buf.core[i] = double(i);
    std::printf("[guard] clean writes -> overrun=%d\n", buf.overrun() ? 1 : 0);
    buf.core[8] = 42.0;                                 // off-by-one write
    std::printf("[guard] core[8] write -> overrun=%d  (caught locally, not in heap 3 allocs away)\n",
                buf.overrun() ? 1 : 0);

    // LAW: cache invalidation — a coarse key serves stale data silently
    wis::Memo<std::string, double> bad, good;
    auto price = [](double spot, double rate, double tenor) {
        return spot * std::exp(-rate * tenor);
    };
    double b1 = bad.get("quote", [&] { return price(100, 0.02, 1); });
    double b2 = bad.get("quote", [&] { return price(200, 0.05, 2); });   // stale hit!
    std::printf("[cache] coarse key:  b1=%.4f  b2=%.4f  (STALE — b2 should be %.4f)\n",
                b1, b2, price(200, 0.05, 2));
    double g1 = good.get("A|1", [&] { return price(100, 0.02, 1); });
    double g2 = good.get("B|2", [&] { return price(200, 0.05, 2); });
    std::printf("[cache] keyed by identity: g1=%.4f  g2=%.4f\n", g1, g2);
    return 0;
}
