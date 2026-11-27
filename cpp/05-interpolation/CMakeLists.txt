cmake_minimum_required(VERSION 3.16)
project(05_interpolation CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

add_executable(spline_demo src/main.cpp)
target_include_directories(spline_demo PRIVATE include)

enable_testing()
add_executable(spline_tests tests/test_splines.cpp)
target_include_directories(spline_tests PRIVATE include)
add_test(NAME spline_tests COMMAND spline_tests)
