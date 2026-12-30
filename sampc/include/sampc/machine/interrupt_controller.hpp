#pragma once

#include "sampc/core/types.hpp"

#include <array>

namespace sampc {

// Линии прерываний машины: устройства поднимают линию, машина её забирает.
// Это состояние линий; конкретные контроллеры (PIC 8259 на Этапе 3,
// APIC/IOAPIC на Этапе 5) будут отдельными устройствами поверх него.
class InterruptController {
public:
    static constexpr int kLineCount = 16;

    void reset();
    void raise(int line);
    void lower(int line);
    bool isPending(int line) const;
    int pendingCount() const;
    // Биты всех активных линий одним байтом (для чтения IRR в PIC).
    u8 snapshot() const {
        u8 value = 0;
        for (int i = 0; i < kLineCount; ++i) {
            if (lines_[static_cast<std::size_t>(i)]) {
                value |= static_cast<u8>(1u << i);
            }
        }
        return value;
    }
    // Забирает самое младшее активное прерывание (оно же сбрасывается).
    // Возвращает номер линии или -1, если активных нет.
    int takeNext();

private:
    std::array<bool, kLineCount> lines_{};
};

}  // namespace sampc
