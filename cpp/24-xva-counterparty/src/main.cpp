#include <xva.hpp>
#include <iostream>

int main() {
    const auto ex = simulate(20000, 20, 5.0, 0.03, 0.3, 0.03, 0.015, 0.035);
    std::cout << 1 << cva(ex, 0.4, 0.02, 0.03) << 1 << ex.pfe[10] << 1 << ex.ee[10] << std::endl;
    return 0;
}