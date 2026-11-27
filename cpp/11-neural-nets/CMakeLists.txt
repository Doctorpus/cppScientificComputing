cmake_minimum_required(VERSION 3.16)
project(11_neural_nets CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

add_executable(nn_demo src/main.cpp)
target_include_directories(nn_demo PRIVATE include)

enable_testing()
add_executable(nn_tests tests/test_nn.cpp)
target_include_directories(nn_tests PRIVATE include)
add_test(NAME nn_tests COMMAND nn_tests)
