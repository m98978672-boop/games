#include "sampc/devices/pci_bus.hpp"

namespace sampc {
namespace {
constexpr u32 kIoFlag = 0x1u;
}  // namespace

void PciBus::addFunction(int device, int function, const Identity& identity,
                         const std::array<BarSpec, 6>& bars) {
    Function fn;
    fn.bars = bars;

    const auto put16 = [&fn](u8 offset, u16 value) {
        fn.config[offset] = static_cast<u8>(value & 0xFF);
        fn.config[offset + 1] = static_cast<u8>(value >> 8);
    };
    const auto put32 = [&](u8 offset, u32 value) {
        put16(offset, static_cast<u16>(value & 0xFFFF));
        put16(static_cast<u8>(offset + 2), static_cast<u16>(value >> 16));
    };

    put16(0x00, identity.vendorId);
    put16(0x02, identity.deviceId);
    // Command/Status остаются 0 после сброса (как у железа после power-on).
    fn.config[0x08] = identity.revision;
    fn.config[0x09] = identity.progIf;
    fn.config[0x0A] = identity.subclass;
    fn.config[0x0B] = identity.classCode;
    put16(0x2C, identity.subsystemVendor);
    put16(0x2E, identity.subsystemId);
    fn.config[0x3C] = identity.interruptLine;
    fn.config[0x3D] = identity.interruptPin;
    for (int i = 0; i < 6; ++i) {
        if (bars[i].defaultValue != 0 || bars[i].writeMask != 0) {
            put32(static_cast<u8>(0x10 + i * 4), bars[i].defaultValue);
        }
    }
    fn.defaults = fn.config;
    functions_[Key{device, function}] = std::move(fn);
}

PciBus::Function* PciBus::find(int device, int function) {
    auto it = functions_.find(Key{device, function});
    return it == functions_.end() ? nullptr : &it->second;
}

const PciBus::Function* PciBus::find(int device, int function) const {
    auto it = functions_.find(Key{device, function});
    return it == functions_.end() ? nullptr : &it->second;
}

void PciBus::setBarWriteCallback(int device, int function, int barIndex, BarWriteCallback callback) {
    if (Function* fn = find(device, function)) {
        fn->barCallbacks[static_cast<std::size_t>(barIndex)] = std::move(callback);
    }
}

bool PciBus::functionPresent(int device, int function) const {
    return find(device, function) != nullptr;
}

u8 PciBus::readConfigByte(int device, int function, u8 offset) const {
    const Function* fn = find(device, function);
    return fn ? fn->config[offset] : 0xFF;
}

u8 PciBus::writableMaskFor(const Function& fn, u8 offset) {
    if (offset >= 0x04 && offset <= 0x05) {
        return 0xFF;  // Command: гость включает IO/MEM/BusMaster сам
    }
    if (offset >= 0x06 && offset <= 0x07) {
        return 0xFF;  // Status: биты ошибок RW1C упрощённо хранятся как есть
    }
    if (offset == 0x3C || offset == 0x4D || offset == 0x4E ||
        (offset >= 0x60 && offset <= 0x63)) {
        return 0xFF;  // Interrupt Line, ELCR1/2, PIRQ-маршрутизация PIIX3
    }
    if (offset >= 0x10 && offset <= 0x27) {
        const int bar = (offset - 0x10) / 4;
        const int byteInBar = (offset - 0x10) % 4;
        return static_cast<u8>((fn.bars[static_cast<std::size_t>(bar)].writeMask >> (byteInBar * 8)) & 0xFF);
    }
    return 0;
}

void PciBus::routeInterrupt(int device, int function, int pin, bool asserted) {
    (void)function;
    if (!irqDeliver_ || pin < 1 || pin > 4) {
        return;
    }
    // Стандартный свиззл: PIRQ = (устройство + пин) mod 4, пин A=1.
    const int pirqIndex = (device + (pin - 1)) % 4;
    const u8 routing = readConfigByte(1, 0, static_cast<u8>(0x60 + pirqIndex));
    if ((routing & 0x80u) != 0) {
        return;  // линия отключена в регистре маршрутизации
    }
    irqDeliver_(routing & 0x0Fu, asserted);
}

void PciBus::writeConfigByte(int device, int function, u8 offset, u8 value) {
    Function* fn = find(device, function);
    if (!fn) {
        return;
    }
    const u8 mask = writableMaskFor(*fn, offset);
    if (mask == 0) {
        return;
    }
    fn->config[offset] = static_cast<u8>((fn->config[offset] & ~mask) | (value & mask));

    if (offset >= 0x10 && offset <= 0x27) {
        const int bar = (offset - 0x10) / 4;
        const int byteInBar = (offset - 0x10) % 4;
        if (byteInBar == 3 && fn->barCallbacks[static_cast<std::size_t>(bar)]) {
            const u32 barValue = readConfigDword(device, function,
                                                 static_cast<u8>(0x10 + bar * 4));
            fn->barCallbacks[static_cast<std::size_t>(bar)](barValue);
        }
    }
}

u16 PciBus::readConfigWord(int device, int function, u8 offset) const {
    return static_cast<u16>(readConfigByte(device, function, offset)) |
           (static_cast<u16>(readConfigByte(device, function, static_cast<u8>(offset + 1))) << 8);
}

u32 PciBus::readConfigDword(int device, int function, u8 offset) const {
    return static_cast<u32>(readConfigWord(device, function, offset)) |
           (static_cast<u32>(readConfigWord(device, function, static_cast<u8>(offset + 2))) << 16);
}

void PciBus::writeConfigWord(int device, int function, u8 offset, u16 value) {
    writeConfigByte(device, function, offset, static_cast<u8>(value & 0xFF));
    writeConfigByte(device, function, static_cast<u8>(offset + 1), static_cast<u8>(value >> 8));
}

void PciBus::writeConfigDword(int device, int function, u8 offset, u32 value) {
    writeConfigWord(device, function, offset, static_cast<u16>(value & 0xFFFF));
    writeConfigWord(device, function, static_cast<u8>(offset + 2), static_cast<u16>(value >> 16));
}

u32 PciBus::barValue(int device, int function, int barIndex) const {
    return readConfigDword(device, function, static_cast<u8>(0x10 + barIndex * 4));
}

void PciBus::reset() {
    for (auto& [key, fn] : functions_) {
        fn.config = fn.defaults;
    }
    // BAR-колбэки должны узнать дефолтные адреса после сброса.
    for (auto& [key, fn] : functions_) {
        for (int i = 0; i < 6; ++i) {
            if (fn.barCallbacks[static_cast<std::size_t>(i)]) {
                const u32 value = readConfigDword(key.first, key.second,
                                                  static_cast<u8>(0x10 + i * 4));
                fn.barCallbacks[static_cast<std::size_t>(i)](value);
            }
        }
    }
}

// ---------------- Хост-бридж: порты CF8/CFC ----------------

void PciHostBridge::reset() {
    latch_ = 0;
    bus_.reset();
}

bool PciHostBridge::decodeAddress(int& device, int& function, u8& regOffset, u8& byteInReg) const {
    if ((latch_ & 0x80000000u) == 0) {
        return false;  // бит ENABLE не установлен
    }
    if (((latch_ >> 16) & 0xFFu) != 0) {
        return false;  // шина не 0 - у нас её нет
    }
    device = static_cast<int>((latch_ >> 11) & 0x1Fu);
    function = static_cast<int>((latch_ >> 8) & 0x7u);
    regOffset = static_cast<u8>(latch_ & 0xFCu);
    byteInReg = static_cast<u8>(latch_ & 0x3u);
    return true;
}

u8 PciHostBridge::portRead8(u16 offset) {
    if (offset < 4) {
        return static_cast<u8>((latch_ >> (offset * 8)) & 0xFF);
    }
    if (offset < 8) {
        int device = 0;
        int function = 0;
        u8 reg = 0;
        u8 byteInReg = 0;
        if (!decodeAddress(device, function, reg, byteInReg)) {
            return 0xFF;
        }
        const u8 target = static_cast<u8>(reg + byteInReg + (offset - 4));
        return bus_.readConfigByte(device, function, target);
    }
    return 0xFF;
}

void PciHostBridge::portWrite8(u16 offset, u8 value) {
    if (offset < 4) {
        const u32 shift = static_cast<u32>(offset) * 8;
        latch_ = (latch_ & ~(0xFFu << shift)) | (static_cast<u32>(value) << shift);
        return;
    }
    if (offset < 8) {
        int device = 0;
        int function = 0;
        u8 reg = 0;
        u8 byteInReg = 0;
        if (!decodeAddress(device, function, reg, byteInReg)) {
            return;
        }
        const u8 target = static_cast<u8>(reg + byteInReg + (offset - 4));
        bus_.writeConfigByte(device, function, target, value);
    }
}

// ---------------- Стандартная плата ----------------

void register440fxHostBridge(PciBus& bus) {
    PciBus::Identity id;
    id.vendorId = 0x8086;
    id.deviceId = 0x1237;  // 440FX host bridge
    id.revision = 0x02;
    id.classCode = 0x06;
    id.subclass = 0x00;
    std::array<PciBus::BarSpec, 6> bars{};
    bus.addFunction(0, 0, id, bars);
}

void registerPiix3IsaBridge(PciBus& bus) {
    PciBus::Identity id;
    id.vendorId = 0x8086;
    id.deviceId = 0x7000;  // PIIX3 ISA bridge
    id.revision = 0x00;
    id.classCode = 0x06;
    id.subclass = 0x01;
    std::array<PciBus::BarSpec, 6> bars{};
    bus.addFunction(1, 0, id, bars);
}

}  // namespace sampc
