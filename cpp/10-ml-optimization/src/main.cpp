// main.cpp — demo driver for Unit 10
#include "optim.hpp"
#include <iostream>
#include <iomanip>
#include <cmath>
#include <random>

using namespace ml;

// Build synthetic credit data: two gaussian classes in 2 features (+bias col).
static void make_data(Mat& X, Vec& y, unsigned seed) {
    std::mt19937 rng(seed);
    std::normal_distribution<double> g(0.0, 1.0);
    X.clear(); y.clear();
    for (int i = 0; i < 200; ++i) { X.push_back({1.0, 1.2 + g(rng) * 0.8, 1.0 + g(rng) * 0.8}); y.push_back(1.0); }
    for (int i = 0; i < 200; ++i) { X.push_back({1.0, -0.2 + g(rng) * 0.8, -0.4 + g(rng) * 0.8}); y.push_back(0.0); }
}

// Loss at explicit weights (w1, w2) — for surface/gradient checks.
static double loss_at(const Mat& X, const Vec& y, double w1, double w2) {
    double L = 0.0;
    for (std::size_t i = 0; i < X.size(); ++i) {
        double z = X[i][1] * w1 + X[i][2] * w2;
        double p = sigmoid(z);
        L += -(y[i] * std::log(p + 1e-15) + (1 - y[i]) * std::log(1 - p + 1e-15));
    }
    return L / X.size();
}

int main() {
    std::cout << std::setprecision(4);
    Mat X; Vec y;
    make_data(X, y, 2024);

    // well-behaved GD
    {
        LogisticRegression m(3);
        m.lr = 0.5;
        m.fit(X, y, 500);
        std::cout << "gradient descent (lr=0.5)     : acc " << m.accuracy(X, y)
                  << "  loss " << m.loss_history.front() << " -> "
                  << m.loss_history.back() << "  500 epochs\n";
    }

    // divergent GD
    {
        LogisticRegression m(3);
        m.lr = 5.0;
        m.fit(X, y, 500);
        bool diverged = false;
        for (double L : m.loss_history) if (!std::isfinite(L) || L > 100) { diverged = true; break; }
        std::cout << "gradient descent (lr=5.0)     : "
                  << (diverged ? "DIVERGED (loss exploded) — pathologies are real\n" : "converged\n");
    }

    // momentum
    {
        LogisticRegression m(3);
        m.lr = 0.5; m.beta = 0.9;
        m.fit(X, y, 500);
        std::cout << "momentum (beta=0.9, lr=0.5)   : acc " << m.accuracy(X, y)
                  << "  loss " << m.loss_history.front() << " -> "
                  << m.loss_history.back() << "  500 epochs\n";
    }

    // ridge on collinear features
    {
        Mat Xc; Vec yc;
        std::mt19937 rng(77);
        std::normal_distribution<double> g(0.0, 1.0);
        for (int i = 0; i < 200; ++i) {
            double x1 = g(rng);
            Xc.push_back({1.0, x1, x1 + 0.01 * g(rng)});
            yc.push_back(x1 > 0 ? 1.0 : 0.0);
        }
        LogisticRegression m0(3);
        m0.fit(Xc, yc, 500);
        double n0 = std::sqrt(m0.w[1] * m0.w[1] + m0.w[2] * m0.w[2]);
        LogisticRegression m1(3);
        m1.lambda = 1.0;
        m1.fit(Xc, yc, 500);
        double n1 = std::sqrt(m1.w[1] * m1.w[1] + m1.w[2] * m1.w[2]);
        std::cout << "ridge lambda=1.0, collinear x2=x1+noise : ||w||_2 = "
                  << n1 << "  (unregularized: " << n0 << ")\n";
    }

    // gradient check: analytic GD step vs finite differences
    {
        double w1 = 0.3, w2 = -0.7, dj = 1e-6;
        double L0 = loss_at(X, y, w1, w2);
        double num1 = (loss_at(X, y, w1 + dj, w2) - loss_at(X, y, w1 - dj, w2)) / (2 * dj);
        double num2 = (loss_at(X, y, w1, w2 + dj) - loss_at(X, y, w1, w2 - dj)) / (2 * dj);
        // analytic
        double a1 = 0, a2 = 0;
        for (std::size_t i = 0; i < X.size(); ++i) {
            double p = sigmoid(X[i][1] * w1 + X[i][2] * w2);
            double e = p - y[i];
            a1 += e * X[i][1]; a2 += e * X[i][2];
        }
        a1 /= X.size(); a2 /= X.size();
        std::cout << "gradient check (finite diff)  : max rel err = "
                  << std::max(std::fabs(a1 - num1) / (1 + std::fabs(a1)),
                              std::fabs(a2 - num2) / (1 + std::fabs(a2))) << '\n';
    }
    return 0;
}
