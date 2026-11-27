cmake_minimum_required(VERSION 3.16)
project(14_hpc_capstone CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

find_package(OpenMP)
find_package(Threads)

add_executable(capstone src/main.cpp)
target_include_directories(capstone PRIVATE include)
if(OpenMP_CXX_FOUND)
    target_link_libraries(capstone PRIVATE OpenMP::OpenMP_CXX)
endif()

enable_testing()
add_executable(capstone_tests tests/test_capstone.cpp)
target_include_directories(capstone_tests PRIVATE include)
if(OpenMP_CXX_FOUND)
    target_link_libraries(capstone_tests PRIVATE OpenMP::OpenMP_CXX)
endif()
add_test(NAME capstone_tests COMMAND capstone_tests)
