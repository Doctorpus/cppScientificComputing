// main.cpp - Unit 26 demo: a professional test kit for numerical software
#include "testkit.hpp"
#include <cstdio>
#include <string>
#include <vector>

// ---- subject under test: composite quadrature on x^4 over [0,1] ----
static double f(double x) { return x * x * x * x; }
static const double I_EXACT = 1.0 / 5.0;

static double quadErr(const char* kind, int n) {
    if (std::string(kind) == "simpson") n += n % 2;   // needs even panels
    double dx = 1.0 / n, s = 0;
    if (kind[0] == 'l')        for (int i = 0; i < n; ++i) s += f(i * dx) * dx;
    else if (kind[0] == 't')   for (int i = 0; i < n; ++i) s += (f(i * dx) + f((i + 1) * dx)) * dx / 2;
    else                       for (int i = 0; i < n; i += 2) {
        double a = i * dx, m = (i + 1) * dx, b = (i + 2) * dx;
        s += (f(a) + 4 * f(m) + f(b)) * dx / 3;
    }
    return std::abs(s - I_EXACT);
}

int main() {
    std::printf("=== Unit 26: testing & debugging numerical software ===\n\n");

    // 1. ULP comparison: absolute tolerances break across scales
    std::printf("[ulp] 1 vs next(1)            -> %lld ulps\n",
                (long long)tst::ulpDiff(1.0, 1.0 + 0x1p-52));
    std::printf("[ulp] 0.1+0.2 vs 0.3          -> %lld ulps\n",
                (long long)tst::ulpDiff(0.1 + 0.2, 0.3));
    std::printf("[ulp] NaN vs NaN              -> %lld (sentinel)\n\n",
                (long long)tst::ulpDiff(std::nan(""), std::nan("")));

    // 2. Richardson oracle: fitted order identifies the rule
    std::printf("[order] left    p = %.3f  (theory 1)\n", tst::observedOrder([](int k){ return quadErr("left",   6 << k); }, 6));
    std::printf("[order] trapz   p = %.3f  (theory 2)\n", tst::observedOrder([](int k){ return quadErr("trapz",  6 << k); }, 6));
    std::printf("[order] simpson p = %.3f  (theory 4)\n\n", tst::observedOrder([](int k){ return quadErr("simpson", 6 << k); }, 6));

    // 3. property-based test: float addition is NOT associative
    std::mt19937_64 rng(42);
    tst::Gen g = [&rng](std::mt19937_64& r) {
        std::uniform_real_distribution<double> u(-1e16, 1e16);
        return u(r);
    };
    tst::Prop assoc = [](const std::vector<double>& xs) {
        return (xs[0] + xs[1]) + xs[2] == xs[0] + (xs[1] + xs[2]);
    };
    auto pr = tst::propTest(assoc, {g, g, g},
                            {tst::shrinkFloat, tst::shrinkFloat, tst::shrinkFloat},
                            300, 42);
    std::printf("[prop] (a+b)+c == a+(b+c): %s\n", pr.passed ? "PASSED" : "FAILED");
    if (!pr.passed)
        std::printf("       sample a = %.6g -> shrunk a = %.6g (failure preserved)\n\n",
                    pr.sample[0], pr.shrunk[0]);

    // 4. NaN hunting: naive two-pass variance at n = 1
    double s1 = 100.0, s2 = 100.0 * 100.0, xbar = s1, num = s2 - 1.0 * xbar * xbar, den = 0.0;
    std::vector<double> trace = { s1, s2, xbar, num, den, num / den };
    int idx = tst::nanHunter(trace);
    std::printf("[nan]  first non-finite at trace step %d (0=sum,1=sumsq,2=mean,3=num,4=den,5=var)\n\n", idx);

    // 5. failure bisection: minimal trapz grid with err <= 1e-8
    int nmin = tst::bisectFailure([](int n) { return quadErr("trapz", n) <= 1e-8; }, 1, 16384);
    std::printf("[bisect] minimal passing trapz grid n = %d (err = %.3g)\n\n", nmin, quadErr("trapz", nmin));

    // 6. roundtrip oracle: log o exp == id to machine precision
    auto rt = tst::roundTrip([](double x) { return std::log(x); },
                             [](double x) { return std::exp(x); },
                             { 0.1, 1.0, 2.0, 3.7, 1e-12 });
    std::printf("[roundtrip] max |exp(log x) - x| = %.3g\n", rt.maxErr);
    return 0;
}
