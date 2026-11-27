cmake_minimum_required(VERSION 3.16)
project(15_expert_pricing_library CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

# Optional OpenMP for the parallel calibration grid (degrades gracefully).
find_package(OpenMP QUIET)
if(OpenMP_CXX_FOUND)
    add_compile_definitions(SCU_HAVE_OPENMP)
endif()

add_executable(capstone_demo src/main.cpp)
target_include_directories(capstone_demo PRIVATE include)
if(OpenMP_CXX_FOUND)
    target_link_libraries(capstone_demo PRIVATE OpenMP::OpenMP_CXX)
endif()

enable_testing()
add_executable(capstone_tests tests/test_capstone.cpp)
target_include_directories(capstone_tests PRIVATE include)
if(OpenMP_CXX_FOUND)
    target_link_libraries(capstone_tests PRIVATE OpenMP::OpenMP_CXX)
endif()
add_test(NAME capstone_tests COMMAND capstone_tests)
