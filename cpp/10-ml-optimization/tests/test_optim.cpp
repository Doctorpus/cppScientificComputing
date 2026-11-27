// test_optim.cpp — assert-based unit tests for Unit 10
#include "optim.hpp"
#include <cassert>
#include <iostream>
#include <cmath>
#include <random>

using namespace ml;

int main() {
    // 1) separable 1-D data: logistic regression classifies perfectly
    {
        Mat X = { {1, -2}, {1, -1}, {1, 1}, {1, 2} };
        Vec y = { 0, 0, 1, 1 };
        LogisticRegression m(2);
        m.lr = 1.0;
        m.fit(X, y, 2000);
        assert(m.accuracy(X, y) == 1.0);
    }

    // 2) loss decreases monotonically for small lr
    {
        Mat X = { {1, 0.5}, {1, -0.5}, {1, 1.5}, {1, -1.5} };
        Vec y = { 1, 0, 1, 0 };
        LogisticRegression m(2);
        m.lr = 0.1;
        m.fit(X, y, 100);
        for (std::size_t i = 1; i < m.loss_history.size(); ++i)
            assert(m.loss_history[i] <= m.loss_history[i - 1] + 1e-12);
    }

    // 3) huge lr diverges (loss becomes non-finite)
    {
        Mat X = { {1, 10.0}, {1, -10.0}, {1, 12.0}, {1, -12.0} };
        Vec y = { 1, 0, 1, 0 };
        LogisticRegression m(2);
        m.lr = 100.0;
        m.fit(X, y, 100);
        assert(!std::isfinite(m.loss_history.back()) || m.loss_history.back() > 3.0);
    }

    // 4) ridge shrinks weights
    {
        Mat X; Vec y;
        std::mt19937 rng(5);
        std::normal_distribution<double> g(0, 1);
        for (int i = 0; i < 100; ++i) {
            double x1 = g(rng);
            X.push_back({1.0, x1, x1 + 0.001 * g(rng)});
            y.push_back(x1 > 0 ? 1.0 : 0.0);
        }
        LogisticRegression m0(3); m0.fit(X, y, 300);
        LogisticRegression m1(3); m1.lambda = 5.0; m1.fit(X, y, 300);
        double n0 = std::fabs(m0.w[1]) + std::fabs(m0.w[2]);
        double n1 = std::fabs(m1.w[1]) + std::fabs(m1.w[2]);
        assert(n1 < n0);
    }

    // 5) finite-diff gradient matches analytic within tolerance
    {
        Mat X = { {1, 0.3}, {1, -0.9}, {1, 2.0} };
        Vec y = { 0, 1, 1 };
        double w1 = 0.4, w2 = -0.2, dj = 1e-6;
        auto loss = [&](double a, double b) {
            double L = 0;
            for (std::size_t i = 0; i < X.size(); ++i) {
                double p = sigmoid(X[i][1] * a + X[i][2] * b);
                L += -(y[i] * std::log(p + 1e-15) + (1 - y[i]) * std::log(1 - p + 1e-15));
            }
            return L / X.size();
        };
        double n1 = (loss(w1 + dj, w2) - loss(w1 - dj, w2)) / (2 * dj);
        double a1 = 0;
        for (std::size_t i = 0; i < X.size(); ++i) a1 += (sigmoid(X[i][1] * w1 + X[i][2] * w2) - y[i]) * X[i][1];
        a1 /= X.size();
        assert(std::fabs(a1 - n1) < 1e-5);
    }

    std::cout << "unit10 tests: ALL PASSED\n";
    return 0;
}
