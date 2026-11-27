#include <pde.hpp>
#include <iostream>
#include <cmath>
#include <vector>

using namespace pde;

int main() {
    const Grid u = adiRun(0.05, 32, 0.001, 100);
    std::cout << 1 << u[16][16] << std::endl;
    const int N = 64;
    const double h = 1.0 / N;
    Grid f = zeros(N);
    for (int i = 1; i < N; ++i) for (int j = 1; j < N; ++j)
        f[i][j] = 2 * M_PI * M_PI * std::sin(M_PI * i * h) * std::sin(M_PI * j * h);
    Grid sol = zeros(N);
    vcycle(sol, f, N);
    std::cout << 1 << sol[32][32] << std::endl;
    return 0;
}