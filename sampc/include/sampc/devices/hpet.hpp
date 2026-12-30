#pragma once

#include "sampc/devices/io_apic.hpp"
#include "sampc/machine/device.hpp"

#include <array>

namespace sampc {

// HPET (MMIO 0xFED00000): главный счётчик и три компаратора.
// Таймер 0 маршрутизируется на линию IOAPIC 2 (legacy RTC), таймеры
// 1/2 — на линии 3/4; гость сам программирует RTE под нужный вывод.
// Счётчик идёт от гостевых циклов тика машины (масштаб условный,
// но монотонный: драйверы Windows используют его как часы).
class Hpet final : public IMemoryDevice {
public:
    explicit Hpet(IoApic* ioapic) : ioapic_(ioapic) { reset(); }

    void reset() override;
    void tick(u64 cycles) override;
    std::string_view name() const noexcept override { return "HPET"; }

    u64 baseAddress() const noexcept override { return kBase; }
    u64 size() const noexcept override { return kSize; }
    u8 read8(u64 offset) override;
    void write8(u64 offset, u8 value) override;

    u64 counter() const { return counter_; }

    static constexpr u64 kBase = 0xFED00000;
    static constexpr u64 kSize = 0x400;
    static constexpr int kTimerCount = 3;

private:
    struct Timer {
        u64 compare = 0;
        u64 period = 0;       // для периодического режима
        u32 intEnabled = 0;   // бит 2 конфига
        u32 intType = 0;      // бит 3 конфига (0 = по фронту/разово)
        u32 valSet = 0;       // бит 1: запись в компаратор задаёт период
    };

    u64 readReg64(u32 offset) const;
    void writeReg64(u32 offset, u64 value);
    void onCompareWrite(int index, u64 value);
    int timerPin(int index) const { return 2 + index; }

    IoApic* ioapic_;
    std::array<u8, kSize> shadow_{};  // сборка 64-битных записей из байтов
    u64 counter_ = 0;
    u32 generalConfig_ = 0;  // бит0 ENABLE_CNF, бит1 LEGACY_RT_CNF
    std::array<Timer, kTimerCount> timers_{};
};

}  // namespace sampc
