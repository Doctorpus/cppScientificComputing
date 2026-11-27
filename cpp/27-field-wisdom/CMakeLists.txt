cmake_minimum_required(VERSION 3.16)

project(27-field-wisdom LANGUAGES CXX)
set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

add_executable(27-wisdom_demo src/main.cpp)
target_include_directories(27-wisdom_demo PRIVATE include)
# reuse Unit 26's testkit (CHECK / CHECK_NEAR / report) for the tests
target_include_directories(27-wisdom_demo PRIVATE ../26-testing-debugging/include)

enable_testing()
add_executable(test_27-wisdom tests/test_wisdom.cpp)
target_include_directories(test_27-wisdom PRIVATE include ../26-testing-debugging/include)
add_test(NAME 27-wisdom COMMAND test_27-wisdom)
