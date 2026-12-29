#include "sampc/cpu/cpu.hpp"
#include "sampc/devices/dma8237.hpp"
#include "sampc/devices/pic8259.hpp"
#include "sampc/devices/pit8254.hpp"
#include "sampc/devices/ps2_controller.hpp"
#include "sampc/devices/ram.hpp"
#include "sampc/devices/rtc_cmos.hpp"
#include "sampc/devices/vga.hpp"
#include "sampc/engine/config.hpp"
#include "sampc/engine/logger.hpp"
#include "sampc/machine/bus.hpp"
#include "sampc/machine/interrupt_controller.hpp"
#include "sampc/machine/machine.hpp"

#include <array>
#include <cstdio>
#include <fstream>
#include <iostream>
#include <sstream>
#include <string>
#include <vector>

namespace {

int g_failures = 0;

#define CHECK(cond)                                                            \
    do {                                                                       \
        if (!(cond)) {                                                         \
            std::cerr << "FAIL " << __FILE__ << ':' << __LINE__ << ": " #cond \
                      << '\n';                                                 \
            ++g_failures;                                                      \
        }                                                                      \
    } while (0)

// Минимальное порт-устройство для проверки PortBus.
class TestPortDevice final : public sampc::IPortDevice {
public:
    void reset() override { data_.fill(0); }
    void tick(sampc::u64) override {}
    std::string_view name() const noexcept override { return "test-ports"; }
    sampc::u16 basePort() const noexcept override { return 0x60; }
    sampc::u16 portCount() const noexcept override { return 4; }
    sampc::u8 portRead8(sampc::u16 offset) override { return data_[offset]; }
    void portWrite8(sampc::u16 offset, sampc::u8 value) override { data_[offset] = value; }

private:
    std::array<sampc::u8, 4> data_{};
};

void loadBytes(sampc::Machine& machine, sampc::PhysAddr at, const std::vector<sampc::u8>& bytes) {
    for (std::size_t i = 0; i < bytes.size(); ++i) {
        machine.memoryBus().write8(at + i, bytes[i]);
    }
}

// Готовит машину к программе по физическому адресу 0 (CS=0, IP=0).
void setupProgram(sampc::Machine& machine) {
    machine.reset();
    auto& regs = machine.cpu().registers();
    regs.segment(sampc::SegReg::CS) = 0;
    regs.segment(sampc::SegReg::DS) = 0;
    regs.segment(sampc::SegReg::SS) = 0;
    regs.rip = 0;
}

void runUntilStop(sampc::Cpu& cpu) {
    for (int i = 0; i < 10000 && cpu.state() == sampc::Cpu::State::Running; ++i) {
        cpu.execute(10000);
    }
}

void testMemoryBus() {
    sampc::RamDevice ram(4096);
    sampc::MemoryBus bus;
    bus.addRegion(&ram);

    bus.write8(0x100, 0xAB);
    CHECK(bus.read8(0x100) == 0xAB);

    bus.write16(0x110, 0xBEEF);
    CHECK(bus.read8(0x110) == 0xEF);        // little-endian
    CHECK(bus.read8(0x111) == 0xBE);
    CHECK(bus.read16(0x110) == 0xBEEF);

    bus.write32(0x120, 0xDEADBEEFu);
    CHECK(bus.read32(0x120) == 0xDEADBEEFu);

    bus.write64(0x130, 0x0123456789ABCDEFull);
    CHECK(bus.read64(0x130) == 0x0123456789ABCDEFull);

    // Неадресованное пространство: чтение open bus, счётчики растут.
    CHECK(bus.read8(0xF0000) == sampc::kOpenBusValue);
    CHECK(bus.unmappedReads() == 1);
    bus.write8(0xF0000, 0x00);
    CHECK(bus.unmappedWrites() == 1);
}

void testPortBus() {
    TestPortDevice device;
    sampc::PortBus bus;
    bus.addDevice(&device);

    bus.write8(0x60, 0x42);
    CHECK(bus.read8(0x60) == 0x42);

    bus.write16(0x62, 0x1234);
    CHECK(bus.read16(0x62) == 0x1234);

    CHECK(bus.read8(0x2F8) == sampc::kOpenBusValue);  // COM1 не подключён
    CHECK(bus.unmappedReads() == 1);
}

void testInterrupts() {
    sampc::InterruptController irq;
    irq.raise(5);
    irq.raise(2);
    CHECK(irq.pendingCount() == 2);
    CHECK(irq.takeNext() == 2);   // младшая линия первой
    CHECK(irq.takeNext() == 5);
    CHECK(irq.takeNext() == -1);
    irq.raise(99);                // вне диапазона — игнорируется
    CHECK(irq.pendingCount() == 0);
}

void testMachineTickHalts() {
    sampc::Config config;
    config.ramSizeMb = 1;
    sampc::Machine machine(config);
    setupProgram(machine);
    loadBytes(machine, 0, {0xF4});  // HLT

    machine.memoryBus().write32(0x40, 0xCAFEBABEu);
    CHECK(machine.memoryBus().read32(0x40) == 0xCAFEBABEu);

    machine.tick(1000);
    CHECK(machine.cpu().halted());
    CHECK(machine.cpu().instructionsExecuted() == 1);
    CHECK(machine.cpu().cyclesExecuted() == 1);
}

// Этап 2, главная проверка: программа в памяти выводит строку в порт 0xE9.
void testGuestOutputProgram() {
    sampc::Config config;
    config.ramSizeMb = 1;
    sampc::Machine machine(config);
    setupProgram(machine);

    std::vector<sampc::u8> program = {
        0xB8, 0x00, 0x00,              // mov ax,0
        0x8E, 0xD8,                    // mov ds,ax
        0xBE, 0x30, 0x00,              // mov si,0x30
        0x8A, 0x04,                    // loop: mov al,[si]
        0x84, 0xC0,                    // test al,al
        0x74, 0x05,                    // jz done
        0xE6, 0xE9,                    // out 0xE9,al
        0x46,                          // inc si
        0xEB, 0xF5,                    // jmp loop
        0xF4,                          // done: hlt
    };
    program.resize(0x30, 0);
    const std::string message = "SamPC stage2 OK\n";
    program.insert(program.end(), message.begin(), message.end());
    program.push_back(0);
    loadBytes(machine, 0, program);

    std::uint32_t traced = 0;
    machine.cpu().setTraceHook([&](const sampc::Cpu&) { ++traced; });

    runUntilStop(machine.cpu());

    CHECK(machine.cpu().halted());
    CHECK(machine.debugConsole().output() == message);
    CHECK(traced == machine.cpu().instructionsExecuted());
    CHECK(traced > 0);
}

// Арифметика, стек и CALL/RET.
void testCallStackProgram() {
    sampc::Config config;
    config.ramSizeMb = 1;
    sampc::Machine machine(config);
    setupProgram(machine);

    loadBytes(machine, 0, {
        0xBC, 0x00, 0x08,              // mov sp,0x800
        0xB8, 0x14, 0x00,              // mov ax,20
        0xB9, 0x16, 0x00,              // mov cx,22
        0x01, 0xC8,                    // add ax,cx
        0x50,                          // push ax
        0xE8, 0x11, 0x00,              // call func (0x20)
        0x5B,                          // pop bx
        0x81, 0xFB, 0x2A, 0x00,        // cmp bx,42
        0x75, 0x05,                    // jne fail
        0xB0, 0x50,                    // mov al,'P'
        0xE6, 0xE9,                    // out 0xE9,al
        0xF4,                          // hlt
        0xB0, 0x46,                    // fail: mov al,'F'
        0xE6, 0xE9,                    // out 0xE9,al
        0xF4,                          // hlt
        0x40,                          // func: inc ax
        0xC3,                          // ret
    });

    runUntilStop(machine.cpu());

    CHECK(machine.cpu().halted());
    CHECK(machine.debugConsole().output() == "P");
    CHECK(machine.cpu().registers().reg(sampc::GpReg::RBX) == 42);
    CHECK((machine.cpu().registers().reg(sampc::GpReg::RAX) & 0xFF) == 0x50);  // AL='P'
}

void test32BitOperandProgram() {
    sampc::Config config;
    config.ramSizeMb = 1;
    sampc::Machine machine(config);
    setupProgram(machine);

    loadBytes(machine, 0, {
        0x66, 0xB8, 0x00, 0x00, 0x01, 0x00,  // mov eax,0x10000
        0x66, 0x83, 0xC0, 0x05,              // add eax,5
        0xF4,                                // hlt
    });
    runUntilStop(machine.cpu());
    CHECK(machine.cpu().halted());
    CHECK(machine.cpu().registers().reg(sampc::GpReg::RAX) == 0x10005);
}

void testShiftProgram() {
    sampc::Config config;
    config.ramSizeMb = 1;
    sampc::Machine machine(config);
    setupProgram(machine);

    loadBytes(machine, 0, {
        0xB8, 0x01, 0x00,  // mov ax,1
        0xD1, 0xE0,        // shl ax,1
        0xD1, 0xE0,        // shl ax,1
        0xF4,              // hlt
    });
    runUntilStop(machine.cpu());
    CHECK((machine.cpu().registers().reg(sampc::GpReg::RAX) & 0xFFFF) == 4);
}

void testInvalidOpcode() {
    sampc::Config config;
    config.ramSizeMb = 1;
    sampc::Machine machine(config);
    setupProgram(machine);

    loadBytes(machine, 0, {0x0F, 0xFF});  // 0F FF не реализован
    runUntilStop(machine.cpu());
    CHECK(machine.cpu().faulted());
    CHECK(machine.cpu().faultOpcode() == 0xFF);
}


void initPicMaster(sampc::Pic8259& pic, sampc::u8 mask) {
    pic.writeCommand(false, 0x11);
    pic.writeData(false, 0x20);
    pic.writeData(false, 0x04);
    pic.writeData(false, 0x01);
    pic.writeData(false, mask);
}

void testPitAndPic() {
    sampc::Pic8259 pic;
    pic.reset();
    initPicMaster(pic, 0xF8);
    sampc::Pit8254 pit(pic);
    pit.reset();
    pit.portWrite8(3, 0x34);  // ch0, lo/hi, mode 2
    pit.portWrite8(0, 10);
    pit.portWrite8(0, 0);     // делитель 10

    pit.tick(9);
    CHECK(!pic.pending(0));
    pit.tick(1);
    CHECK(pic.pending(0));
    CHECK(pic.pollInterrupt() == 0x20);

    // Пока IRQ0 в ISR, следующее терминальное событие блокируется вложенностью.
    pit.tick(10);
    CHECK(pic.pollInterrupt() == -1);
    pic.writeCommand(false, 0x20);  // неспецифический EOI
    CHECK(pic.pollInterrupt() == 0x20);
    pic.writeCommand(false, 0x20);

    // Latch счётчика: после 5 тиков осталось 5.
    pit.tick(5);
    pit.portWrite8(3, 0x00);
    CHECK(pit.portRead8(0) == 5);
    CHECK(pit.portRead8(0) == 0);
}

void testPicPriorityMaskCascade() {
    sampc::Pic8259 pic;
    pic.reset();
    initPicMaster(pic, 0xFF);
    pic.raiseIrq(0);
    pic.raiseIrq(1);
    CHECK(pic.pollInterrupt() == -1);  // всё замаскировано
    pic.writeData(false, 0xFC);        // разрешить IRQ0 и IRQ1
    CHECK(pic.pollInterrupt() == 0x20);
    CHECK(pic.pollInterrupt() == -1);  // IRQ1 ждёт, пока ISR0 не снимется
    pic.writeCommand(false, 0x60);     // специфический EOI линии 0
    CHECK(pic.pollInterrupt() == 0x21);
    pic.writeCommand(false, 0x61);     // EOI линии 1

    // Slave и каскад на линии 2.
    pic.writeCommand(true, 0x11);
    pic.writeData(true, 0x28);
    pic.writeData(true, 0x02);
    pic.writeData(true, 0x01);
    pic.writeData(true, 0xFE);         // slave: разрешён только IRQ8
    pic.writeData(false, 0xF8);        // master: разрешены IRQ0,1,2
    pic.raiseIrq(8);
    CHECK(pic.pollInterrupt() == 0x28);
    pic.writeCommand(true, 0x60);
    pic.writeCommand(false, 0x62);
}

void testRtc() {
    sampc::Pic8259 pic;
    pic.reset();
    sampc::RtcCmos rtc(pic);
    rtc.reset();
    CHECK(rtc.registerByte(0x08) == 0x12);  // декабрь, BCD
    CHECK(rtc.registerByte(0x07) == 0x29);  // 29-е число

    rtc.portWrite8(0, 0x00);
    rtc.portWrite8(1, 0x30);                // секунды = 30 BCD
    CHECK(rtc.second() == 30);
    rtc.tick(1193182ULL * 35);
    CHECK(rtc.second() == 5);
    CHECK(rtc.minute() == 1);
    CHECK(rtc.registerByte(0x00) == 0x05);
    rtc.tick(1193182ULL * 86365);
    CHECK(rtc.day() == 30);
    CHECK(rtc.month() == 12);
}

void testPs2Controller() {
    sampc::Pic8259 pic;
    pic.reset();
    initPicMaster(pic, 0xFD);  // разрешён только IRQ1
    sampc::Ps2Controller ps2(pic);
    ps2.reset();
    ps2.portWrite8(4, 0x60);
    ps2.portWrite8(0, 0x01);   // байт конфигурации: IRQ1 включён

    ps2.injectKeyboardByte(0x1E);
    CHECK((ps2.portRead8(4) & 0x01) != 0);
    CHECK(ps2.portRead8(0) == 0x1E);
    CHECK(pic.pending(1));

    ps2.portWrite8(0, 0xEE);   // ECHO
    CHECK(ps2.portRead8(0) == 0xEE);

    ps2.injectMousePacket(-1, 2, true, false, false);
    CHECK(ps2.portRead8(0) == 0x29);  // бит3 + знак X + левая кнопка
    CHECK(ps2.portRead8(0) == 0xFF);
    CHECK(ps2.portRead8(0) == 0x02);
}

void testVgaText() {
    sampc::VgaDevice vga;
    vga.reset();
    vga.write8(0x18000, 'H');
    vga.write8(0x18001, 0x07);
    vga.write8(0x18002, 'i');
    vga.write8(0x18003, 0x07);
    const auto lines = vga.renderText();
    CHECK(lines[0].rfind("Hi", 0) == 0);

    vga.portWrite8(0x24, 0x0F);  // CRTC индекс 0Fh (курсор младший)
    vga.portWrite8(0x25, 5);
    vga.portWrite8(0x24, 0x0E);  // CRTC индекс 0Eh (курсор старший)
    vga.portWrite8(0x25, 0);
    CHECK(vga.cursorCell() == 5);
    CHECK(vga.cursorColumn() == 5);

    const sampc::u8 a = vga.portRead8(0x2A);  // 0x3DA
    const sampc::u8 b = vga.portRead8(0x2A);
    CHECK(((a ^ b) & 0x08) != 0);
}

void testDma() {
    sampc::RamDevice ram(65536);
    sampc::MemoryBus bus;
    bus.addRegion(&ram);
    bus.write8(0x100, 1);
    bus.write8(0x101, 2);
    bus.write8(0x102, 3);
    bus.write8(0x103, 4);

    sampc::Dma8237 dma;
    dma.reset();
    const auto programChannel1 = [&](sampc::u16 addr, sampc::u16 countMinus1) {
        dma.writeRegister(0x0C, 0);  // сброс flip-flop
        dma.writeRegister(2, static_cast<sampc::u8>(addr & 0xFF));
        dma.writeRegister(2, static_cast<sampc::u8>(addr >> 8));
        dma.writeRegister(3, static_cast<sampc::u8>(countMinus1 & 0xFF));
        dma.writeRegister(3, static_cast<sampc::u8>(countMinus1 >> 8));
        dma.writePageRegister(1, 0);
        dma.writeRegister(0x0B, 0x45);  // канал 1, одиночный режим
        dma.writeRegister(0x0A, 0x05);  // снять маску канала 1
    };

    programChannel1(0x100, 3);
    std::vector<sampc::u8> got;
    const std::size_t done = dma.execute(1, bus, sampc::Dma8237::Direction::ToDevice, {},
                                         [&](sampc::u8 byte) { got.push_back(byte); });
    CHECK(done == 4);
    CHECK((got == std::vector<sampc::u8>{1, 2, 3, 4}));
    CHECK(dma.lastTerminalChannel() == 1);
    CHECK(dma.channelCount(1) == 0xFFFF);

    programChannel1(0x200, 1);
    const std::array<sampc::u8, 2> outBytes{9, 8};
    std::size_t pos = 0;
    const std::size_t done2 = dma.execute(1, bus, sampc::Dma8237::Direction::ToMemory,
                                          [&] { return outBytes[pos++]; }, {});
    CHECK(done2 == 2);
    CHECK(bus.read16(0x200) == 0x0809);

    dma.writeRegister(0x0A, 0x01);  // замаскировать канал 1
    CHECK(dma.execute(1, bus, sampc::Dma8237::Direction::ToMemory, [&] { return outBytes[0]; }, {}) == 0);
}

std::string machineText(sampc::Machine& machine) {
    std::string text;
    for (const std::string& line : machine.vga().renderText()) {
        text += line;
        text += '\n';
    }
    return text;
}

void testBiosBootAndKeyboard() {
    sampc::Config config;
    config.ramSizeMb = 16;
    sampc::Machine machine(config);
    machine.reset();

    for (int i = 0; i < 300; ++i) {
        machine.tick(100000);
    }
    std::string text = machineText(machine);
    CHECK(text.find("SamPC BIOS stage3") != std::string::npos);
    CHECK(text.find("POST OK") != std::string::npos);
    CHECK(machine.memoryBus().read32(0x46C) > 0);  // тики BIOS от IRQ0 растут

    machine.ps2().injectKeyboardByte(0x1E);        // 'a'
    for (int i = 0; i < 50; ++i) {
        machine.tick(100000);
    }
    text = machineText(machine);
    CHECK(text.find("> a") != std::string::npos);

    machine.portBus().write8(0x70, 0x08);          // CMOS: месяц
    CHECK(machine.portBus().read8(0x71) == 0x12);
}

void testConfigFile() {
    const std::string path = "sampc_test.cfg";
    {
        std::ofstream out(path);
        out << "[machine]\nram_mb = 32\nheadless = true\n"
               "[display]\nwindow_width = 800\n"
               "[engine]\nlog_file = \"out.log\"\nunknown_key = 1\n";
    }
    sampc::Config config;
    std::string error;
    CHECK(config.loadFromFile(path, error));
    CHECK(config.ramSizeMb == 32);
    CHECK(config.headless);
    CHECK(config.windowWidth == 800);
    CHECK(config.logFile == "out.log");
    std::remove(path.c_str());

    // Плохой тип значения — ошибка с номером строки, а не молча.
    {
        std::ofstream out(path);
        out << "ram_mb = \"big\"\n";
    }
    sampc::Config bad;
    CHECK(!bad.loadFromFile(path, error));
    CHECK(error.find("line 1") != std::string::npos);
    std::remove(path.c_str());
}

void testLoggerFile() {
    const std::string path = "sampc_test.log";
    CHECK(sampc::Logger::setLogFile(path));
    sampc::Logger::info("marker-stage1");
    sampc::Logger::closeLogFile();

    std::ifstream in(path);
    std::ostringstream contents;
    contents << in.rdbuf();
    CHECK(contents.str().find("marker-stage1") != std::string::npos);
    CHECK(contents.str().find("[INFO]") != std::string::npos);
    std::remove(path.c_str());
}

}  // namespace

int main() {
    testMemoryBus();
    testPortBus();
    testInterrupts();
    testMachineTickHalts();
    testGuestOutputProgram();
    testCallStackProgram();
    test32BitOperandProgram();
    testShiftProgram();
    testInvalidOpcode();
    testPitAndPic();
    testPicPriorityMaskCascade();
    testRtc();
    testPs2Controller();
    testVgaText();
    testDma();
    testBiosBootAndKeyboard();
    testConfigFile();
    testLoggerFile();

    if (g_failures == 0) {
        std::cout << "sampc smoke tests: all passed\n";
        return 0;
    }
    std::cerr << "sampc smoke tests: " << g_failures << " failure(s)\n";
    return 1;
}
