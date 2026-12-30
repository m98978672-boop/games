#include "sampc/devices/dma8237.hpp"

namespace sampc {

void Dma8237::reset() {
    channels_ = {};
    flipFlop_ = false;
    commandReg_ = 0;
    lastTerminalChannel_ = -1;
}

int Dma8237::channelAddress(int channel) const {
    return (channel >= 0 && channel < 4) ? channels_[static_cast<std::size_t>(channel)].currentAddress : 0;
}

int Dma8237::channelCount(int channel) const {
    return (channel >= 0 && channel < 4) ? channels_[static_cast<std::size_t>(channel)].currentCount : 0;
}

bool Dma8237::channelMasked(int channel) const {
    return (channel < 0 || channel >= 4) || channels_[static_cast<std::size_t>(channel)].masked;
}

u8 Dma8237::pageRegister(int channel) const {
    return (channel >= 0 && channel < 4) ? channels_[static_cast<std::size_t>(channel)].page : 0xFF;
}

void Dma8237::writePageRegister(int channel, u8 value) {
    if (channel >= 0 && channel < 4) {
        channels_[static_cast<std::size_t>(channel)].page = value;
    }
}

std::size_t Dma8237::execute(int channel, MemoryBus& bus, Direction direction,
                             ByteSource source, ByteSink sink) {
    if (channel < 0 || channel >= 4) {
        return 0;
    }
    Channel& ch = channels_[static_cast<std::size_t>(channel)];
    if (ch.masked) {
        return 0;
    }
    if (direction == Direction::ToDevice && !sink) {
        return 0;
    }
    if (direction == Direction::ToMemory && !source) {
        return 0;
    }

    const bool decrement = (ch.mode & 0x20) != 0;
    const u32 total = static_cast<u32>(ch.currentCount) + 1;
    u16 address = ch.currentAddress;
    std::size_t done = 0;
    for (u32 i = 0; i < total; ++i) {
        const PhysAddr phys = (static_cast<PhysAddr>(ch.page) << 16) | address;
        if (direction == Direction::ToDevice) {
            sink(bus.read8(phys));
        } else {
            bus.write8(phys, source());
        }
        address = static_cast<u16>(address + (decrement ? -1 : 1));
        ++done;
    }

    ch.currentAddress = address;
    ch.currentCount = 0xFFFF;  // счётчик дошёл до нуля и перешёл в terminal count
    lastTerminalChannel_ = channel;
    if ((ch.mode & 0x10) != 0) {
        // Autoinitialize: перезарядить адрес и счётчик из базовых.
        ch.currentAddress = ch.baseAddress;
        ch.currentCount = ch.baseCount;
    }
    return done;
}

u8 Dma8237::readRegister(u16 offset) {
    if (offset < 8) {
        const int channel = offset >> 1;
        const bool isCount = (offset & 1) != 0;
        const Channel& ch = channels_[static_cast<std::size_t>(channel)];
        const u16 value = isCount ? ch.currentCount : ch.currentAddress;
        const u8 result = static_cast<u8>(flipFlop_ ? (value >> 8) : (value & 0xFF));
        flipFlop_ = !flipFlop_;
        return result;
    }
    if (offset == 0x08) {
        return commandReg_;
    }
    if (offset == 0x0F) {
        u8 value = 0x04;
        for (int i = 0; i < 4; ++i) {
            if (!channels_[static_cast<std::size_t>(i)].masked) {
                value |= static_cast<u8>(1u << i);
            }
        }
        return value;
    }
    return 0xFF;
}

void Dma8237::writeRegister(u16 offset, u8 value) {
    if (offset < 8) {
        const int channel = offset >> 1;
        const bool isCount = (offset & 1) != 0;
        Channel& ch = channels_[static_cast<std::size_t>(channel)];
        if (!flipFlop_) {
            if (isCount) {
                ch.baseCount = static_cast<u16>((ch.baseCount & 0xFF00) | value);
                ch.currentCount = ch.baseCount;
            } else {
                ch.baseAddress = static_cast<u16>((ch.baseAddress & 0xFF00) | value);
                ch.currentAddress = ch.baseAddress;
            }
        } else {
            if (isCount) {
                ch.baseCount = static_cast<u16>((ch.baseCount & 0x00FF) | (static_cast<u16>(value) << 8));
                ch.currentCount = ch.baseCount;
            } else {
                ch.baseAddress = static_cast<u16>((ch.baseAddress & 0x00FF) | (static_cast<u16>(value) << 8));
                ch.currentAddress = ch.baseAddress;
            }
        }
        flipFlop_ = !flipFlop_;
        return;
    }
    switch (offset) {
        case 0x08:  // command
            commandReg_ = value;
            break;
        case 0x09:
            break;  // запрос — не используется
        case 0x0A:  // маска, один канал: бит2=0 маскирует, =1 снимает маску
            channels_[value & 3].masked = (value & 0x04) == 0;
            break;
        case 0x0B: {  // режим канала
            Channel& ch = channels_[value & 3];
            ch.mode = value;
            break;
        }
        case 0x0C:  // сброс flip-flop
            flipFlop_ = false;
            break;
        case 0x0D:  // полный сброс контроллера
            reset();
            break;
        case 0x0E:  // снять маски со всех каналов
            for (Channel& ch : channels_) ch.masked = false;
            flipFlop_ = false;
            break;
        case 0x0F:  // все маски: бит2=1 снимает все, иначе биты 0..3 — маски каналов
            if ((value & 0x04) != 0) {
                for (Channel& ch : channels_) ch.masked = false;
            } else {
                for (int i = 0; i < 4; ++i) {
                    channels_[static_cast<std::size_t>(i)].masked = ((value >> i) & 1) != 0;
                }
            }
            break;
        default:
            break;
    }
}

u8 Dma8237::PortDevice::portRead8(u16 offset) {
    if (page_) {
        if (offset <= 2) {
            return dma_->pageRegister(offset);
        }
        if (offset == 6) {
            return dma_->pageRegister(3);
        }
        return 0xFF;
    }
    return dma_->readRegister(offset);
}

void Dma8237::PortDevice::portWrite8(u16 offset, u8 value) {
    if (page_) {
        if (offset <= 2) {
            dma_->writePageRegister(offset, value);
        } else if (offset == 6) {
            dma_->writePageRegister(3, value);
        }
        return;
    }
    dma_->writeRegister(offset, value);
}

}  // namespace sampc
