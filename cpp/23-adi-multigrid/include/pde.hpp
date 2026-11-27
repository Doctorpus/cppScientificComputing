#pragma once
// pde.hpp - factorized-CN ADI for 2D heat + geometric multigrid V-cycle
#include <cmath>
#include <vector>
#include <algorithm>

namespace pde {

using Grid = std::vector<std::vector<double>>;
inline Grid zeros(int N) { return Grid(N + 1, std::vector<double>(N + 1, 0.0)); }

inline void thomas(std::vector<double> a, std::vector<double> b, std::vector<double> c,
                   std::vector<double> d, std::vector<double>& x) {
    const int n = (int)b.size(); std::vector<double> cp(n), dp(n);
    cp[0] = c[0] / b[0]; dp[0] = d[0] / b[0];
    for (int i = 1; i < n; ++i) {
        const double m = b[i] - a[i] * cp[i - 1];
        cp[i] = c[i] / m; dp[i] = (d[i] - a[i] * dp[i - 1]) / m;
    }
    x[n - 1] = dp[n - 1];
    for (int i = n - 2; i >= 0; --i) x[i] = dp[i] - cp[i] * x[i + 1];
}

// factorized Crank-Nicolson ADI for u_t = nu (u_xx + u_yy), Dirichlet 0
inline Grid adiRun(double nu, int N, double dt, int nsteps) {
    const double h = 1.0 / N, r = nu * dt / (2.0 * h * h);   // dt/2 factors: order 2
    Grid u = zeros(N);
    for (int i = 1; i < N; ++i) for (int j = 1; j < N; ++j) {
        const double x = i * h, y = j * h;
        u[i][j] = std::sin(M_PI * x) * std::sin(M_PI * y);
    }
    const int M = N - 1;
    Grid Y1 = zeros(N), out = zeros(N);
    for (int s = 0; s < nsteps; ++s) {
        for (int j = 1; j <= M; ++j) {
            std::vector<double> a(M, -r), b(M, 1.0 + 2.0 * r), c(M, -r), d(M), x(M);
            for (int i = 1; i <= M; ++i) {
                const double LxU = r * (u[i+1][j] - 2.0 * u[i][j] + u[i-1][j]);
                const double LyU = r * (u[i][j+1] - 2.0 * u[i][j] + u[i][j-1]);
                d[i - 1] = u[i][j] + LxU + LyU;
            }
            thomas(a, b, c, d, x);
            for (int i = 1; i <= M; ++i) Y1[i][j] = x[i - 1];
        }
        for (int i = 1; i <= M; ++i) {
            std::vector<double> a(M, -r), b(M, 1.0 + 2.0 * r), c(M, -r), d(M), x(M);
            for (int j = 1; j <= M; ++j) d[j - 1] = Y1[i][j];
            thomas(a, b, c, d, x);
            for (int j = 1; j <= M; ++j) out[i][j] = x[j - 1];
        }
        u = out;
    }
    return u;
}

inline void gaussSeidel(Grid& u, const Grid& f, int N, int sweeps) {
    const double h2 = 1.0 / double(N * N);
    for (int s = 0; s < sweeps; ++s)
        for (int i = 1; i < N; ++i)
            for (int j = 1; j < N; ++j)
                u[i][j] = 0.25 * (u[i+1][j] + u[i-1][j] + u[i][j+1] + u[i][j-1] + h2 * f[i][j]);
}

inline Grid restrictFW(const Grid& r, int N) {
    Grid out = zeros(N / 2);
    for (int i = 1; i < N / 2; ++i)
        for (int j = 1; j < N / 2; ++j) {
            const int I = 2 * i, J = 2 * j;
            out[i][j] = (4.0 * r[I][J] + 2.0 * (r[I+1][J] + r[I-1][J] + r[I][J+1] + r[I][J-1])
                + r[I+1][J+1] + r[I+1][J-1] + r[I-1][J+1] + r[I-1][J-1]) / 16.0;
        }
    return out;
}

inline Grid prolongBilinear(const Grid& e, int N) {
    Grid u = zeros(N);
    for (int i = 1; i < N; ++i)
        for (int j = 1; j < N; ++j) {
            if (i % 2 == 0 && j % 2 == 0) u[i][j] = e[i/2][j/2];
            else if (i % 2 == 0) u[i][j] = 0.5 * (e[i/2][(j-1)/2] + e[i/2][(j+1)/2]);
            else if (j % 2 == 0) u[i][j] = 0.5 * (e[(i-1)/2][j/2] + e[(i+1)/2][j/2]);
            else u[i][j] = 0.25 * (e[(i-1)/2][(j-1)/2] + e[(i-1)/2][(j+1)/2]
                                 + e[(i+1)/2][(j-1)/2] + e[(i+1)/2][(j+1)/2]);
        }
    return u;
}

inline void vcycle(Grid& u, const Grid& f, int N) {
    gaussSeidel(u, f, N, 2);
    Grid r = zeros(N);
    const double h2 = double(N * N);
    for (int i = 1; i < N; ++i)
        for (int j = 1; j < N; ++j)
            r[i][j] = f[i][j] - h2 * (4.0 * u[i][j] - u[i+1][j] - u[i-1][j] - u[i][j+1] - u[i][j-1]);
    if (N > 8) {
        Grid cf = restrictFW(r, N);
        Grid cu = zeros(N / 2);
        vcycle(cu, cf, N / 2);
        Grid corr = prolongBilinear(cu, N);
        for (int i = 1; i < N; ++i)
            for (int j = 1; j < N; ++j) u[i][j] += corr[i][j];
    } else {
        gaussSeidel(u, f, N, 300);
    }
    gaussSeidel(u, f, N, 2);
}

} // namespace pde