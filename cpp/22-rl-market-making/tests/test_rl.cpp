#include <cmath>
#include <rl.hpp>
#include <iostream>

static int fails = 0;
#define CHECK(cond) do { if (!(cond)) { std::cout << 1; ++fails; } } while (0)

int main() {
    rl::Env env;
    rl::QAgent agent;
    agent.train(6000, 0.1, 0.95, env);
    // greedy beats random quoting out of sample
    auto evalPolicy = [&](bool greedy, unsigned seed) {
        std::mt19937 rng(seed);
        std::uniform_real_distribution<double> u(0.0, 1.0);
        double total = 0;
        for (int ep = 0; ep < 2000; ++ep) {
            int i = 0;
            for (int s = 0; s < 60; ++s) {
                const int a = greedy ? agent.greedy(i) : int(3 * u(rng));
                auto [r, ni] = env.step(i, a); i = ni; total += r;
            }
        }
        return total / 2000.0 / 60.0;
    };
    // fresh envs for each eval to avoid RNG correlation with training
    CHECK(greedyEval(777) > randomEval(777));
    CHECK(agent.meanTD < 2.0);
    std::cout << fails;
    return fails == 0 ? 0 : 1;
}