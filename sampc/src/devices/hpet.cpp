#include "sampc/devices/hpet.hpp"

namespace sampc {
namespace {
constexpr u32 kRegCapId = 0x000;
constexpr u32 kRegGeneralConfig = 0x010;
constexpr u32 kRegMainCounter = 0x0F0;
constexpr u32 kTimerBase = 0x100;
constexpr u32 kTimerStride = 0x20;

// GCAP_ID: vendor 0x8086, legacy replacement capable, 3 таймера,
// ревизия 1, счётчик 64-битный.
constexpr u64 kGeneralCapabilities = (0x8086ull << 16) | (1ull << 15) |
                                     (2ull << 8) | (1ull << 5) | (1ull << 4);
}  // namespace

void Hpet::reset() {
    counter_ = 0;
    generalConfig_ = 0;
    timers_ = {};
}

void Hpet::onCompareWrite(int index, u64 value) {
    Timer& timer = timers_[static_cast<std::size_t>(index)];
    if (timer.valSet != 0) {
        // VAL_SET_CNF: пишется период, компаратор сдвигается вперёд.
        timer.period = value;
        timer.compare = counter_ + value;
    } else {
        timer.period = (value > timer.compare) ? (value - timer.compare) : 0;
        timer.compare = value;
    }
}

void Hpet::tick(u64 cycles) {
    if ((generalConfig_ & 1u) == 0) {
        return;  // ENABLE_CNF снят: счётчик стоит
    }
    const u64 before = counter_;
    counter_ += cycles;
    for (int i = 0; i < kTimerCount; ++i) {
        Timer& timer = timers_[static_cast<std::size_t>(i)];
        if (timer.intEnabled == 0) {
            continue;
        }
        if (counter_ < timer.compare || before >= timer.compare) {
            continue;
        }
        // Пересечение компаратора.
        ioapic_->pinRising(timerPin(i));
        ioapic_->pinFalling(timerPin(i));
        if (timer.intType != 0 && timer.period > 0) {  // периодический
            while (timer.compare <= counter_) {
                timer.compare += timer.period;
            }
        } else {
            timer.intEnabled = 0;  // одноразовый отыграл
        }
    }
}

u64 Hpet::readReg64(u32 offset) const {
    if (offset == kRegCapId) {
        return kGeneralCapabilities;
    }
    if (offset == kRegGeneralConfig) {
        return generalConfig_;
    }
    if (offset == kRegMainCounter) {
        return counter_;
    }
    if (offset >= kTimerBase) {
        const u32 rel = offset - kTimerBase;
        const int index = static_cast<int>(rel / kTimerStride);
        const u32 inner = rel % kTimerStride;
        if (index >= 0 && index < kTimerCount) {
            const Timer& timer = timers_[static_cast<std::size_t>(index)];
            if (inner == 0) {
                // Биты возможностей: bit8 periodic-capable у всех,
                // bit4 64-битный режим не поддерживаем (0).
                u64 value = (1ull << 8);
                value |= static_cast<u64>(timer.intType) << 3;
                value |= static_cast<u64>(timer.intEnabled) << 2;
                value |= static_cast<u64>(timer.valSet) << 1;
                return value;
            }
            if (inner == 8) {
                return timer.compare;
            }
            return 0;
        }
    }
    return 0;
}

void Hpet::writeReg64(u32 offset, u64 value) {
    if (offset == kRegGeneralConfig) {
        generalConfig_ = static_cast<u32>(value & 0x3u);
        return;
    }
    if (offset == kRegMainCounter) {
        counter_ = value;
        return;
    }
    if (offset >= kTimerBase) {
        const u32 rel = offset - kTimerBase;
        const int index = static_cast<int>(rel / kTimerStride);
        const u32 inner = rel % kTimerStride;
        if (index < 0 || index >= kTimerCount) {
            return;
        }
        Timer& timer = timers_[static_cast<std::size_t>(index)];
        if (inner == 0) {
            timer.valSet = static_cast<u32>((value >> 1) & 1u);
            timer.intEnabled = static_cast<u32>((value >> 2) & 1u);
            timer.intType = static_cast<u32>((value >> 3) & 1u);
        } else if (inner == 8) {
            onCompareWrite(index, value);
        }
    }
}

u8 Hpet::read8(u64 offset) {
    const u32 base = static_cast<u32>(offset) & ~7u;
    const int lane = static_cast<int>(offset) & 7;
    return static_cast<u8>((readReg64(base) >> (lane * 8)) & 0xFFu);
}

void Hpet::write8(u64 offset, u8 value) {
    const u32 base = static_cast<u32>(offset) & ~7u;
    const int lane = static_cast<int>(offset) & 7;
    shadow_[static_cast<std::size_t>(offset)] = value;
    const auto assembled64 = [&]() {
        u64 assembled = 0;
        for (int i = 0; i < 8; ++i) {
            assembled |= static_cast<u64>(shadow_[static_cast<std::size_t>(base + i)])
                         << (i * 8);
        }
        return assembled;
    };
    if (lane == 7) {
        writeReg64(base, assembled64());
    } else if (lane == 3) {
        // Дворд-запись: 32-битные регистры (GEN_CONF, конфиги таймеров)
        // применяются здесь; 64-битные дождутся старшего байта.
        const bool is32BitReg = base == kRegGeneralConfig ||
                                (base >= kTimerBase &&
                                 ((base - kTimerBase) % kTimerStride == 0 ||
                                  (base - kTimerBase) % kTimerStride == 8));
        if (is32BitReg) {
            writeReg64(base, assembled64() & 0xFFFFFFFFull);
        }
    }
}

}  // namespace sampc
