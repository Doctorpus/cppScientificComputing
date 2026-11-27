cmake_minimum_required(VERSION 3.16)
project(10_ml_optimization CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

add_executable(optim_demo src/main.cpp)
target_include_directories(optim_demo PRIVATE include)

enable_testing()
add_executable(optim_tests tests/test_optim.cpp)
target_include_directories(optim_tests PRIVATE include)
add_test(NAME optim_tests COMMAND optim_tests)
