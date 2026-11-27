// main.cpp — Expert capstone demo (Unit 15)
// Build:   cmake -B build -DCMAKE_BUILD_TYPE=Release && cmake --build build
// Run:     ./build/capstone_demo
#include "heston.hpp"
#include "lsmc.hpp"
#include "calibrate.hpp"
#include <iostream>
#include <iomanip>
#include <vector>
#include <random>
#include <chrono>

int main() {
    using namespace cap;
    std::cout << std::fixed << std::setprecision(4);

    const double S0 = 100.0, r = 0.02, q = 0.0, T = 1.0;
    const HestonParams truth{ 0.0175, 1.5768, 0.0398, 0.5751, -0.5711 };

    // ------------------------------------------------------- 1. CF pricing ---
    std::cout << "=== 1. Heston prices by Fourier inversion (Simpson, 20k pts) ===\n";
    for (double K : { 80.0, 90.0, 100.0, 110.0, 120.0 })
        std::cout << "  K = " << K
                  << "  call = " << heston_call(S0, K, r, q, T, truth)
                  << "  put  = " << heston_put(S0, K, r, q, T, truth)
                  << "  parity-gap = " << heston_call(S0, K, r, q, T, truth)
                                       - heston_put(S0, K, r, q, T, truth)
                                       - (S0 - K * std::exp(-r * T)) << "\n";

    // ---------------------------------------------- 2. Synthetic smile -------
    // "Market" = Heston prices from truth, inverted to IVs, plus small noise.
    std::vector<MarketQuote> mkt;
    std::vector<double> target_iv;
    {
        std::mt19937_64 rng(42);
        std::normal_distribution<double> noise(0.0, 0.0015);   // 15 vol bp
        for (double m : { 0.85, 0.90, 0.95, 1.00, 1.05, 1.10, 1.15 }) {
            const double K = m * S0;
            const double price = heston_call(S0, K, r, q, T, truth, 20000);
            const double iv = implied_vol(S0, K, r, q, T, price) + noise(rng);
            mkt.push_back({ K, iv });
            target_iv.push_back(iv);
        }
    }

    // --------------------------------------------------- 3. LM calibration ---
    std::cout << "\n=== 2. Levenberg-Marquardt calibration to the smile ===\n";
    const double atm_iv = target_iv[3];
    HestonParams start{ atm_iv * atm_iv, 3.0, 0.10, 1.0, 0.0 };   // deliberately far
    const auto t0 = std::chrono::steady_clock::now();
    const CalibResult fit = calibrate_heston(S0, r, q, T, mkt, target_iv, start);
    const auto t1 = std::chrono::steady_clock::now();

    std::cout << "  param       truth    start    fitted\n";
    auto row = [&](const char* name, double tv, double sv, double fv) {
        std::cout << "  " << name << std::setw(9) << tv << " "
                  << std::setw(9) << sv << " " << std::setw(9) << fv << "\n";
    };
    row("kappa", truth.kappa, start.kappa, fit.params.kappa);
    row("theta", truth.theta, start.theta, fit.params.theta);
    row("sigma", truth.sigma, start.sigma, fit.params.sigma);
    row("rho  ", truth.rho,   start.rho,   fit.params.rho);
    std::cout << "  SSE = " << fit.sse << "  after " << fit.iterations
              << " iterations, "
              << std::chrono::duration_cast<std::chrono::milliseconds>(t1 - t0).count()
              << " ms\n";
    const auto fitted = model_ivs(S0, r, q, T, fit.params, mkt);
    for (size_t i = 0; i < mkt.size(); ++i)
        std::cout << "    K=" << mkt[i].K << "  market " << mkt[i].iv
                  << "  model " << fitted[i] << "\n";

    // ------------------------------------- 4. LSMC American put vs CRR tree --
    std::cout << "\n=== 3. Longstaff-Schwartz American put vs CRR binomial ===\n";
    {
        const double K = 100.0, vol = 0.20;
        const auto lsmc = american_put_lsmc(S0, K, r, vol, T, 50, 200000, 7);
        const double crr = american_put_crr(S0, K, r, vol, T, 2000);
        const double euro = european_put_crr(S0, K, r, vol, T, 2000);
        std::cout << "  LSMC american   = " << lsmc.price
                  << "  (MC stderr " << lsmc.stderr << ")\n"
                  << "  CRR  american   = " << crr << "  (2000 steps)\n"
                  << "  CRR  european   = " << euro << "\n"
                  << "  early-exercise premium = " << crr - euro << "\n"
                  << "  LSMC vs CRR error = " << lsmc.price - crr << "\n";
    }
    std::cout << "\nDone.\n";
    return 0;
}
