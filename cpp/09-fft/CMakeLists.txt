cmake_minimum_required(VERSION 3.16)
project(09_fft CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

add_executable(fft_demo src/main.cpp)
target_include_directories(fft_demo PRIVATE include)

enable_testing()
add_executable(fft_tests tests/test_fft.cpp)
target_include_directories(fft_tests PRIVATE include)
add_test(NAME fft_tests COMMAND fft_tests)
