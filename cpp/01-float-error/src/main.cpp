// main.cpp — demo driver for Unit 01
#include "kahan.hpp"

int main() {
    std::cout << std::setprecision(9);
    std::cout << "machine epsilon  float       = " << fp::machine_epsilon<float>() << '\n'
              << "machine epsilon  double      = " << fp::machine_epsilon<double>() << '\n'
              << "machine epsilon  long double = " << fp::machine_epsilon<long double>() << "\n\n";

    // Absorption: small numbers vanish next to large ones.
    double big = 1.0e9;
    double fee = 1.0e-4;
    std::cout << "fl(1e9 + 1e-4) = " << (big + fee) << "   (the $0.0001 fee vanished!)\n\n";

    // Catastrophic cancellation: (x + a) - x loses a's digits.
    double x = 1.0, a = 1.0e-8;
    std::cout << "fl(fl(1 + 1e-8) - 1) = " << ((x + a) - x)
              << "   exact: 1e-08   (only ~8 of 16 digits survive)\n\n";

    fp::pnl_experiment();
    return 0;
}
