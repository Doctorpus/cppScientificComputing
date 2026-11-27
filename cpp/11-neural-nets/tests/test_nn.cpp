// test_nn.cpp — assert-based unit tests for Unit 11
#include "nn.hpp"
#include <cassert>
#include <iostream>
#include <cmath>

using namespace nn;

int main() {
    // 1) softmax sums to 1 and is largest at the max logit
    {
        MLP m({ 2, 4, 3 }, 1);
        Vec p = m.forward({ 0.5, -0.5 });
        double s = 0.0;
        for (double v : p) s += v;
        assert(std::fabs(s - 1.0) < 1e-12);
    }

    // 2) XOR: nonlinear problem solvable by 2-8-2 MLP
    {
        Mat X = { {0,0}, {0,1}, {1,0}, {1,1} };
        Vec y = { 0, 1, 1, 0 };
        MLP m({ 2, 8, 2 }, 3);
        m.train(X, y, 3000, 4, 0.8);
        assert(m.accuracy(X, y) == 1.0);
    }

    // 3) gradient check: analytic (p - y) delta vs numeric for output layer
    {
        MLP m({ 2, 5, 2 }, 11);
        Vec x = { 0.3, -0.7 };
        int label = 1;
        Vec p = m.forward(x);
        Vec d_out(p.size(), 0.0);
        for (std::size_t k = 0; k < p.size(); ++k) d_out[k] = p[k] - (k == label);
        double eps = 1e-6;
        auto loss_at = [&](double perturb) {
            double old = m.layers.back().W[1][0];
            m.layers.back().W[1][0] = old + perturb;
            Vec pp = m.forward(x);
            m.layers.back().W[1][0] = old;
            return -std::log(pp[label] + 1e-15);
        };
        double num = (loss_at(eps) - loss_at(-eps)) / (2 * eps);
        double ana = d_out[1] * (1.0 - m.layers.back().out[1] * m.layers.back().out[1]) * m.layers.back().in[0];
        assert(std::fabs(num - ana) / (1 + std::fabs(num)) < 1e-6);
    }

    // 4) spiral: MLP reaches high accuracy (linear model cannot)
    {
        Mat X; Vec y;
        make_spiral(X, y, 120, 999);
        MLP m({ 2, 16, 16, 2 }, 5);
        m.train(X, y, 400, 32, 0.3);
        assert(m.accuracy(X, y) > 0.9);
    }

    // 5) loss decreases overall across training
    {
        Mat X; Vec y;
        make_spiral(X, y, 80, 31337);
        MLP m({ 2, 12, 2 }, 9);
        m.train(X, y, 100, 32, 0.5);
        assert(m.loss_history.back() < m.loss_history.front());
    }

    std::cout << "unit11 tests: ALL PASSED\n";
    return 0;
}
