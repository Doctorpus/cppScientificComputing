cmake_minimum_required(VERSION 3.16)
project(12_pde_fdm CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

add_executable(pde_demo src/main.cpp)
target_include_directories(pde_demo PRIVATE include)

enable_testing()
add_executable(pde_tests tests/test_pde.cpp)
target_include_directories(pde_tests PRIVATE include)
add_test(NAME pde_tests COMMAND pde_tests)
