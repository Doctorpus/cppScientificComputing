// test_testkit.cpp - the test kit tests itself (dogfooding)
#include "testkit.hpp"
#include <cmath>
#include <limits>
#include <random>
#include <string>
#include <vector>

static double f(double x) { return x * x * x * x; }
static double quadErr(const char* kind, int n) {
    if (std::string(kind) == "simpson") n += n % 2;
    double dx = 1.0 / n, s = 0;
    if (kind[0] == 'l')      for (int i = 0; i < n; ++i) s += f(i * dx) * dx;
    else if (kind[0] == 't') for (int i = 0; i < n; ++i) s += (f(i * dx) + f((i + 1) * dx)) * dx / 2;
    else                     for (int i = 0; i < n; i += 2) {
        double a = i * dx, m = (i + 1) * dx, b = (i + 2) * dx;
        s += (f(a) + 4 * f(m) + f(b)) * dx / 3;
    }
    return std::abs(s - 1.0 / 5.0);
}

int main() {
    using namespace tst;

    // ---- ULP primitive ----
    CHECK(ulpDiff(1.0, 1.0) == 0);
    CHECK(ulpDiff(1.0, 1.0 + 0x1p-52) == 1);              // adjacent doubles
    CHECK(ulpDiff(0.1 + 0.2, 0.3) == 1);                  // the classic case
    CHECK(ulpDiff(std::nan(""), 0.5) == INT64_MAX);       // NaN is unorderable (sentinel)
    CHECK(ulpDiff(-0.0, 0.0) == 0);                       // zeros compare equal
    CHECK(ulpDiff(-5.0, -(5.0 + 0x1p-49)) == 2);          // same-sign negatives
    CHECK_NEAR(0.1 + 0.2, 0.3, 1);                        // CHECK_NEAR passes at 1 ulp

    // ---- Richardson oracle recovers the theoretical order ----
    CHECK(std::abs(observedOrder([](int k) { return quadErr("left",   6 << k); }, 6) - 1.0) < 0.1);
    CHECK(std::abs(observedOrder([](int k) { return quadErr("trapz",  6 << k); }, 6) - 2.0) < 0.05);
    CHECK(std::abs(observedOrder([](int k) { return quadErr("simpson", 6 << k); }, 6) - 4.0) < 0.3);

    // ---- property runner: finds and shrinks a real failure ----
    std::mt19937_64 rng(42);
    Gen g = [&rng](std::mt19937_64& r) {
        std::uniform_real_distribution<double> u(-1e16, 1e16);
        return u(r);
    };
    Prop assoc = [](const std::vector<double>& xs) {
        return (xs[0] + xs[1]) + xs[2] == xs[0] + (xs[1] + xs[2]);
    };
    auto pr = propTest(assoc, { g, g, g }, { shrinkFloat, shrinkFloat, shrinkFloat }, 300, 42);
    CHECK(!pr.passed);                                    // failure found
    CHECK(pr.shrunk[0] < pr.sample[0] / 10);              // shrunk >= 10x smaller
    CHECK(!assoc(pr.shrunk));                             // failure PRESERVED at minimum
    CHECK(assoc({ 0, pr.shrunk[1], pr.shrunk[2] }));      // a=0 restores associativity

    // determinism: same seed -> identical counterexample path
    auto pr2 = propTest(assoc, { g, g, g }, { shrinkFloat, shrinkFloat, shrinkFloat }, 300, 42);
    CHECK(pr2.shrunk == pr.shrunk);

    // a TRUE property must pass
    auto ok = propTest([](const std::vector<double>& xs) { return xs[0] + 0 == xs[0]; },
                       { g }, { shrinkFloat }, 300, 13);
    CHECK(ok.passed);

    // ---- NaN hunter ----
    std::vector<double> trace = { 1.0, 2.0, std::nan(""), 4.0, 5.0 };
    CHECK(nanHunter(trace) == 2);                         // first non-finite index
    CHECK(nanHunter({ 1.0, 2.0, 3.0 }) == -1);            // clean trace

    // ---- failure bisection (monotone predicate) ----
    int nmin = bisectFailure([](int n) { return quadErr("trapz", n) <= 1e-8; }, 1, 16384);
    CHECK(quadErr("trapz", nmin) <= 1e-8);
    CHECK(quadErr("trapz", nmin - 1) > 1e-8);             // nmin is MINIMAL

    // ---- roundtrip oracle ----
    auto rt = roundTrip([](double x) { return std::log(x); },
                        [](double x) { return std::exp(x); },
                        { 0.1, 1.0, 2.0, 3.7, 1e-12 });
    CHECK(rt.maxErr < 1e-15);                             // exp o log == id to machine eps

    return report("test_26-testkit");
}
