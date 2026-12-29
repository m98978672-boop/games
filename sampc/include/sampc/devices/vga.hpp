#pragma once

#include "sampc/machine/device.hpp"

#include <array>
#include <string>
#include <vector>

namespace sampc {

struct TextCell {
    char character = ' ';
    u8 attribute = 0x07;
    bool operator==(const TextCell&) const = default;
};

// VGA-адаптер (Этап 3 — текстовый режим): видеопамять A0000h..BFFFFh,
// регистры sequencer/graphics/CRTC/атрибутов/DAC на портах 0x3B0..0x3DF.
// Графические planar-режимы понадобятся Этапу 5, интерфейс под них уже тут.
class VgaDevice final : public IMemoryDevice, public IPortDevice {
public:
    void reset() override;
    void tick(u64 /*cycles*/) override {}
    std::string_view name() const noexcept override { return "VGA"; }

    u64 baseAddress() const noexcept override { return 0xA0000; }
    u64 size() const noexcept override { return kMemorySize; }
    u8 read8(u64 offset) override;
    void write8(u64 offset, u8 value) override;

    u16 basePort() const noexcept override { return 0x3B0; }
    u16 portCount() const noexcept override { return 0x30; }  // 0x3B0..0x3DF
    u8 portRead8(u16 offset) override;
    void portWrite8(u16 offset, u8 value) override;

    // Текстовый режим: текущее содержимое экрана 80x25 и позиция курсора.
    std::array<std::array<TextCell, 80>, 25> textBuffer() const;
    std::vector<std::string> renderText() const;
    int cursorCell() const;
    int cursorRow() const { return cursorCell() / 80; }
    int cursorColumn() const { return cursorCell() % 80; }
    bool textMode() const { return textMode_; }

private:
    static constexpr u64 kMemorySize = 0x20000;
    static constexpr std::size_t kTextOffset = 0xB8000 - 0xA0000;

    std::vector<u8> memory_;
    std::array<u8, 9> sequencer_{};
    std::array<u8, 0x20> crtc_{};
    std::array<u8, 9> graphics_{};
    std::array<u8, 0x21> attributes_{};
    u8 seqIndex_ = 0;
    u8 crtcIndex_ = 0;
    u8 graphicsIndex_ = 0;
    u8 attrIndex_ = 0;
    bool attrFlipFlop_ = false;
    u8 miscRegister_ = 0x63;
    u8 pelMask_ = 0xFF;
    std::array<u8, 256 * 3> palette_{};
    u8 dacWriteIndex_ = 0;
    u8 dacReadIndex_ = 0;
    int dacState_ = 0;
    u32 statusCounter_ = 0;
    bool textMode_ = true;
};

}  // namespace sampc
