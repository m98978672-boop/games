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
#include <cstring>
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
    CHECK(text.find("SamPC BIOS stage5") != std::string::npos);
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


// Минимальный загрузочный сектор: печатает строку через INT 10h и HLT.
std::vector<sampc::u8> makeBootSector(const char* message) {
    std::vector<sampc::u8> sector(512, 0);
    const sampc::u8 code[] = {0x31, 0xC0,              // xor ax,ax
                       0x8E, 0xD8,              // mov ds,ax
                       0xBE, 0x20, 0x7C,        // mov si,0x7C20
                       0xAC,                    // lodsb
                       0x84, 0xC0,              // test al,al
                       0x74, 0x06,              // jz done
                       0xB4, 0x0E,              // mov ah,0x0E
                       0xCD, 0x10,              // int 0x10
                       0xEB, 0xF5,              // jmp loop
                       0xF4,                    // done: hlt
                       0xEB, 0xFD};             // jmp done
    std::memcpy(sector.data(), code, sizeof(code));
    std::memcpy(&sector[0x20], message, std::strlen(message));
    sector[510] = 0x55;
    sector[511] = 0xAA;
    return sector;
}

void testPciAndIdePorts() {
    sampc::Config config;
    config.ramSizeMb = 16;
    sampc::Machine machine(config);

    std::vector<sampc::u8> hd(8 * 512, 0);
    for (int i = 0; i < 512; ++i) hd[2 * 512 + i] = static_cast<sampc::u8>(0x10 + i);
    std::memcpy(&hd[2 * 512], "HELLOIDE", 8);
    machine.attachHardDiskBytes(hd);

    std::vector<sampc::u8> cd(3 * 2048, 0);
    std::memcpy(&cd[2 * 2048], "CDSECTOR", 8);
    machine.attachCdRomBytes(cd);
    machine.reset();

    auto& ports = machine.portBus();
    const auto pciRead32 = [&ports](int dev, int fn, int reg) -> sampc::u32 {
        const sampc::u32 addr = 0x80000000u | (static_cast<sampc::u32>(dev) << 11) |
                                (static_cast<sampc::u32>(fn) << 8) | static_cast<sampc::u32>(reg);
        ports.write8(0xCF8, static_cast<sampc::u8>(addr));
        ports.write8(0xCF9, static_cast<sampc::u8>(addr >> 8));
        ports.write8(0xCFA, static_cast<sampc::u8>(addr >> 16));
        ports.write8(0xCFB, static_cast<sampc::u8>(addr >> 24));
        return static_cast<sampc::u32>(ports.read8(0xCFC)) |
               (static_cast<sampc::u32>(ports.read8(0xCFD)) << 8) |
               (static_cast<sampc::u32>(ports.read8(0xCFE)) << 16) |
               (static_cast<sampc::u32>(ports.read8(0xCFF)) << 24);
    };

    CHECK(pciRead32(0, 0, 0x00) == 0x12378086u);   // 440FX
    CHECK(pciRead32(1, 0, 0x00) == 0x70008086u);   // PIIX3 ISA
    CHECK(pciRead32(1, 1, 0x00) == 0x70108086u);   // PIIX3 IDE
    CHECK((pciRead32(1, 1, 0x20) & 0xFFFFFFFCu) == 0xC000u);  // BAR4
    CHECK(pciRead32(5, 0, 0x00) == 0xFFFFFFFFu);   // нет такой функции

    // IDENTIFY DEVICE (primary master).
    ports.write8(0x1F6, 0xE0);
    CHECK(ports.read8(0x1F2) == 0x01);             // ATA-подпись
    ports.write8(0x1F7, 0xEC);
    CHECK((ports.read8(0x3F6) & 0x08) != 0);       // DRQ
    std::array<sampc::u16, 256> identify{};
    for (auto& word : identify) word = ports.read16(0x1F0);
    CHECK((identify[60] | (identify[61] << 16)) == 8);  // всего секторов LBA28
    CHECK(identify[3] == 16 && identify[6] == 63);      // геометрия 16/63

    // READ SECTORS (LBA28) сектора 2.
    ports.write8(0x1F6, 0xE0);
    ports.write8(0x1F1, 0);
    ports.write8(0x1F2, 1);
    ports.write8(0x1F3, 2);
    ports.write8(0x1F4, 0);
    ports.write8(0x1F5, 0);
    ports.write8(0x1F7, 0x20);
    CHECK((ports.read8(0x3F6) & 0x08) != 0);
    std::string readBack;
    for (int i = 0; i < 4; ++i) {
        const sampc::u16 w = ports.read16(0x1F0);
        readBack += static_cast<char>(w & 0xFF);
        readBack += static_cast<char>(w >> 8);
    }
    CHECK(readBack == "HELLOIDE");
    for (int i = 4; i < 256; ++i) (void)ports.read16(0x1F0);
    CHECK((ports.read8(0x3F6) & 0x01) == 0);       // без ERR

    // WRITE SECTORS сектора 3 и чтение обратно из образа.
    ports.write8(0x1F6, 0xE0);
    ports.write8(0x1F2, 1);
    ports.write8(0x1F3, 3);
    ports.write8(0x1F7, 0x30);
    for (int i = 0; i < 256; ++i) ports.write16(0x1F0, static_cast<sampc::u16>(0xA500 + i));
    const sampc::DiskImage* image = machine.ide().diskImage(0, 0);
    CHECK(image != nullptr);
    std::array<sampc::u8, 512> sector{};
    CHECK(image->readSector(3, sector.data()));
    CHECK(sector[0] == 0x00 && sector[1] == 0xA5);
    CHECK((sector[2] | (sector[3] << 8)) == 0xA501);

    // READ SECTORS EXT (LBA48, двухзаписные регистры) сектора 2.
    ports.write8(0x1F6, 0xE0);
    ports.write8(0x1F1, 0); ports.write8(0x1F2, 0); ports.write8(0x1F3, 0);
    ports.write8(0x1F4, 0); ports.write8(0x1F5, 0);
    ports.write8(0x1F1, 0); ports.write8(0x1F2, 1); ports.write8(0x1F3, 2);
    ports.write8(0x1F4, 0); ports.write8(0x1F5, 0);
    ports.write8(0x1F7, 0x24);
    CHECK((ports.read8(0x3F6) & 0x08) != 0);
    CHECK(ports.read16(0x1F0) == static_cast<sampc::u16>('H' | ('E' << 8)));

    // ATAPI: подпись, IDENTIFY PACKET, READ(10) сектора 2 на 2048 байт.
    ports.write8(0x176, 0xA0);
    CHECK(ports.read8(0x172) == 0x14 && ports.read8(0x173) == 0xEB);
    ports.write8(0x177, 0xA1);
    CHECK((ports.read16(0x170) & 0x8000) != 0);
    ports.write8(0x176, 0xA0);
    ports.write8(0x171, 0);
    ports.write8(0x172, 8);                        // 2048 байт за прерывание
    ports.write8(0x177, 0xA0);                     // PACKET
    const std::array<sampc::u8, 12> packet = {0x28, 0, 0, 0, 0, 2, 0, 0, 1, 0, 0, 0};
    for (int i = 0; i < 6; ++i) {
        ports.write16(0x170, static_cast<sampc::u16>(packet[2 * i] | (packet[2 * i + 1] << 8)));
    }
    CHECK((ports.read8(0x376) & 0x08) != 0);       // DRQ данных
    std::string cdText;
    for (int i = 0; i < 4; ++i) {
        const sampc::u16 w = ports.read16(0x170);
        cdText += static_cast<char>(w & 0xFF);
        cdText += static_cast<char>(w >> 8);
    }
    CHECK(cdText == "CDSECTOR");

    // Bus-master DMA: READ DMA сектора 2 в память через PRD.
    machine.memoryBus().write32(0x21000, 0x20000);
    machine.memoryBus().write32(0x21004, 512u | 0x80000000u);
    ports.write8(0xC004, 0x00);
    ports.write8(0xC005, 0x10);
    ports.write8(0xC006, 0x02);
    ports.write8(0xC007, 0x00);                    // PRD = 0x21000
    ports.write8(0x1F6, 0xE0);
    ports.write8(0x1F2, 1);
    ports.write8(0x1F3, 2);
    ports.write8(0x1F7, 0xC8);                     // READ DMA -> pending
    ports.write8(0xC000, 0x09);                    // старт BM
    CHECK(machine.memoryBus().read8(0x20000) == static_cast<sampc::u8>('H'));
    CHECK((ports.read8(0xC002) & 0x04) != 0);      // бит прерывания BMIDE
}

void testBiosBootsHardDisk() {
    sampc::Config config;
    config.ramSizeMb = 16;
    sampc::Machine machine(config);
    std::vector<sampc::u8> hd(16 * 512, 0);
    const auto mbr = makeBootSector("SamPC MBR boot OK");
    std::memcpy(hd.data(), mbr.data(), 512);       // сектор 0 = MBR
    machine.attachHardDiskBytes(hd);
    machine.reset();
    for (int i = 0; i < 200; ++i) machine.tick(100000);
    CHECK(!machine.cpu().faulted());
    CHECK(machineText(machine).find("SamPC MBR boot OK") != std::string::npos);
    CHECK(machine.cpu().registers().segment(sampc::SegReg::CS) == 0);
}

void testBiosBootsCdRom() {
    sampc::Config config;
    config.ramSizeMb = 16;
    sampc::Machine machine(config);
    std::vector<sampc::u8> iso(20 * 2048, 0);
    // Сектор 17 - загрузочная запись El Torito (каталог на секторе 18).
    sampc::u8* descriptor = &iso[17 * 2048];
    std::memcpy(descriptor + 1, "CD001", 5);
    std::memcpy(descriptor + 7, "EL TORITO SPECIFICATION", 23);
    const sampc::u32 catalogLba = 18;
    std::memcpy(descriptor + 0x47, &catalogLba, 4);
    // Сектор 18 - каталог: validation entry + загрузочная запись.
    sampc::u8* catalog = &iso[18 * 2048];
    catalog[0] = 0x01;                             // validation entry
    catalog[28] = 0xAA; catalog[29] = 0x55;        // контрольная сумма (сумма слов = 0)
    catalog[30] = 0x55; catalog[31] = 0xAA;
    sampc::u8* entry = catalog + 32;
    entry[0] = 0x88;                               // загрузочная
    entry[1] = 0x00;                               // без эмуляции
    entry[6] = 1;                                  // 1 виртуальный сектор
    const sampc::u32 bootLba = 19;
    std::memcpy(entry + 8, &bootLba, 4);
    // Сектор 19 - образ загрузки (первый сектор 512 - код).
    const auto boot = makeBootSector("SamPC CD boot OK");
    std::memcpy(&iso[19 * 2048], boot.data(), boot.size());

    machine.attachCdRomBytes(iso);
    machine.reset();
    for (int i = 0; i < 400; ++i) machine.tick(100000);
    CHECK(!machine.cpu().faulted());
    CHECK(machineText(machine).find("SamPC CD boot OK") != std::string::npos);
    CHECK(machine.cpu().registers().segment(sampc::SegReg::CS) == 0x07C0);
}

// Гость дёргает INT 13h: AH=42h (ext read), AH=02h (CHS), AH=08h (params).
// Программа собрана GNU as из исходника в комментарии к массиву.
void testBiosInt13Guest() {
    sampc::Config config;
    config.ramSizeMb = 16;
    sampc::Machine machine(config);
    std::vector<sampc::u8> hd(16 * 512, 0);        // без сигнатуры: BIOS не грузится сам
    std::memcpy(&hd[2 * 512], "SECTOR2!", 8);
    machine.attachHardDiskBytes(hd);
    machine.reset();
    for (int i = 0; i < 40; ++i) machine.tick(100000);

    // Пакет AH=42h по 0:300: 1 сектор с LBA2 в буфер 2000:0000.
    machine.memoryBus().write8(0x300, 0x10);
    machine.memoryBus().write16(0x302, 1);
    machine.memoryBus().write16(0x304, 0x0000);
    machine.memoryBus().write16(0x306, 0x2000);
    machine.memoryBus().write16(0x308, 2);
    machine.memoryBus().write16(0x30A, 0);

    // xchg ax,ax
    //   xor ax,ax; mov ds,ax; mov si,0x300; mov dl,0x80; mov ah,0x42; int 0x13; jc fail
    //   mov ax,0x2000; mov es,ax; xor di,di; mov al,es:[di]; cmp al,'S'; jne fail
    //   mov ax,0x2100; mov es,ax; xor bx,bx; mov ah,0x02; mov al,1
    //   mov ch,0; mov cl,3; mov dh,0; mov dl,0x80; int 0x13; jc fail
    //   xor di,di; mov al,es:[di]; cmp al,'S'; jne fail
    //   mov ah,0x08; mov dl,0x80; int 0x13; jc fail; cmp dh,15; jne fail; cmp cl,63; jne fail
    //   mov al,'P'; out 0xE9,al; hlt
    // fail: mov al,'F'; out 0xE9,al; hlt
    const std::vector<sampc::u8> guest = {0x31, 0xC0, 0x8E, 0xD8, 0xBE, 0x00, 0x03, 0xB2, 0x80, 0xB4, 0x42, 0xCD, 0x13, 0x72, 0x45, 0xB8, 0x00, 0x20, 0x8E, 0xC0, 0x31, 0xFF, 0x26, 0x8A, 0x05, 0x3C, 0x53, 0x75, 0x37, 0xB8, 0x00, 0x21, 0x8E, 0xC0, 0x31, 0xDB, 0xB4, 0x02, 0xB0, 0x01, 0xB5, 0x00, 0xB1, 0x03, 0xB6, 0x00, 0xB2, 0x80, 0xCD, 0x13, 0x72, 0x20, 0x31, 0xFF, 0x26, 0x8A, 0x05, 0x3C, 0x53, 0x75, 0x17, 0xB4, 0x08, 0xB2, 0x80, 0xCD, 0x13, 0x72, 0x0F, 0x80, 0xFE, 0x0F, 0x75, 0x0A, 0x80, 0xF9, 0x3F, 0x75, 0x05, 0xB0, 0x50, 0xE6, 0xE9, 0xF4, 0xB0, 0x46, 0xE6, 0xE9, 0xF4};
    for (std::size_t i = 0; i < guest.size(); ++i) {
        machine.memoryBus().write8(0x10000 + i, guest[i]);
    }
    auto& regs = machine.cpu().registers();
    regs.segment(sampc::SegReg::CS) = 0x1000;
    regs.rip = 0;
    regs.segment(sampc::SegReg::SS) = 0;
    regs.reg(sampc::GpReg::RSP) = 0x9000;
    regs.segment(sampc::SegReg::DS) = 0;
    regs.segment(sampc::SegReg::ES) = 0;

    for (int i = 0; i < 300 && machine.debugConsole().output().empty() &&
                    !machine.cpu().faulted();
         ++i) {
        machine.tick(100000);
    }
    CHECK(!machine.cpu().faulted());
    CHECK(machine.debugConsole().output() == "P");
}

// Регрессия: ближний прыжок назад (E9 rel16) точно попадает в цель.
void testNearJumpBackward() {
    sampc::Config config;
    config.ramSizeMb = 1;
    sampc::Machine machine(config);
    setupProgram(machine);
    loadBytes(machine, 0, {
        0xB8, 0x03, 0x00,        // mov ax,3
        0x48,                    // loop: dec ax
        0x74, 0x03,              // jz done
        0xE9, 0xFA, 0xFF,        // jmp loop (rel16 = -6)
        0xEB, 0xFE,              // done: jmp done
    });
    runUntilStop(machine.cpu());
    CHECK(!machine.cpu().faulted());
    CHECK(machine.cpu().registers().rip == 9);
    CHECK((machine.cpu().registers().reg(sampc::GpReg::RAX) & 0xFFFF) == 0);
}

void testConfigFile() {
    const std::string path = "sampc_test.cfg";
    {
        std::ofstream out(path);
        out << "[machine]\nram_mb = 32\nheadless = true\ndisk_image = \"disk.raw\"\ncd_image = \"install.iso\"\ndisk_readonly = true\n"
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
    CHECK(config.diskImage == "disk.raw");
    CHECK(config.cdImage == "install.iso");
    CHECK(config.diskReadonly);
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

// Этап 5: защищённый режим, пейджинг, #PF, CPUID и SYSENTER/SYSEXIT.
// Гость на 0x1000: real-mode старт -> GDT -> PM32 -> 'A'; CPUID leaf1
// (PAE|APIC в EDX) -> 'C'; SYSENTER в обработчик -> 'S', SYSEXIT -> 'Y';
// пейджинг (тождественная проекция 0..4 МиБ) -> 'F'; обращение на
// 0x800000 -> #PF, обработчик печатает 'H' и пропускает инструкцию;
// финал 'P' + HLT. Итоговая строка вывода: "ACSYFHP".
void testProtectedModePagingSysenter() {
    sampc::Config config;
    config.ramSizeMb = 16;
    sampc::Machine machine(config);
    machine.reset();
    auto& regs = machine.cpu().registers();
    regs.segment(sampc::SegReg::CS) = 0;
    regs.segment(sampc::SegReg::DS) = 0;
    regs.segment(sampc::SegReg::SS) = 0;
    regs.reg(sampc::GpReg::RSP) = 0x8000;
    regs.rip = 0x1000;

    std::vector<sampc::u8> prog;
    const auto emit = [&prog](std::initializer_list<int> bytes) {
        for (int b : bytes) prog.push_back(static_cast<sampc::u8>(b));
    };
    // real mode
    emit({0xFA});                         // cli
    emit({0x31, 0xC0});                   // xor ax,ax
    emit({0x8E, 0xD8});                   // mov ds,ax
    emit({0x8E, 0xC0});                   // mov es,ax
    emit({0x0F, 0x01, 0x16, 0x00, 0x20}); // lgdt [0x2000]
    emit({0x0F, 0x20, 0xC0});             // mov eax,cr0
    emit({0x83, 0xC8, 0x01});             // or eax,1
    emit({0x0F, 0x22, 0xC0});             // mov cr0,eax
    emit({0x66, 0xEA, 0x1D, 0x10, 0x00, 0x00, 0x08, 0x00});  // ljmp 0x08:0x101D
    // PM32 @0x101C
    emit({0x66, 0xB8, 0x10, 0x00});       // mov ax,0x10
    emit({0x8E, 0xD8});                   // mov ds,ax
    emit({0x8E, 0xC0});                   // mov es,ax
    emit({0x8E, 0xD0});                   // mov ss,ax
    emit({0xBC, 0x00, 0x00, 0x09, 0x00}); // mov esp,0x90000
    emit({0xB0, 0x41, 0xE6, 0xE9});       // 'A'
    emit({0xB8, 0x01, 0x00, 0x00, 0x00}); // mov eax,1
    emit({0x0F, 0xA2});                   // cpuid
    emit({0xF7, 0xC2, 0x40, 0x02, 0x00, 0x00});  // test edx,0x240 (PAE|APIC)
    emit({0x74, 0x91});                   // jz fail (0x10D0)
    emit({0xB0, 0x43, 0xE6, 0xE9});       // 'C'
    // SYSENTER_MSRS: CS=0x08, ESP=0x98000, EIP=0x10A0
    emit({0xB9, 0x74, 0x01, 0x00, 0x00, 0xB8, 0x08, 0x00, 0x00, 0x00, 0x31, 0xD2, 0x0F, 0x30});
    emit({0xB9, 0x75, 0x01, 0x00, 0x00, 0xB8, 0x00, 0x80, 0x09, 0x00, 0x31, 0xD2, 0x0F, 0x30});
    emit({0xB9, 0x76, 0x01, 0x00, 0x00, 0xB8, 0xA0, 0x10, 0x00, 0x00, 0x31, 0xD2, 0x0F, 0x30});
    emit({0x0F, 0x34});                   // sysenter
    emit({0xB0, 0x59, 0xE6, 0xE9});       // 'Y' @0x106F
    emit({0x0F, 0x01, 0x1D, 0x06, 0x20, 0x00, 0x00});  // lidt [0x2006] (32-бит: rm=101, disp32)
    emit({0xB8, 0x00, 0x10, 0x02, 0x00}); // mov eax,0x21000
    emit({0x0F, 0x22, 0xD8});             // mov cr3,eax
    emit({0x0F, 0x20, 0xC0});             // mov eax,cr0
    emit({0x0D, 0x00, 0x00, 0x00, 0x80}); // or eax,0x80000000
    emit({0x0F, 0x22, 0xC0});             // mov cr0,eax
    emit({0xB0, 0x46, 0xE6, 0xE9});       // 'F'
    emit({0xA1, 0x00, 0x00, 0x80, 0x00}); // mov eax,[0x800000] -> #PF
    emit({0xB0, 0x50, 0xE6, 0xE9});       // 'P'
    emit({0xF4});                         // hlt
    prog.resize(0xA0, 0);
    // обработчик SYSENTER @0x10A0
    emit({0xB0, 0x53, 0xE6, 0xE9});       // 'S'
    emit({0xB9, 0x6F, 0x10, 0x00, 0x00}); // mov ecx,0x106F (возврат)
    emit({0xBA, 0x00, 0x00, 0x09, 0x00}); // mov edx,0x90000 (новый ESP)
    emit({0x0F, 0x35});                   // sysexit
    prog.resize(0xC0, 0);
    // обработчик #PF @0x10C0
    emit({0xB0, 0x48, 0xE6, 0xE9});       // 'H'
    emit({0x58});                         // pop eax (error code #PF)
    emit({0x83, 0x04, 0x24, 0x05});       // add dword [esp],5 (пропуск mov eax,[...])
    emit({0xCF});                         // iret
    prog.resize(0xD0, 0);
    emit({0xB0, 0x21, 0xE6, 0xE9, 0xF4}); // fail: '!' + hlt
    loadBytes(machine, 0x1000, prog);

    auto& bus = machine.memoryBus();
    // GDTR/IDTR и GDT (база 0x2010, 5 записей)
    bus.write16(0x2000, 0x27);
    bus.write32(0x2002, 0x2010);
    bus.write16(0x2006, 0x07FF);
    bus.write32(0x2008, 0x3000);
    const auto desc = [&bus](sampc::PhysAddr at, sampc::u8 access) {
        bus.write16(at, 0xFFFF);
        bus.write32(at + 2, 0);
        bus.write8(at + 5, access);
        bus.write8(at + 6, 0xCF);
        bus.write8(at + 7, 0);
    };
    desc(0x2018, 0x9B);   // entry1: код32 DPL0 (0x08)
    desc(0x2020, 0x93);   // entry2: данные32 DPL0 (0x10)
    desc(0x2028, 0x9B);   // entry3: код32 DPL0 (0x18, цель SYSEXIT CS)   // entry3: код32 DPL3 (0x18, SYSEXIT CS)
    desc(0x2030, 0x93);   // entry4: данные32 DPL0 (0x20, цель SYSEXIT SS)   // entry4: данные32 DPL3 (0x20, SYSEXIT SS)
    // IDT: только гейт 14 (база IDT 0x3000)
    bus.write16(0x3070, 0x10C0);
    bus.write16(0x3072, 0x0008);
    bus.write8(0x3074, 0);
    bus.write8(0x3075, 0x8E);
    bus.write16(0x3076, 0);
    // Страницы: PD@0x21000 -> PT@0x22000, тождественно 0..4 МиБ
    bus.write32(0x21000, 0x22003);
    for (sampc::u32 i = 0; i < 1024; ++i) {
        bus.write32(0x22000 + i * 4, (i << 12) | 7u);
    }

    {
        std::vector<sampc::u64> trace;
        machine.cpu().setTraceHook([&trace](const sampc::Cpu& c) {
            trace.push_back(c.registers().rip);
            if (trace.size() > 60) trace.erase(trace.begin());
        });
        runUntilStop(machine.cpu());
        machine.cpu().setTraceHook(nullptr);
        std::cerr << "trace tail:";
        for (sampc::u64 r : trace) std::cerr << ' ' << std::hex << r << std::dec;
        std::cerr << "\n";
    }
    if (machine.debugConsole().output() != "ACSYFHP") {
        std::cerr << "PM guest out=[" << machine.debugConsole().output()
                  << "] state=" << static_cast<int>(machine.cpu().state())
                  << " faultRip=0x" << std::hex << machine.cpu().faultAddress()
                  << " rip=0x" << machine.cpu().registers().rip << std::dec << "\n";
    }
    CHECK(machine.debugConsole().output() == "ACSYFHP");
    CHECK(machine.cpu().protectedMode());
    CHECK(machine.cpu().pagingActive());
    CHECK(!machine.cpu().faulted());
    CHECK(machine.cpu().instructionsExecuted() > 0);
}

// Этап 5: APIC-стек, HPET и ACPI-таблицы/PM-порты на уровне устройств.
void testApicHpetAcpi() {
    sampc::Config config;
    config.ramSizeMb = 16;
    sampc::Machine machine(config);
    machine.reset();
    auto& bus = machine.memoryBus();

    // --- RSDP в EBDA ---
    const char rsdpSig[] = "RSD PTR ";
    for (int i = 0; i < 8; ++i) {
        CHECK(bus.read8(0x9FC00 + i) == static_cast<sampc::u8>(rsdpSig[i]));
    }
    const sampc::u32 rsdtAddr = bus.read32(0x9FC00 + 16);
    CHECK(rsdtAddr != 0);
    CHECK(bus.read8(rsdtAddr) == 'R' && bus.read8(rsdtAddr + 1) == 'S' &&
          bus.read8(rsdtAddr + 2) == 'D' && bus.read8(rsdtAddr + 3) == 'T');
    const sampc::u32 rsdtLen = bus.read32(rsdtAddr + 4);
    bool sawMadt = false;
    for (sampc::u32 off = 36; off + 4 <= rsdtLen; off += 4) {
        const sampc::u32 table = bus.read32(rsdtAddr + off);
        if (bus.read8(table) == 'A' && bus.read8(table + 1) == 'P' &&
            bus.read8(table + 2) == 'I' && bus.read8(table + 3) == 'C') {
            sawMadt = true;
            CHECK(bus.read32(table + 36) == 0xFEE00000u);  // адрес LAPIC
            CHECK(bus.read32(table + 40) == 1u);           // PCAT_COMPAT
        }
    }
    CHECK(sawMadt);

    // --- SMBIOS EP в ROM ---
    CHECK(bus.read8(0xFE000) == '_' && bus.read8(0xFE001) == 'S' &&
          bus.read8(0xFE002) == 'M' && bus.read8(0xFE003) == '_');
    CHECK(bus.read8(0xFE010) == '_' && bus.read8(0xFE011) == 'D' &&
          bus.read8(0xFE012) == 'M' && bus.read8(0xFE013) == 'I');

    // --- LAPIC: ID, SIV enable, ICR self-delivery ---
    CHECK(bus.read32(0xFEE00020) == 0x100u);        // ID=0, версия 1<<8
    bus.write32(0xFEE000F0, 0x1FF);                 // SIV: enable | вектор 0xFF
    bus.write32(0xFEE00080, 0);                     // TPR=0
    bus.write32(0xFEE00350, 0x40);                  // LVT0: вектор 0x40, без маски
    bus.write32(0xFEE00310, 0);                     // ICR high: адресат 0
    bus.write32(0xFEE00300, 0x40040);               // ICR low: fixed, shorthand=self
    CHECK(machine.lapic().peekInterrupt() == 0x40);
    CHECK(machine.lapic().pollInterrupt() == 0x40);
    bus.write32(0xFEE000B0, 0);                     // EOI
    CHECK(machine.lapic().peekInterrupt() == -1);

    // --- IOAPIC: RTE0 (пин 0 -> вектор 0x41) ---
    bus.write32(0xFEC00000, 0x10);                  // IOREGSEL = RTE0 low
    CHECK((bus.read32(0xFEC00010) & 0x10000u) != 0);  // замаскирована по умолчанию
    bus.write32(0xFEC00010, 0x41);
    bus.write32(0xFEC00000, 0x11);
    bus.write32(0xFEC00010, 0);
    machine.ioapic().pinRising(0);
    CHECK(machine.lapic().peekInterrupt() == 0x41);
    CHECK(machine.lapic().pollInterrupt() == 0x41);
    bus.write32(0xFEE000B0, 0);
    CHECK(machine.lapic().peekInterrupt() == -1);

    // --- HPET: таймер 0 периодически бьёт в пин 2 -> вектор 0x42 ---
    bus.write32(0xFEC00000, 0x14);                  // RTE2 low
    bus.write32(0xFEC00010, 0x42);
    bus.write32(0xFEC00000, 0x15);
    bus.write32(0xFEC00010, 0);
    bus.write32(0xFED00108, 1000);                  // компаратор таймера 0
    bus.write32(0xFED00100, 0x0C);                  // enable | periodic
    bus.write32(0xFED00010, 1);                     // GEN_CONF: счётчик включён
    machine.hpet().tick(100000);
    CHECK(machine.lapic().peekInterrupt() == 0x42);
    CHECK(machine.lapic().pollInterrupt() == 0x42);
    bus.write32(0xFEE000B0, 0);
    CHECK(machine.lapic().peekInterrupt() == -1);

    // --- ACPI PM: SCI_EN и SMI_CMD ---
    auto& ports = machine.portBus();
    CHECK((ports.read8(0x404) & 1) == 1);           // SCI_EN поднят по умолчанию
    ports.write8(0xB2, 0xF1);  // ACPI_DISABLE
    CHECK((ports.read8(0x404) & 1) == 0);
    ports.write8(0xB2, 0xF0);  // ACPI_ENABLE
    CHECK((ports.read8(0x404) & 1) == 1);
}


// Этап 5 (добивка): маршрутизация PCI-прерываний IDE через PIIX3.
// BIOS POST программирует PIRQ-регистры; IDENTIFY с nIEN=0 поднимает
// INTA -> свиззл в PIRQB -> IRQ11 -> PIC (vector 0x73) и IOAPIC
// (RTE пина 11 -> LAPIC vector 0x43). Чтение status снимает линию.
void testPciIrqRouting() {
    sampc::Config config;
    config.ramSizeMb = 16;
    sampc::Machine machine(config);
    machine.reset();
    // Прогоняем BIOS POST: должны запрограммироваться регистры PIIX3.
    for (int i = 0; i < 300; ++i) {
        machine.tick(100000);
    }
    CHECK(machine.pciBus().readConfigByte(1, 0, 0x60) == 10);
    CHECK(machine.pciBus().readConfigByte(1, 0, 0x61) == 11);
    CHECK(machine.pciBus().readConfigByte(1, 0, 0x62) == 9);
    CHECK(machine.pciBus().readConfigByte(1, 0, 0x63) == 5);
    CHECK(machine.pciBus().readConfigByte(1, 0, 0x4D) == 0x20);
    CHECK(machine.pciBus().readConfigByte(1, 0, 0x4E) == 0x0E);
    CHECK(machine.pciBus().readConfigByte(1, 1, 0x3C) == 11);

    // Диск для IDENTIFY.
    std::vector<sampc::u8> image(512 * 8, 0);
    machine.attachHardDiskBytes(image);

    auto& bus = machine.memoryBus();
    auto& ports = machine.portBus();
    bus.write32(0xFEE000F0, 0x1FF);  // LAPIC SIV enable
    bus.write32(0xFEC00000, 0x26);   // IOAPIC IOREGSEL: RTE11 low
    bus.write32(0xFEC00010, 0x43);   // вектор 0x43, fixed, edge
    bus.write32(0xFEC00000, 0x27);
    bus.write32(0xFEC00010, 0);

    ports.write8(0xA1, static_cast<sampc::u8>(ports.read8(0xA1) & ~0x08));  // снять маску IRQ11
    ports.write8(0x21, static_cast<sampc::u8>(ports.read8(0x21) | 0x01));   // замаскировать IRQ0 (таймер выше по приоритету)
    ports.write8(0x3F6, 0x00);       // device control: nIEN=0
    ports.write8(0x1F7, 0xEC);       // IDENTIFY
    CHECK(machine.lapic().peekInterrupt() == 0x43);
    CHECK(machine.pic().peekInterrupt() == 0x73);  // IRQ11: slave base 0x70+3
    CHECK(machine.lapic().pollInterrupt() == 0x43);
    bus.write32(0xFEE000B0, 0);      // LAPIC EOI
    CHECK(machine.lapic().peekInterrupt() == -1);

    (void)ports.read8(0x1F7);        // статус снимает INTRQ
    CHECK(machine.pic().peekInterrupt() == 0x73);  // PIC IRR защёлкнут поднятием линии
}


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
    testPciAndIdePorts();
    testBiosBootsHardDisk();
    testBiosBootsCdRom();
    testBiosInt13Guest();
    testNearJumpBackward();
    testConfigFile();
    testLoggerFile();
    testProtectedModePagingSysenter();
    testApicHpetAcpi();
    testPciIrqRouting();

    if (g_failures == 0) {
        std::cout << "sampc smoke tests: all passed\n";
        return 0;
    }
    std::cerr << "sampc smoke tests: " << g_failures << " failure(s)\n";
    return 1;
}
