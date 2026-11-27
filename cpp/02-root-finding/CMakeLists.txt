cmake_minimum_required(VERSION 3.16)
project(02_root_finding CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

add_executable(root_demo src/main.cpp)
target_include_directories(root_demo PRIVATE include)

enable_testing()
add_executable(root_tests tests/test_roots.cpp)
target_include_directories(root_tests PRIVATE include)
add_test(NAME root_tests COMMAND root_tests)
