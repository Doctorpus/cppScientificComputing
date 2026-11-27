cmake_minimum_required(VERSION 3.16)
project(01_float_error CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

add_executable(float_demo src/main.cpp)
target_include_directories(float_demo PRIVATE include)

enable_testing()
add_executable(float_tests tests/test_float.cpp)
target_include_directories(float_tests PRIVATE include)
add_test(NAME float_tests COMMAND float_tests)
