#include "sampc/devices/local_apic.hpp"

namespace sampc {
namespace {
// Смещение регистров LAPIC.
constexpr u32 kRegId = 0x020;
constexpr u32 kRegVersion = 0x030;
constexpr u32 kRegTpr = 0x080;
constexpr u32 kRegApr = 0x090;
constexpr u32 kRegPpr = 0x0A0;
constexpr u32 kRegEoi = 0x0B0;
constexpr u32 kRegLdr = 0x0D0;
constexpr u32 kRegDfr = 0x0E0;
constexpr u32 kRegSiv = 0x0F0;
constexpr u32 kRegIsrBase = 0x100;
constexpr u32 kRegIrrBase = 0x200;
constexpr u32 kRegEsr = 0x280;
constexpr u32 kRegIcrLow = 0x300;
constexpr u32 kRegIcrHigh = 0x310;
constexpr u32 kRegLvtTimer = 0x320;
constexpr u32 kRegLvtLint0 = 0x350;
constexpr u32 kRegLvtLint1 = 0x360;
constexpr u32 kRegLvtError = 0x370;
constexpr u32 kRegTimerInit = 0x380;
constexpr u32 kRegTimerCurrent = 0x390;
constexpr u32 kRegTimerDivide = 0x3E0;
}  // namespace

void LocalApic::reset() {
    regs_.fill(0);
    pending_.reset();
    inService_.reset();
    timerCurrent_ = 0;
    timerAcc_ = 0;
    regs_[regIndex(kRegSiv)] = 0x100;          // включён, spurious-вектор 0
    regs_[regIndex(kRegDfr)] = 0xFFFFFFFFu;    // flat mode
    regs_[regIndex(kRegLvtTimer)] = 0x10000;   // замаскирован
    regs_[regIndex(kRegLvtLint0)] = 0x10000;   // замаскирован
    regs_[regIndex(kRegLvtLint1)] = 0x10400;   // замаскирован, ExtINT
    regs_[regIndex(kRegLvtError)] = 0x10000;   // замаскирован
}

u32 LocalApic::timerDivisor() const {
    const u32 config = regs_[regIndex(kRegTimerDivide)];
    const u32 code = (config & 3u) | ((config >> 1) & 4u);
    return 1u << code;
}

int LocalApic::highestSet(const std::bitset<256>& bits) const {
    for (int v = 255; v >= 0; --v) {
        if (bits.test(static_cast<std::size_t>(v))) {
            return v;
        }
    }
    return -1;
}

void LocalApic::requestInterrupt(int vector) {
    if (vector >= 0 && vector < 256) {
        pending_.set(static_cast<std::size_t>(vector));
    }
}

int LocalApic::peekInterrupt() const {
    const int tprClass = static_cast<int>((regs_[regIndex(kRegTpr)] >> 4) & 0xFu);
    for (int v = 255; v >= 0; --v) {
        if (pending_.test(static_cast<std::size_t>(v)) && (v >> 4) > tprClass) {
            return v;
        }
    }
    return -1;
}

int LocalApic::pollInterrupt() {
    const int vector = peekInterrupt();
    if (vector < 0) {
        return -1;
    }
    pending_.reset(static_cast<std::size_t>(vector));
    inService_.set(static_cast<std::size_t>(vector));
    return vector;
}

void LocalApic::tick(u64 cycles) {
    const u32 lvt = regs_[regIndex(kRegLvtTimer)];
    if ((lvt & 0x10000u) != 0 || timerCurrent_ == 0) {
        return;  // замаскирован или счётчик стоит
    }
    timerAcc_ += cycles;
    const u64 steps = timerAcc_ / timerDivisor();
    if (steps == 0) {
        return;
    }
    timerAcc_ %= timerDivisor();
    if (steps >= timerCurrent_) {
        timerCurrent_ = 0;
        requestInterrupt(static_cast<int>(lvt & 0xFFu));
        const u32 mode = (lvt >> 17) & 3u;
        if (mode == 1) {  // периодический
            timerCurrent_ = regs_[regIndex(kRegTimerInit)];
        }
    } else {
        timerCurrent_ -= static_cast<u32>(steps);
    }
}

u32 LocalApic::readReg32(u32 offset) const {
    if (offset == kRegId) {
        return (0u << 24) | (1u << 8);  // id 0, это BSP
    }
    if (offset == kRegVersion) {
        return (5u << 16) | 0x14u;  // версия 0x14, 5 LVT-слотов (грубо)
    }
    if (offset == kRegApr || offset == kRegPpr) {
        const int inService = highestSet(inService_);
        const int pending = highestSet(pending_);
        const int top = offset == kRegApr ? inService : (pending > inService ? pending : inService);
        const u32 base = regs_[regIndex(kRegTpr)];
        if (top < 0) {
            return base & 0xFFu;
        }
        return (static_cast<u32>(top >> 4) << 4) | (base & 0xFu);
    }
    if (offset >= kRegIsrBase && offset < kRegIsrBase + 0x80u) {
        u32 value = 0;
        const int base = (static_cast<int>(offset - kRegIsrBase) / 16) * 32;
        for (int i = 0; i < 32; ++i) {
            if (inService_.test(static_cast<std::size_t>(base + i))) {
                value |= (1u << i);
            }
        }
        return value;
    }
    if (offset >= kRegIrrBase && offset < kRegIrrBase + 0x80u) {
        u32 value = 0;
        const int base = (static_cast<int>(offset - kRegIrrBase) / 16) * 32;
        for (int i = 0; i < 32; ++i) {
            if (pending_.test(static_cast<std::size_t>(base + i))) {
                value |= (1u << i);
            }
        }
        return value;
    }
    if (offset == kRegEsr) {
        return 0;  // ошибок нет
    }
    if (offset == kRegTimerCurrent) {
        return timerCurrent_;
    }
    if (offset == kRegEoi) {
        return 0;
    }
    return regs_[regIndex(offset)];
}

void LocalApic::onWriteReg32(u32 offset) {
    if (offset == kRegEoi) {
        const int top = highestSet(inService_);
        if (top >= 0) {
            inService_.reset(static_cast<std::size_t>(top));
        }
        return;
    }
    if (offset == kRegIcrLow) {
        const u32 low = regs_[regIndex(kRegIcrLow)];
        const u32 high = regs_[regIndex(kRegIcrHigh)];
        const int vector = static_cast<int>(low & 0xFFu);
        const u32 deliveryMode = (low >> 8) & 7u;
        const u32 shorthand = (low >> 18) & 3u;
        if (deliveryMode != 0) {
            return;  // Fixed only
        }
        // Процессор один: shorthand 01/10 и direct destination 0 — себе.
        if (shorthand == 1 || shorthand == 2 || (high >> 24) == 0) {
            requestInterrupt(vector);
        }
        return;
    }
    if (offset == kRegTimerInit) {
        timerCurrent_ = regs_[regIndex(kRegTimerInit)];
        timerAcc_ = 0;
    }
}

u8 LocalApic::read8(u64 offset) {
    const u32 base = static_cast<u32>(offset) & ~3u;
    const int lane = static_cast<int>(offset) & 3;
    return static_cast<u8>((readReg32(base) >> (lane * 8)) & 0xFFu);
}

void LocalApic::write8(u64 offset, u8 value) {
    const u32 base = static_cast<u32>(offset) & ~3u;
    const int lane = static_cast<int>(offset) & 3;
    u32& slot = regs_[regIndex(base)];
    slot = (slot & ~(0xFFu << (lane * 8))) | (static_cast<u32>(value) << (lane * 8));
    // Побочные эффекты — на младшем байте слова (дворд-запись гостя
    // приходит четырьмя байтами: EOI/ICR срабатывают один раз, а
    // перезагрузка таймера ждёт старший байт полного значения).
    if (lane == 0 && (base == kRegEoi || base == kRegIcrLow)) {
        onWriteReg32(base);
    } else if (lane == 3 && base == kRegTimerInit) {
        onWriteReg32(base);
    }
}

}  // namespace sampc
