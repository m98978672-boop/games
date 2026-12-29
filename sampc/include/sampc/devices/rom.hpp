#pragma once

#include "sampc/machine/device.hpp"

#include <cstddef>
#include <cstdint>
#include <vector>

namespace sampc {

// ПЗУ виртуальной машины (BIOS). Запись игнорируется, как у настоящего ROM.
class RomDevice final : public IMemoryDevice {
public:
    RomDevice(std::size_t sizeBytes, u64 baseAddress);

    void reset() override {}
    void tick(u64 /*cycles*/) override {}
    std::string_view name() const noexcept override { return "ROM"; }

    u64 baseAddress() const noexcept override { return baseAddress_; }
    u64 size() const noexcept override { return data_.size(); }
    u8 read8(u64 offset) override;
    void write8(u64 /*offset*/, u8 /*value*/) override {}

    void loadImage(const u8* bytes, std::size_t count, std::size_t offset = 0);

private:
    std::vector<u8> data_;
    u64 baseAddress_;
};

}  // namespace sampc
