cmake_minimum_required(VERSION 3.16)
project(08_stochastic_pricing CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

add_executable(stoch_demo src/main.cpp)
target_include_directories(stoch_demo PRIVATE include)

enable_testing()
add_executable(stoch_tests tests/test_stoch.cpp)
target_include_directories(stoch_tests PRIVATE include)
add_test(NAME stoch_tests COMMAND stoch_tests)
