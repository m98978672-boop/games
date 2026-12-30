#pragma once

#include "sampc/machine/device.hpp"

#include <array>
#include <cstdint>

namespace sampc {

class Pic8259;

// Часы реального времени MC146818 + CMOS NVRAM, порты 0x70 (индекс) / 0x71 (данные).
// Внутреннее время ведём в обычном виде и раскладываем по регистрам
// BCD или бинарно — как выбрано гостем в регистре B.
class RtcCmos final : public IPortDevice {
public:
    explicit RtcCmos(Pic8259& pic) : pic_(pic) {}

    void reset() override;
    void tick(u64 cycles) override;
    std::string_view name() const noexcept override { return "RTC/CMOS MC146818"; }

    u16 basePort() const noexcept override { return 0x70; }
    u16 portCount() const noexcept override { return 2; }
    u8 portRead8(u16 offset) override;
    void portWrite8(u16 offset, u8 value) override;

    // Для тестов и отладчика.
    int year() const { return year_; }
    int month() const { return month_; }
    int day() const { return day_; }
    int hour() const { return hour_; }
    int minute() const { return minute_; }
    int second() const { return second_; }
    u8 registerByte(int index) const;

private:
    static constexpr u64 kCyclesPerSecond = 1193182;  // 1 цикл эмулятора = 1 тик PIT

    void syncRegisters();
    void advanceSeconds(u64 seconds);
    void parseRegisters();  // гость записал время в CMOS — подхватить обратно
    bool binaryMode() const;
    u8 encode(int value, bool isHourPm, bool pm) const;
    int decode(u8 raw) const;

    Pic8259& pic_;
    std::array<u8, 128> regs_{};
    u8 index_ = 0;
    int year_ = 2026, month_ = 12, day_ = 29;
    int hour_ = 12, minute_ = 0, second_ = 0;
    u64 subSecondCycles_ = 0;
};

}  // namespace sampc
