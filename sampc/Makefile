# Запасная сборка без CMake (g++/make). Основная сборка — CMakeLists.txt.
CXX ?= g++
CXXFLAGS ?= -std=c++20 -O2 -Wall -Wextra -Iinclude
BUILD := build
HEADERS := $(shell find include -name '*.hpp' 2>/dev/null)

CORE_SRCS := \
	src/engine/logger.cpp \
	src/engine/config.cpp \
	src/engine/engine.cpp \
	src/machine/bus.cpp \
	src/machine/machine.cpp \
	src/machine/interrupt_controller.cpp \
	src/cpu/cpu.cpp \
	src/devices/ram.cpp \
	src/devices/debug_console.cpp \
	src/devices/pic8259.cpp \
	src/devices/pit8254.cpp \
	src/devices/rtc_cmos.cpp \
	src/devices/ps2_controller.cpp \
	src/devices/vga.cpp \
	src/devices/dma8237.cpp \
	src/devices/disk_image.cpp \
	src/devices/pci_bus.cpp \
	src/devices/ide_controller.cpp \
	src/devices/local_apic.cpp \
	src/devices/io_apic.cpp \
	src/devices/hpet.cpp \
	src/devices/acpi_pm.cpp \
	src/devices/acpi_tables.cpp \
	src/devices/rom.cpp \
	src/frontend/console_frontend.cpp

APP_SRCS := src/main.cpp
TEST_SRCS := tests/smoke_test.cpp

CORE_OBJS := $(patsubst src/%.cpp,$(BUILD)/core/%.o,$(CORE_SRCS))
APP_OBJ := $(BUILD)/app/main.o
TEST_OBJ := $(BUILD)/test/smoke_test.o

all: $(BUILD)/sampc $(BUILD)/sampc_tests

$(BUILD)/core/%.o: src/%.cpp $(HEADERS)
	mkdir -p $(dir $@)
	$(CXX) $(CXXFLAGS) -c $< -o $@

$(APP_OBJ): src/main.cpp $(HEADERS)
	mkdir -p $(dir $@)
	$(CXX) $(CXXFLAGS) -c $< -o $@

$(TEST_OBJ): tests/smoke_test.cpp $(HEADERS)
	mkdir -p $(dir $@)
	$(CXX) $(CXXFLAGS) -c $< -o $@

$(BUILD)/sampc: $(CORE_OBJS) $(APP_OBJ)
	mkdir -p $(BUILD)
	$(CXX) $(CXXFLAGS) $^ -o $@

$(BUILD)/sampc_tests: $(CORE_OBJS) $(TEST_OBJ)
	mkdir -p $(BUILD)
	$(CXX) $(CXXFLAGS) $^ -o $@

test: $(BUILD)/sampc_tests
	./$(BUILD)/sampc_tests

run: $(BUILD)/sampc
	./$(BUILD)/sampc --headless --frames 60

clean:
	rm -rf $(BUILD)

.PHONY: all test run clean
