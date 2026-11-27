cmake_minimum_required(VERSION 3.16)
project(07_ode_ivp CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

add_executable(ode_demo src/main.cpp)
target_include_directories(ode_demo PRIVATE include)

enable_testing()
add_executable(ode_tests tests/test_ode.cpp)
target_include_directories(ode_tests PRIVATE include)
add_test(NAME ode_tests COMMAND ode_tests)
