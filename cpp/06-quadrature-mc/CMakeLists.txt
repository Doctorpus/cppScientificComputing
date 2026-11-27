cmake_minimum_required(VERSION 3.16)
project(06_quadrature_mc CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

add_executable(pricing_demo src/main.cpp)
target_include_directories(pricing_demo PRIVATE include)

enable_testing()
add_executable(pricing_tests tests/test_pricing.cpp)
target_include_directories(pricing_tests PRIVATE include)
add_test(NAME pricing_tests COMMAND pricing_tests)
