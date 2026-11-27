cmake_minimum_required(VERSION 3.16)
project(03_dense_solvers CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

find_package(Threads QUIET)

add_executable(linalg_demo src/main.cpp)
target_include_directories(linalg_demo PRIVATE include)
if(Threads_FOUND)
    target_link_libraries(linalg_demo PRIVATE Threads::Threads)
endif()

enable_testing()
add_executable(linalg_tests tests/test_linalg.cpp)
target_include_directories(linalg_tests PRIVATE include)
add_test(NAME linalg_tests COMMAND linalg_tests)
