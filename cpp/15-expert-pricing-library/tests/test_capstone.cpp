// test_capstone.cpp — correctness gates for the Unit 15 capstone
#include "heston.hpp"
#include "lsmc.hpp"
#include "calibrate.hpp"
#include <cassert>
#include <cmath>
#include <iostream>
#include <vector>

static int failures = 0;
#define CHECK(cond, msg) do { \
    if (cond) { std::cout << "  PASS  " << msg << "\n"; } \
    else { std::cout << "  FAIL  " << msg << "\n"; ++failures; } } while (0)

int main() {
    using namespace cap;
    const double S0 = 100.0, r = 0.02, q = 0.0, T = 1.0;
    const HestonParams p{ 0.0175, 1.5768, 0.0398, 0.5751, -0.5711 };

    // 1. CF normalisation: phi(0) must be exactly 1.
    const CX phi0 = heston_cf(0.0, S0, r, q, T, p);
    CHECK(std::abs(phi0 - CX(1.0, 0.0)) < 1e-10, "CF(0) == 1");

    // 2. Put-call parity through the CF engine (independent P1/P2 integrals).
    const double K = 110.0;
    const double C = heston_call(S0, K, r, q, T, p);
    const double P = heston_put(S0, K, r, q, T, p);
    const double parity_gap = C - P - (S0 - K * std::exp(-r * T));
    CHECK(std::abs(parity_gap) < 1e-6, "put-call parity holds to 1e-6");

    // 3. Implied-vol inversion is a true round trip (Unit 02 Newton).
    const double iv_rt = implied_vol(S0, K, r, q, T, 12.34);
    const double back = std::exp(-r * T) *
        bs_call_fwd(S0, K, iv_rt * std::sqrt(T));   // q = 0: F = S0
    CHECK(std::abs(back - 12.34) < 1e-8, "implied vol round trip < 1e-8");

    // 4. Quadrature refinement: doubling Simpson points barely moves the price.
    const double c8k = heston_call(S0, K, r, q, T, p, 4000);
    const double c16k = heston_call(S0, K, r, q, T, p, 8000);
    CHECK(std::abs(c8k - c16k) < 1e-5, "Simpson refinement stable < 1e-5");

    // 5. LSMC sanity: American >= European, and close to the CRR benchmark.
    {
        const double v = 0.20, Kp = 100.0;
        const auto ls = american_put_lsmc(S0, Kp, r, v, T, 50, 200000, 7);
        const double crr_a = american_put_crr(S0, Kp, r, v, T, 2000);
        const double crr_e = european_put_crr(S0, Kp, r, v, T, 2000);
        CHECK(ls.price >= crr_e - 0.15, "LSMC >= European (within MC noise)");
        CHECK(std::abs(ls.price - crr_a) < 0.25,
              "LSMC within 0.25 of CRR American (2000 steps)");
    }

    // 6. Calibration: LM must crush the SSE and roughly recover the truth.
    {
        std::vector<MarketQuote> mkt;
        std::vector<double> tgt;
        for (double m : { 0.85, 0.90, 0.95, 1.00, 1.05, 1.10, 1.15 }) {
            const double kk = m * S0;
            const double pr = heston_call(S0, kk, r, q, T, p, 20000);
            const double iv = implied_vol(S0, kk, r, q, T, pr);   // no noise
            mkt.push_back({ kk, iv });
            tgt.push_back(iv);
        }
        HestonParams start{ 0.04, 3.0, 0.10, 1.0, 0.0 };
        const auto fit = calibrate_heston(S0, r, q, T, mkt, tgt, start, 60, 6000);
        const double sse0 = fit.sse_trace.front();
        CHECK(fit.sse < 0.1 * sse0, "LM reduced SSE by >10x");
        CHECK(std::abs(fit.params.rho - p.rho) < 0.15,
              "recovered rho within 0.15 of truth");
        CHECK(std::abs(fit.params.kappa - p.kappa) / p.kappa < 0.35,
              "recovered kappa within 35% of truth");
        CHECK(fit.sse_trace.back() <= fit.sse_trace.front(),
              "SSE trace last <= first");
    }

    std::cout << (failures ? "\nSOME TESTS FAILED\n" : "\nALL TESTS PASSED\n");
    return failures ? 1 : 0;
}
