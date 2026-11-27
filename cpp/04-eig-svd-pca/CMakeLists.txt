cmake_minimum_required(VERSION 3.16)
project(04_eig_svd_pca CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

add_executable(pca_demo src/main.cpp)
target_include_directories(pca_demo PRIVATE include)

enable_testing()
add_executable(pca_tests tests/test_pca.cpp)
target_include_directories(pca_tests PRIVATE include)
add_test(NAME pca_tests COMMAND pca_tests)
