// main.cpp — demo driver for Unit 05
#include "splines.hpp"
#include <iostream>
#include <iomanip>
#include <cmath>

using namespace curve;

int main() {
    std::cout << std::setprecision(4);

    // --- yield curve demo ---
    std::vector<double> yr  = {0.25, 0.5, 1.0, 2.0, 3.0, 5.0, 7.0, 10.0};
    std::vector<double> yld = {4.80, 4.72, 4.55, 4.31, 4.18, 4.05, 4.02, 4.01};

    CubicSpline curve(yr, yld);
    std::cout << "quotes (year, yield):";
    for (std::size_t i = 0; i < yr.size(); ++i)
        std::cout << "  " << yr[i] << ':' << yld[i];
    std::cout << "\nnatural cubic spline @ 4.5y : " << curve(4.5) << "%\n";
    std::cout << "  slope (instantaneous fwd) @ 4.5y : " << curve.derivative(4.5) << " %/yr\n\n";

    // --- Runge phenomenon demo ---
    auto runge = [](double x) { return 1.0 / (1.0 + 25.0 * x * x); };
    const int deg = 16;
    std::vector<double> uni;
    for (int i = 0; i < deg; ++i) uni.push_back(-1.0 + 2.0 * i / (deg - 1));
    std::vector<double> uniY;
    for (double x : uni) uniY.push_back(runge(x));
    std::vector<double> cheb = chebyshev_nodes(deg);
    std::vector<double> chebY;
    for (double x : cheb) chebY.push_back(runge(x));

    double maxErrU = 0.0, maxErrC = 0.0;
    for (int i = 0; i <= 400; ++i) {
        double t = -1.0 + 2.0 * i / 400.0;
        maxErrU = std::max(maxErrU, std::fabs(lagrange(uni, uniY, t) - runge(t)));
        maxErrC = std::max(maxErrC, std::fabs(lagrange(cheb, chebY, t) - runge(t)));
    }
    std::cout << "Runge demo, degree-" << deg - 1 << " Lagrange:\n"
              << "  max error, uniform nodes   = " << maxErrU << "   <- explosion\n"
              << "  max error, Chebyshev nodes = " << maxErrC << "   <- tame\n";
    return 0;
}
