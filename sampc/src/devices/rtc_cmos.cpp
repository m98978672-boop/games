#include "sampc/devices/rtc_cmos.hpp"

#include "sampc/devices/pic8259.hpp"

#include <algorithm>

namespace sampc {
namespace {
bool isLeap(int year) {
    return (year % 4 == 0 && year % 100 != 0) || (year % 400 == 0);
}
int daysInMonth(int year, int month) {
    static constexpr int kDays[] = {31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31};
    if (month < 1 || month > 12) {
        return 31;
    }
    if (month == 2 && isLeap(year)) {
        return 29;
    }
    return kDays[month - 1];
}
// День недели по Саккамото: 0 = воскресенье.
int dayOfWeekSunday0(int year, int month, int day) {
    static constexpr int kT[] = {0, 3, 2, 5, 0, 3, 5, 1, 4, 6, 2, 4};
    if (month < 3) {
        --year;
    }
    return (year + year / 4 - year / 100 + year / 400 + kT[month - 1] + day) % 7;
}
}  // namespace

void RtcCmos::reset() {
    regs_.fill(0);
    regs_[0x0A] = 0x26;  // регистр A: делитель 32 кГц, UIP снят
    regs_[0x0B] = 0x02;  // регистр B: 24-часовой формат, BCD... бит1 = 24h
    index_ = 0;
    year_ = 2026;
    month_ = 12;
    day_ = 29;
    hour_ = 12;
    minute_ = 0;
    second_ = 0;
    subSecondCycles_ = 0;
    syncRegisters();
}

u8 RtcCmos::registerByte(int index) const {
    return (index >= 0 && index < 128) ? regs_[static_cast<std::size_t>(index)] : 0xFF;
}

bool RtcCmos::binaryMode() const {
    return (regs_[0x0B] & 0x04) != 0;
}

u8 RtcCmos::encode(int value, bool isHourPm, bool pm) const {
    const bool binary = binaryMode();
    if (isHourPm) {
        const int h12 = (value % 12 == 0) ? 12 : (value % 12);
        if (binary) {
            return static_cast<u8>(h12 | (pm ? 0x80 : 0));
        }
        return static_cast<u8>(((h12 / 10) << 4) | (h12 % 10) | (pm ? 0x80 : 0));
    }
    if (binary) {
        return static_cast<u8>(value);
    }
    return static_cast<u8>(((value / 10) << 4) | (value % 10));
}

int RtcCmos::decode(u8 raw) const {
    if (binaryMode()) {
        return raw & 0x7F;
    }
    return ((raw >> 4) & 0x07) * 10 + (raw & 0x0F);
}

void RtcCmos::syncRegisters() {
    regs_[0x00] = encode(second_, false, false);
    regs_[0x02] = encode(minute_, false, false);
    const bool pm = hour_ >= 12;
    const bool mode24 = (regs_[0x0B] & 0x02) != 0;
    regs_[0x04] = mode24 ? encode(hour_, false, false) : encode(hour_, true, pm);
    regs_[0x06] = static_cast<u8>(dayOfWeekSunday0(year_, month_, day_) + 1);  // 1=воскресенье
    regs_[0x07] = encode(day_, false, false);
    regs_[0x08] = encode(month_, false, false);
    regs_[0x09] = encode(year_ % 100, false, false);
    regs_[0x32] = encode(year_ / 100, false, false);  // век (для INT 1Ah AH=04)
    regs_[0x0A] &= 0x7F;  // UIP всегда 0 в нашей модели
}

void RtcCmos::parseRegisters() {
    second_ = std::clamp(decode(regs_[0x00]), 0, 59);
    minute_ = std::clamp(decode(regs_[0x02]), 0, 59);
    const u8 rawHour = regs_[0x04];
    const bool pm = (rawHour & 0x80) != 0;
    const int hourValue = decode(static_cast<u8>(rawHour & 0x7F));
    if ((regs_[0x0B] & 0x02) != 0) {
        hour_ = std::clamp(hourValue, 0, 23);
    } else {
        hour_ = std::clamp(hourValue % 12, 0, 11) + (pm ? 12 : 0);
    }
    day_ = std::clamp(decode(regs_[0x07]), 1, 31);
    month_ = std::clamp(decode(regs_[0x08]), 1, 12);
    year_ = 2000 + decode(regs_[0x09]);
}

void RtcCmos::advanceSeconds(u64 seconds) {
    while (seconds > 0) {
        const u64 toMinute = 60ull - static_cast<u64>(second_);
        if (seconds < toMinute) {
            second_ += static_cast<int>(seconds);
            return;
        }
        seconds -= toMinute;
        second_ = 0;
        ++minute_;
        if (minute_ < 60) {
            continue;
        }
        minute_ = 0;
        ++hour_;
        if (hour_ < 24) {
            continue;
        }
        hour_ = 0;
        ++day_;
        if (day_ <= daysInMonth(year_, month_)) {
            continue;
        }
        day_ = 1;
        ++month_;
        if (month_ <= 12) {
            continue;
        }
        month_ = 1;
        ++year_;
    }
}

void RtcCmos::tick(u64 cycles) {
    subSecondCycles_ += cycles;
    const u64 seconds = subSecondCycles_ / kCyclesPerSecond;
    if (seconds == 0) {
        return;
    }
    subSecondCycles_ -= seconds * kCyclesPerSecond;
    advanceSeconds(seconds);
    syncRegisters();
    if ((regs_[0x0B] & 0x40) != 0) {
        pic_.raiseIrq(8);  // периодическое прерывание RTC
    }
}

u8 RtcCmos::portRead8(u16 offset) {
    if (offset == 0) {
        return index_;
    }
    u8 value = regs_[index_];
    if (index_ == 0x0C) {
        // Чтение RegC гасит флаги прерываний и опускает линию IRQ8,
        // как на настоящем железе (важно для уровневого IOAPIC).
        regs_[0x0C] = static_cast<u8>(regs_[0x0C] & 0x0Fu);
        pic_.lowerIrq(8);
    }
    return value;
}

void RtcCmos::portWrite8(u16 offset, u8 value) {
    if (offset == 0) {
        index_ = value & 0x7F;
        return;
    }
    regs_[index_] = value;
    if (index_ == 0x0B) {
        syncRegisters();  // перекодировать время под новый формат сразу
    } else if (index_ == 0x00 || index_ == 0x02 || index_ == 0x04 || index_ == 0x07 ||
               index_ == 0x08 || index_ == 0x09) {
        parseRegisters();
    }
}

}  // namespace sampc
