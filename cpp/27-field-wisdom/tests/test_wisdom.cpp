// test_wisdom.cpp - the field laws, verified
#include "wisdom.hpp"
#include "testkit.hpp"    // CHECK / CHECK_NEAR / report from Unit 26
#include <cmath>
#include <random>
#include <vector>

int main() {
    using namespace tst;   // CHECK / CHECK_NEAR from Unit 26's testkit

    // ---- summation hygiene ----
    std::vector<double> classic = { 1e16, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, -1e16 };
    CHECK(wis::naiveSum(classic) == 0.0);                 // the ones vanish
    CHECK(wis::kahanSum(classic) == 10.0);                // Kahan recovers them

    for (int n : { 100, 10000, 1000000 }) {
        std::vector<double> a = { 1e8 };
        for (int i = 0; i < n; ++i) a.push_back(1e-8);
        double exact = 1e8 + n * 1e-8;
        CHECK(std::abs(wis::kahanSum(a) - exact) / exact < 1e-15);   // Kahan holds
        CHECK(std::abs(wis::naiveSum(a) - exact) / exact > n * 1e-17); // naive drifts
        CHECK(std::abs(wis::pairwiseSum(a) - exact) / exact < 1e-14); // pairwise OK here
    }

    // ---- benchmark harness sanity ----
    auto bb = wis::bench([] { double s = 0; for (int i = 0; i < 1000; ++i) s += 1.0; return s; }, 20, 3);
    CHECK(bb.runs == 20);
    CHECK(bb.min > 0 && bb.min <= bb.median && bb.median <= bb.max);

    // ---- tolerance triage ----
    double a = 1e12 + 0x1p-13 * 2;                        // exactly 2 ulps
    auto v = wis::tolVerdict(a, 1e12, 1e-9, 1e-15);
    CHECK(!v.absOK);                                      // absolute epsilon cries wolf
    CHECK(v.relOK && v.ulps == 2);                        // rel/ulp agree: fine
    auto v2 = wis::tolVerdict(1e-300, 1e-300 + 1e-310, 1e-9, 1e-15);
    CHECK(v2.absOK && !v2.relOK);                         // trivial pass hides 300k ulps

    // ---- determinism: logged runs replay exactly ----
    auto f = [](std::mt19937_64& r) { std::uniform_real_distribution<double> u(0.0, 1.0); return u(r); };
    auto r1 = wis::loggedRun(f, 42), r2 = wis::loggedRun(f, 42), r3 = wis::loggedRun(f, 7);
    CHECK(r1.value == r2.value);
    CHECK(r1.value != r3.value);
    CHECK(r1.repr.find("seed=42") != std::string::npos);

    // ---- sentinel guard band ----
    wis::GuardedBuffer buf(8);
    for (size_t i = 0; i < buf.n; ++i) buf.core[i] = double(i);
    CHECK(!buf.overrun());
    buf.core[8] = 42.0;                                   // off-by-one write
    CHECK(buf.overrun());                                 // caught in the band

    // ---- cache invalidation ----
    wis::Memo<std::string, double> good;
    auto price = [](double spot, double rate, double tenor) { return spot * std::exp(-rate * tenor); };
    double p1 = good.get("A|1", [&] { return price(100, 0.02, 1); });
    double p2 = good.get("B|2", [&] { return price(200, 0.05, 2); });
    CHECK(p1 != p2);
    CHECK(good.size() == 2);
    double p1b = good.get("A|1", [] { return -999.0; });  // cache hit: compute NOT called
    CHECK(p1b == p1);

    return report("test_27-wisdom");
}
