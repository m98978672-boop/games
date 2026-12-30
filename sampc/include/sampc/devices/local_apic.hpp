#pragma once

#include "sampc/machine/device.hpp"

#include <array>
#include <bitset>

namespace sampc {

// Локальный APIC (MMIO 0xFEE00000, одна страница). Этап 5: минимум,
// нужный ядру Windows 7 в APIC-режиме, — регистры ID/VERSION/TPR/EOI,
// LVT-таймер (one-shot и periodic), LINT0/1 и ERROR как хранилища,
// отправка межпроцессорных прерываний (ICR) самому себе, ISR/IRR.
// Доставка наружу — как у PIC: машина спрашивает pollInterrupt()
// между инструкциями CPU через общий interrupt hook.
class LocalApic final : public IMemoryDevice {
public:
    LocalApic() { reset(); }

    void reset() override;
    void tick(u64 cycles) override;
    std::string_view name() const noexcept override { return "Local APIC"; }

    u64 baseAddress() const noexcept override { return kBase; }
    u64 size() const noexcept override { return kSize; }
    u8 read8(u64 offset) override;
    void write8(u64 offset, u8 value) override;

    // Внешнее прерывание: ставит вектор в ожидание (вызов из IOAPIC/HPET).
    void requestInterrupt(int vector);
    // Забрать самое приоритетное ожидание с учётом TPR; -1, если пусто.
    int pollInterrupt();
    int peekInterrupt() const;
    bool isInService(int vector) const {
        return vector >= 0 && vector < 256 && inService_.test(static_cast<std::size_t>(vector));
    }
    bool hasPending(int vector) const {
        return vector >= 0 && vector < 256 && pending_.test(static_cast<std::size_t>(vector));
    }

    static constexpr u64 kBase = 0xFEE00000;
    static constexpr u64 kSize = 0x1000;

private:
    u32 readReg32(u32 offset) const;
    void onWriteReg32(u32 offset);

    static constexpr std::size_t kRegCount = 0x100;  // индекс = offset/16
    std::array<u32, kRegCount> regs_{};              // "тень" регистров RW

    std::bitset<256> pending_{};
    std::bitset<256> inService_{};

    // Таймер.
    u32 timerCurrent_ = 0;
    u64 timerAcc_ = 0;  // дробная часть делителя

    u32 regIndex(u32 offset) const { return (offset >> 4) & 0xFFu; }
    u32 timerDivisor() const;
    int highestSet(const std::bitset<256>& bits) const;
};

}  // namespace sampc
