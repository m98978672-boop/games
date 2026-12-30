#include "sampc/devices/pit8254.hpp"

#include "sampc/devices/pic8259.hpp"
#include "sampc/engine/logger.hpp"

#include <algorithm>

namespace sampc {

void Pit8254::reset() {
    channels_ = {};
}

u16 Pit8254::channelCount(int channel) const {
    return (channel >= 0 && channel < 3) ? channels_[static_cast<std::size_t>(channel)].count : 0;
}

u16 Pit8254::channelReload(int channel) const {
    return (channel >= 0 && channel < 3) ? channels_[static_cast<std::size_t>(channel)].reload : 0;
}

u8 Pit8254::channelMode(int channel) const {
    return (channel >= 0 && channel < 3) ? channels_[static_cast<std::size_t>(channel)].mode : 0;
}

bool Pit8254::channelOutput(int channel) const {
    return (channel >= 0 && channel < 3) && channels_[static_cast<std::size_t>(channel)].output;
}

void Pit8254::writeControl(u8 value) {
    const int channel = (value >> 6) & 3;
    if (channel == 3) {
        return;  // зарезервировано
    }
    Channel& ch = channels_[static_cast<std::size_t>(channel)];
    const u8 access = static_cast<u8>((value >> 4) & 3);
    if (access == 0) {
        // Команда захвата счётчика (latch): следующее чтение отдаст его снимок.
        ch.latch = ch.count;
        ch.latchPending = true;
        ch.latchHighNext = false;
        return;
    }
    ch.accessMode = static_cast<u8>((value >> 4) & 3);
    ch.mode = static_cast<u8>((value >> 1) & 7);
    if ((value & 1) != 0) {
        Logger::warn("PIT: BCD mode requested, using binary counting");
    }
    ch.writeHighNext = false;
    ch.readHighNext = false;
}

void Pit8254::writeCounter(int channel, u8 value) {
    Channel& ch = channels_[static_cast<std::size_t>(channel)];
    switch (ch.accessMode) {
        case 1:  // только младший байт
            ch.reload = static_cast<u16>((ch.reload & 0xFF00) | value);
            ch.count = ch.reload;
            break;
        case 2:  // только старший байт
            ch.reload = static_cast<u16>((ch.reload & 0x00FF) | (static_cast<u16>(value) << 8));
            ch.count = ch.reload;
            break;
        default:  // младший, затем старший
            if (!ch.writeHighNext) {
                ch.reload = static_cast<u16>((ch.reload & 0xFF00) | value);
                ch.writeHighNext = true;
            } else {
                ch.reload = static_cast<u16>((ch.reload & 0x00FF) | (static_cast<u16>(value) << 8));
                ch.count = ch.reload;
                ch.writeHighNext = false;
            }
            break;
    }
}

u8 Pit8254::readCounter(int channel) {
    Channel& ch = channels_[static_cast<std::size_t>(channel)];
    if (ch.latchPending) {
        if (!ch.latchHighNext) {
            ch.latchHighNext = true;
            return static_cast<u8>(ch.latch & 0xFF);
        }
        ch.latchPending = false;
        ch.latchHighNext = false;
        return static_cast<u8>((ch.latch >> 8) & 0xFF);
    }
    switch (ch.accessMode) {
        case 1:
            return static_cast<u8>(ch.count & 0xFF);
        case 2:
            return static_cast<u8>((ch.count >> 8) & 0xFF);
        default:
            if (!ch.readHighNext) {
                ch.readHighNext = true;
                return static_cast<u8>(ch.count & 0xFF);
            }
            ch.readHighNext = false;
            return static_cast<u8>((ch.count >> 8) & 0xFF);
    }
}

u8 Pit8254::portRead8(u16 offset) {
    if (offset >= 3) {
        return 0xFF;  // командный порт только на запись
    }
    return readCounter(offset);
}

void Pit8254::portWrite8(u16 offset, u8 value) {
    if (offset >= 3) {
        writeControl(value);
        return;
    }
    writeCounter(offset, value);
}

void Pit8254::stepChannel(int channel, u64& cyclesLeft) {
    Channel& ch = channels_[static_cast<std::size_t>(channel)];
    const u32 period = (ch.reload == 0) ? 65536u : ch.reload;
    while (cyclesLeft > 0) {
        if (ch.count == 0) {
            if (ch.mode == 0) {
                ch.output = true;
                if (channel == 0) pic_.raiseIrq(0);
                break;
            }
            ch.count = period;
            continue;
        }
        const u32 step = static_cast<u32>(std::min<u64>(cyclesLeft, ch.count));
        ch.count = static_cast<u16>(ch.count - step);
        cyclesLeft -= step;
        if (ch.count == 0) {
            if (ch.mode == 0) {
                // Досчитал до нуля и остановился, выход поднялся.
                ch.output = true;
                if (channel == 0) pic_.raiseIrq(0);
                break;
            }
            if (channel == 0) {
                pic_.raiseIrq(0);
            }
            if (ch.mode == 3) {
                ch.output = !ch.output;
            } else {
                ch.output = true;
            }
            ch.count = period;
        }
    }
}

void Pit8254::tick(u64 cycles) {
    for (int channel = 0; channel < 3; ++channel) {
        u64 left = cycles;
        stepChannel(channel, left);
    }
}

}  // namespace sampc
