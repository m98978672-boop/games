#include "sampc/devices/vga.hpp"

namespace sampc {

void VgaDevice::reset() {
    memory_.assign(static_cast<std::size_t>(kMemorySize), 0);
    sequencer_.fill(0);
    crtc_.fill(0);
    graphics_.fill(0);
    attributes_.fill(0);
    seqIndex_ = 0;
    crtcIndex_ = 0;
    graphicsIndex_ = 0;
    attrIndex_ = 0;
    attrFlipFlop_ = false;
    miscRegister_ = 0x63;
    pelMask_ = 0xFF;
    palette_.fill(0);
    dacWriteIndex_ = 0;
    dacReadIndex_ = 0;
    dacState_ = 0;
    statusCounter_ = 0;
    textMode_ = true;
}

u8 VgaDevice::read8(u64 offset) {
    return (offset < memory_.size()) ? memory_[static_cast<std::size_t>(offset)] : 0xFF;
}

void VgaDevice::write8(u64 offset, u8 value) {
    if (offset < memory_.size()) {
        memory_[static_cast<std::size_t>(offset)] = value;
    }
}

int VgaDevice::cursorCell() const {
    return (static_cast<int>(crtc_[0x0F]) | (static_cast<int>(crtc_[0x0E]) << 8)) & 0x7FFF;
}

std::array<std::array<TextCell, 80>, 25> VgaDevice::textBuffer() const {
    std::array<std::array<TextCell, 80>, 25> screen{};
    for (int row = 0; row < 25; ++row) {
        for (int col = 0; col < 80; ++col) {
            const std::size_t at = kTextOffset + static_cast<std::size_t>((row * 80 + col) * 2);
            TextCell cell;
            if (at + 1 < memory_.size()) {
                cell.character = static_cast<char>(memory_[at]);
                cell.attribute = memory_[at + 1];
            }
            screen[static_cast<std::size_t>(row)][static_cast<std::size_t>(col)] = cell;
        }
    }
    return screen;
}

std::vector<std::string> VgaDevice::renderText() const {
    std::vector<std::string> lines;
    const auto screen = textBuffer();
    for (const auto& row : screen) {
        std::string line;
        line.reserve(80);
        for (const TextCell& cell : row) {
            const auto c = static_cast<unsigned char>(cell.character);
            line.push_back((c >= 32 && c < 127) ? cell.character : ' ');
        }
        lines.push_back(line);
    }
    return lines;
}

u8 VgaDevice::portRead8(u16 offset) {
    const u16 port = static_cast<u16>(basePort() + offset);
    switch (port) {
        case 0x3B5:
        case 0x3D5:
            return crtc_[crtcIndex_ & 0x1F];
        case 0x3C1:
            return attributes_[attrIndex_ & 0x1F];
        case 0x3C2:
        case 0x3CC:
            return miscRegister_;
        case 0x3C5:
            return sequencer_[seqIndex_ & 0x07];
        case 0x3C7:
            return dacReadIndex_;
        case 0x3C9: {
            const u8 value = palette_[(static_cast<std::size_t>(dacReadIndex_) * 3) + dacState_];
            dacState_ = (dacState_ + 1) % 3;
            if (dacState_ == 0) {
                ++dacReadIndex_;
            }
            return value;
        }
        case 0x3CA:
            return miscRegister_;
        case 0x3CF:
            return graphics_[graphicsIndex_ & 0x07];
        case 0x3BA:
        case 0x3DA: {
            // Input status: бит 3 (vertical retrace) чередуем от чтения к чтению,
            // чтобы опросы гостя класса "ждать обратный ход" завершались.
            attrFlipFlop_ = false;
            const u8 value = static_cast<u8>((statusCounter_++ & 1) ? 0x08 : 0x00);
            return value;
        }
        default:
            return 0xFF;
    }
}

void VgaDevice::portWrite8(u16 offset, u8 value) {
    const u16 port = static_cast<u16>(basePort() + offset);
    switch (port) {
        case 0x3B4:
        case 0x3D4:
            crtcIndex_ = value;
            break;
        case 0x3B5:
        case 0x3D5:
            crtc_[crtcIndex_ & 0x1F] = value;
            if ((crtcIndex_ & 0x1F) == 0x09) {
                // Старшие биты числа строк: бит 7 = 400 строк => не текст 80x25.
                textMode_ = (value & 0x40) == 0;
            }
            break;
        case 0x3C0:
            if (!attrFlipFlop_) {
                attrIndex_ = static_cast<u8>(value & 0x1F);
                attrFlipFlop_ = true;
            } else {
                attributes_[attrIndex_] = value;
                attrFlipFlop_ = false;
            }
            break;
        case 0x3C2:
        case 0x3CA:
        case 0x3CC:
            miscRegister_ = value;
            break;
        case 0x3C4:
            seqIndex_ = value;
            break;
        case 0x3C5:
            sequencer_[seqIndex_ & 0x07] = value;
            break;
        case 0x3C6:
            pelMask_ = value;
            break;
        case 0x3C7:
            dacReadIndex_ = value;
            dacState_ = 0;
            break;
        case 0x3C8:
            dacWriteIndex_ = value;
            dacState_ = 0;
            break;
        case 0x3C9:
            if (dacWriteIndex_ < 256) {
                palette_[(static_cast<std::size_t>(dacWriteIndex_) * 3) + dacState_] = value;
            }
            dacState_ = (dacState_ + 1) % 3;
            if (dacState_ == 0) {
                ++dacWriteIndex_;
            }
            break;
        case 0x3CE:
            graphicsIndex_ = value;
            break;
        case 0x3CF:
            graphics_[graphicsIndex_ & 0x07] = value;
            break;
        default:
            break;
    }
}

}  // namespace sampc
