#pragma once
// testkit.hpp - a professional test kit for numerical C++
// Oracles: ULP comparison, Richardson order testing, property-based
// testing with greedy shrinking, NaN hunting, failure bisection.
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstring>
#include <functional>
#include <numeric>
#include <random>
#include <vector>

namespace tst {

static int g_failed = 0, g_total = 0;

// ---- ULP comparison: the float equality primitive ----
// Map IEEE-754 bit patterns to ordered integers, count the gap.
// NaN -> INT64_MAX (NaN != NaN by fiat); -0.0 == 0.0 compares equal.
inline std::int64_t ulpDiff(double a, double b) {
    if (a == b) return 0;
    if (!std::isfinite(a) || !std::isfinite(b)) return INT64_MAX;
    std::int64_t ia, ib;
    std::memcpy(&ia, &a, 8);
    std::memcpy(&ib, &b, 8);
    // map sign-magnitude bit patterns to a monotone signed key:
    // negative doubles -> INT64_MIN - bits  (so -inf < ... < -0 == 0 < ... < +inf)
    std::int64_t ka = (ia >= 0) ? ia : (INT64_MIN - ia);
    std::int64_t kb = (ib >= 0) ? ib : (INT64_MIN - ib);
    return ka > kb ? ka - kb : kb - ka;
}

#define CHECK_NEAR(a, b, ulps) do {                                        \
    ++tst::g_total;                                                        \
    if (tst::ulpDiff((a), (b)) > static_cast<std::int64_t>(ulps)) {        \
        ++tst::g_failed;                                                   \
        std::printf("FAIL %s:%d  |%.17g - %.17g| > %d ulps\n",             \
                    __FILE__, __LINE__, double(a), double(b), int(ulps));  \
    }                                                                      \
} while (0)

#define CHECK(cond) do {                                                   \
    ++tst::g_total;                                                        \
    if (!(cond)) { ++tst::g_failed;                                        \
        std::printf("FAIL %s:%d  %s\n", __FILE__, __LINE__, #cond); }      \
} while (0)

inline int report(const char* suite) {
    std::printf("%s: %d checks, %d failed\n", suite, g_total, g_failed);
    return g_failed == 0 ? 0 : 1;
}

// ---- observed convergence order (the Richardson oracle) ----
// errAt(k) = |error| on a grid with h halved k times; regress log err on k.
// p = -slope / log(2). A correct Crank-Nicolson gives 2; a silently
// first-order factorization gives 1 — no tuned tolerance can hide that.
inline double observedOrder(const std::function<double(int)>& errAt, int levels) {
    std::vector<double> le(levels);
    for (int k = 0; k < levels; ++k) le[k] = std::log(errAt(k));
    double mk = (levels - 1) / 2.0, my = 0;
    for (double e : le) my += e;
    my /= double(levels);
    double num = 0, den = 0;
    for (int k = 0; k < levels; ++k) {
        num += (double(k) - mk) * (le[k] - my);
        den += (double(k) - mk) * (double(k) - mk);
    }
    return -(num / den) / std::log(2.0);
}

// ---- property-based testing with greedy shrinking ----
using Prop    = std::function<bool(const std::vector<double>&)>;
using Gen     = std::function<double(std::mt19937_64&)>;
using Shrink  = std::function<std::vector<double>(double)>;

inline std::vector<double> shrinkInt(double x) {
    std::vector<double> c;
    if (x > 0) c.push_back(0);
    if (x > 1) { c.push_back(std::floor(x / 2)); c.push_back(x - 1); }
    return c;
}
inline std::vector<double> shrinkFloat(double x) {
    std::vector<double> c;
    if (x != 0) { c.push_back(0); c.push_back(x / 2); }
    return c;
}

struct PropResult { bool passed; std::vector<double> sample, shrunk; };

inline PropResult propTest(const Prop& prop, const std::vector<Gen>& gens,
                           const std::vector<Shrink>& shrinks,
                           int tries, std::uint64_t seed) {
    std::mt19937_64 rng(seed);
    std::vector<double> fail;
    for (int t = 0; t < tries && fail.empty(); ++t) {
        std::vector<double> xs(gens.size());
        for (size_t i = 0; i < gens.size(); ++i) xs[i] = gens[i](rng);
        if (!prop(xs)) fail = xs;
    }
    if (fail.empty()) return { true, {}, {} };
    std::vector<double> cur = fail;
    for (int it = 0; it < 200; ++it) {
        bool improved = false;
        for (size_t i = 0; i < cur.size() && !improved; ++i)
            for (double c : shrinks[i](cur[i])) {
                auto trial = cur;
                trial[i] = c;
                if (!prop(trial)) { cur = trial; improved = true; break; }
            }
        if (!improved) break;
    }
    return { false, fail, cur };
}

// ---- NaN hunting: first non-finite index in a recorded trace ----
// One NaN poisons every downstream sum; the FIRST one is the origin.
inline int nanHunter(const std::vector<double>& trace) {
    for (size_t i = 0; i < trace.size(); ++i)
        if (!std::isfinite(trace[i])) return int(i);
    return -1;
}

// ---- failure bisection over a monotone integer predicate ----
// fails(n) monotone false->true; returns the smallest failing n.
// The same trick as git bisect, applied to the input domain.
inline int bisectFailure(const std::function<bool(int)>& fails, int lo, int hi) {
    if (fails(lo)) return lo;
    int a = lo, b = hi;
    const int maxIt = int(std::ceil(std::log2(double(hi - lo + 1)))) + 2;
    for (int i = 0; i < maxIt && b - a > 1; ++i) {
        int m = a + (b - a) / 2;
        if (fails(m)) b = m; else a = m;
    }
    return b;
}

// ---- roundtrip identity oracle ----
// encode o decode == id is a machine-checkable spec (DF->rate->DF,
// serialize->parse). The max deviation measures the precision wall.
struct RoundTrip { double maxErr = 0; double worst = 0; };
inline RoundTrip roundTrip(const std::function<double(double)>& fwd,
                           const std::function<double(double)>& inv,
                           const std::vector<double>& xs) {
    RoundTrip rt;
    for (double x : xs) {
        double err = std::abs(inv(fwd(x)) - x);
        if (err > rt.maxErr) { rt.maxErr = err; rt.worst = x; }
    }
    return rt;
}

} // namespace tst
