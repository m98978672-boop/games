#include "sampc/devices/io_apic.hpp"

namespace sampc {
namespace {
// Биты RTE (младшее слово).
constexpr u64 kMaskBit = 1ull << 16;
constexpr u64 kPolarityBit = 1ull << 13;   // 1 = активное низкое
constexpr u64 kTriggerBit = 1ull << 15;    // 1 = уровень, 0 = фронт
constexpr u32 kRegSel = 0x00;
constexpr u32 kRegWin = 0x10;
}  // namespace

void IoApic::reset() {
    regSel_ = 0;
    redir_.fill(kMaskBit);  // все линии замаскированы
    pinHigh_.fill(false);
    asserted_.fill(false);
}

bool IoApic::pinAsserted(int pin) const {
    if (pin < 0 || pin >= kPinCount) {
        return false;
    }
    const bool lowActive = (redir_[static_cast<std::size_t>(pin)] & kPolarityBit) != 0;
    return lowActive ? !pinHigh_[static_cast<std::size_t>(pin)]
                     : pinHigh_[static_cast<std::size_t>(pin)];
}

void IoApic::deliver(int pin) {
    const u64 rte = redir_[static_cast<std::size_t>(pin)];
    if ((rte & kMaskBit) != 0) {
        return;
    }
    const u32 deliveryMode = static_cast<u32>((rte >> 8) & 7u);
    if (deliveryMode != 0) {
        return;  // только Fixed
    }
    lapic_->requestInterrupt(static_cast<int>(rte & 0xFFu));
}

void IoApic::evaluatePin(int pin) {
    const bool now = pinAsserted(pin);
    const bool was = asserted_[static_cast<std::size_t>(pin)];
    asserted_[static_cast<std::size_t>(pin)] = now;
    const bool levelTriggered = (redir_[static_cast<std::size_t>(pin)] & kTriggerBit) != 0;
    if (!levelTriggered && now && !was) {
        deliver(pin);  // фронт активной полярности
    }
}

void IoApic::pinRising(int pin) {
    if (pin < 0 || pin >= kPinCount) {
        return;
    }
    pinHigh_[static_cast<std::size_t>(pin)] = true;
    evaluatePin(pin);
}

void IoApic::pinFalling(int pin) {
    if (pin < 0 || pin >= kPinCount) {
        return;
    }
    pinHigh_[static_cast<std::size_t>(pin)] = false;
    evaluatePin(pin);
}

void IoApic::tick(u64 /*cycles*/) {
    // Уровневые линии держат вектор в ожидании, пока обработчик
    // не сделает EOI и линия не опустится.
    for (int pin = 0; pin < kPinCount; ++pin) {
        const u64 rte = redir_[static_cast<std::size_t>(pin)];
        if ((rte & kTriggerBit) == 0 || (rte & kMaskBit) != 0) {
            continue;
        }
        if (!pinAsserted(pin)) {
            continue;
        }
        const int vector = static_cast<int>(rte & 0xFFu);
        if (!lapic_->isInService(vector)) {
            lapic_->requestInterrupt(vector);
        }
    }
}

u32 IoApic::readWindow32() const {
    if (regSel_ == 0) {
        return 0;  // IOAPICID: id 0
    }
    if (regSel_ == 1) {
        return (static_cast<u32>(kPinCount - 1) << 16) | 0x11u;  // версия
    }
    if (regSel_ >= 0x10 && regSel_ < 0x10 + 2u * static_cast<u32>(kPinCount)) {
        const u32 index = regSel_ - 0x10;
        const u64 rte = redir_[index / 2];
        u32 value = (index % 2 == 0) ? static_cast<u32>(rte & 0xFFFFFFFFull)
                                     : static_cast<u32>(rte >> 32);
        if (index % 2 == 0) {
            value &= ~0x1000u;  // DELIVS только запись-индикатор, на чтении 0
        }
        return value;
    }
    return 0;
}

void IoApic::writeWindow32(u32 value) {
    if (regSel_ >= 0x10 && regSel_ < 0x10 + 2u * static_cast<u32>(kPinCount)) {
        const u32 index = regSel_ - 0x10;
        u64& rte = redir_[index / 2];
        if (index % 2 == 0) {
            rte = (rte & 0xFFFFFFFF00000000ull) | value;
        } else {
            rte = (rte & 0xFFFFFFFFull) | (static_cast<u64>(value) << 32);
        }
        evaluatePin(static_cast<int>(index / 2));
    }
}

u8 IoApic::read8(u64 offset) {
    const u32 base = static_cast<u32>(offset) & ~3u;
    const int lane = static_cast<int>(offset) & 3;
    u32 value = 0;
    if (base == kRegSel) {
        value = regSel_;
    } else if (base == kRegWin) {
        value = readWindow32();
    }
    return static_cast<u8>((value >> (lane * 8)) & 0xFFu);
}

void IoApic::write8(u64 offset, u8 value) {
    const u32 base = static_cast<u32>(offset) & ~3u;
    const int lane = static_cast<int>(offset) & 3;
    if (base == kRegSel) {
        regSel_ = (regSel_ & ~(0xFFu << (lane * 8))) |
                  (static_cast<u32>(value) << (lane * 8));
        return;
    }
    if (base == kRegWin) {
        // Окно данных пишется словом; гость шлёт 4 байта подряд —
        // применяем на старшем байте, когда значение собрано целиком.
        winShadow_[static_cast<std::size_t>(offset)] = value;
        if (lane == 3) {
            u32 assembled = 0;
            for (int i = 0; i < 4; ++i) {
                assembled |= static_cast<u32>(winShadow_[static_cast<std::size_t>(kRegWin + i)])
                             << (i * 8);
            }
            writeWindow32(assembled);
        }
    }
}

}  // namespace sampc
