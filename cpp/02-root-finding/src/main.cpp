// main.cpp — demo driver for Unit 02
#include "blackscholes.hpp"
#include "roots.hpp"
#include <iostream>
#include <iomanip>

int main() {
    std::cout << std::setprecision(12);
    bs::Params p{100.0, 105.0, 0.05, 0.5};     // S, K, r, T

    std::cout << "call(S=100, K=105, r=5%, T=0.5y)\n";
    for (double s : {0.20, 0.30, 0.40})
        std::cout << "  BS price @ sigma=" << s << " -> " << bs::call_price(p, s) << '\n';

    const double mkt = 12.50;
    std::cout << "\nsolving implied vol for mkt price " << mkt << '\n';

    auto f  = [&](double s) { return bs::call_price(p, s) - mkt; };
    auto df = [&](double s) { return bs::vega(p, s); };

    double s1 = roots::bisection(f, 1e-6, 10.0);
    double s2 = roots::newton(f, df, 0.2, 1e-6, 10.0);
    double s3 = roots::secant(f, 0.1, 0.5);
    std::cout << "  bisection: sigma = " << s1 << '\n'
              << "  newton:    sigma = " << s2 << '\n'
              << "  secant:    sigma = " << s3 << '\n'
              << "  check: BS(" << s2 << ") = " << bs::call_price(p, s2) << '\n';

    // Newton failure mode: start outside the bracket on a flat region
    std::cout << "\nrobustness check: newton from sigma=0.001 (vega ~ 0)\n"
              << "  -> " << roots::newton(f, df, 0.001, 1e-6, 10.0)
              << "   (safeguard rescued it; naive newton would diverge)\n";
    return 0;
}
