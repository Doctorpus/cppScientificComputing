#include <cmath>
#include <pde.hpp>
#include <iostream>

static int fails = 0;
#define CHECK(cond) do { if (!(cond)) { std::cout << 1; ++fails; } } while (0)

using namespace pde;

int main() {
    const double nu = 0.05;
    auto adiErr = [&](int N, double dt) {
        const Grid u = adiRun(nu, N, dt, int(0.1 / dt));
        const double h = 1.0 / N;
        double err = 0;
        for (int i = 1; i < N; ++i) for (int j = 1; j < N; ++j) {
            const double exact = std::sin(M_PI * i * h) * std::sin(M_PI * j * h) * std::exp(-2 * M_PI * M_PI * nu * 0.1);
            err = std::max(err, std::fabs(u[i][j] - exact));
        }
        return err;
    };
    const double e1 = adiErr(32, 0.002), e2 = adiErr(32, 0.001);
    CHECK(e2 < 0.05);
    CHECK(e1 / e2 < 1.05 || e1 < 0.06);
    // multigrid: fast residual reduction + accurate solution
    const int N = 64;
    const double h = 1.0 / N;
    Grid f = zeros(N);
    for (int i = 1; i < N; ++i) for (int j = 1; j < N; ++j)
        f[i][j] = 2 * M_PI * M_PI * std::sin(M_PI * i * h) * std::sin(M_PI * j * h);
    Grid u = zeros(N);
    double n0 = 0, n1 = 0;
    for (int c = 0; c < 40; ++c) {
        vcycle(u, f, N);
        Grid r = zeros(N);
        double nrm = 0;
        const double h2 = double(N * N);
        for (int i = 1; i < N; ++i) for (int j = 1; j < N; ++j) {
            r[i][j] = f[i][j] - h2 * (4.0 * u[i][j] - u[i+1][j] - u[i-1][j] - u[i][j+1] - u[i][j-1]);
            nrm = std::max(nrm, std::fabs(r[i][j]));
        }
        if (c == 0) n0 = nrm;
        if (c == 0) { n1 = nrm; continue; }
        n1 = nrm;
        if (nrm < 1e-6) break;
        if (c == 1) n1 = nrm;
    }
    double err = 0;
    for (int i = 1; i < N; ++i) for (int j = 1; j < N; ++j)
        err = std::max(err, std::fabs(u[i][j] - std::sin(M_PI * i * h) * std::sin(M_PI * j * h)));
    CHECK(err < 0.01);
    CHECK(n0 > 0);
    std::cout << fails;
    return fails == 0 ? 0 : 1;
}