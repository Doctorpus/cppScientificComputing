cmake_minimum_required(VERSION 3.16)
project(13_parallel CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

find_package(OpenMP)
find_package(Threads)

add_executable(parallel_demo src/main.cpp)
target_include_directories(parallel_demo PRIVATE include)
if(OpenMP_CXX_FOUND)
    target_link_libraries(parallel_demo PRIVATE OpenMP::OpenMP_CXX)
endif()

enable_testing()
add_executable(parallel_tests tests/test_parallel.cpp)
target_include_directories(parallel_tests PRIVATE include)
if(OpenMP_CXX_FOUND)
    target_link_libraries(parallel_tests PRIVATE OpenMP::OpenMP_CXX)
endif()
add_test(NAME parallel_tests COMMAND parallel_tests)
