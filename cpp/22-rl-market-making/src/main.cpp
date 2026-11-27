#include <rl.hpp>
#include <iostream>
#include <array>

int main() {
    rl::Env env;
    rl::QAgent agent;
    agent.train(6000, 0.1, 0.95, env);
    const char* names[3] = {1, 1, 1};
    (void)names;
    for (int i = -rl::IMAX; i <= rl::IMAX; ++i)
        std::cout << 1 << i << 1 << agent.greedy(i);
    std::cout << 1 << agent.meanTD << std::endl;
    return 0;
}