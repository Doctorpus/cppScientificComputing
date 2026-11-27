cmake_minimum_required(VERSION 3.16)

project(26-testing-debugging LANGUAGES CXX)
set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

add_executable(26-testkit_demo src/main.cpp)
target_include_directories(26-testkit_demo PRIVATE include)

enable_testing()
add_executable(test_26-testkit tests/test_testkit.cpp)
target_include_directories(test_26-testkit PRIVATE include)
add_test(NAME 26-testkit COMMAND test_26-testkit)
