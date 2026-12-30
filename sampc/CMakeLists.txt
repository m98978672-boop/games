cmake_minimum_required(VERSION 3.20)
project(SamPC VERSION 0.1.0 LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

if(MSVC)
    add_compile_options(/W4)
else()
    add_compile_options(-Wall -Wextra)
endif()

# ---- Ядро эмулятора (без зависимости от SDL) ----
add_library(sampc_core STATIC
    src/engine/logger.cpp
    src/engine/config.cpp
    src/engine/engine.cpp
    src/machine/bus.cpp
    src/machine/machine.cpp
    src/machine/interrupt_controller.cpp
    src/cpu/cpu.cpp
    src/devices/ram.cpp
    src/devices/debug_console.cpp
    src/devices/pic8259.cpp
    src/devices/pit8254.cpp
    src/devices/rtc_cmos.cpp
    src/devices/ps2_controller.cpp
    src/devices/vga.cpp
    src/devices/dma8237.cpp
    src/devices/disk_image.cpp
    src/devices/pci_bus.cpp
    src/devices/ide_controller.cpp
    src/devices/local_apic.cpp
    src/devices/io_apic.cpp
    src/devices/hpet.cpp
    src/devices/acpi_pm.cpp
    src/devices/acpi_tables.cpp
    src/devices/rom.cpp
    src/frontend/console_frontend.cpp
)
target_include_directories(sampc_core PUBLIC include)

# ---- SDL-фронтенд (окно), если SDL найден ----
option(SAMPC_WITH_SDL "Build SDL window frontend if SDL3/SDL2 is available" ON)
set(SAMPC_SDL_SOURCES "")
if(SAMPC_WITH_SDL)
    find_package(SDL3 QUIET)
    if(SDL3_FOUND)
        list(APPEND SAMPC_SDL_SOURCES src/frontend/sdl_frontend.cpp)
        set(SAMPC_HAVE_SDL ON)
        set(SAMPC_SDL_VERSION_MACRO SAMPC_SDL3)
        set(SAMPC_SDL_TARGET SDL3::SDL3)
    else()
        find_package(SDL2 QUIET)
        if(SDL2_FOUND)
            list(APPEND SAMPC_SDL_SOURCES src/frontend/sdl_frontend.cpp)
            set(SAMPC_HAVE_SDL ON)
            set(SAMPC_SDL_VERSION_MACRO SAMPC_SDL2)
            set(SAMPC_SDL_TARGET SDL2::SDL2)
        endif()
    endif()
endif()

# ---- Приложение ----
add_executable(sampc src/main.cpp ${SAMPC_SDL_SOURCES})
target_link_libraries(sampc PRIVATE sampc_core)
if(SAMPC_HAVE_SDL)
    target_link_libraries(sampc PRIVATE ${SAMPC_SDL_TARGET})
    target_compile_definitions(sampc PRIVATE SAMPC_WITH_SDL=1 ${SAMPC_SDL_VERSION_MACRO}=1)
    message(STATUS "SamPC: SDL frontend enabled (${SAMPC_SDL_TARGET})")
else()
    message(WARNING "SamPC: SDL3/SDL2 not found, building console frontend only")
endif()

# ---- Тесты ----
option(SAMPC_BUILD_TESTS "Build smoke tests" ON)
if(SAMPC_BUILD_TESTS)
    enable_testing()
    add_executable(sampc_tests tests/smoke_test.cpp)
    target_link_libraries(sampc_tests PRIVATE sampc_core)
    add_test(NAME sampc_smoke COMMAND sampc_tests)
endif()
