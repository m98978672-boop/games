#pragma once

#include "sampc/machine/device.hpp"

#include <cstddef>
#include <vector>

namespace sampc {

// Первое настоящее устройство машины: оперативная память гостя.
// Живёт по адресу 0, тиков не требует.
class RamDevice final : public IMemoryDevice {
public:
    RamDevice(std::size_t sizeBytes, u64 baseAddress = 0);

    void reset() override;
    void tick(u64 /*cycles*/) override {}
    std::string_view name() const noexcept override { return "RAM"; }

    u64 baseAddress() const noexcept override { return baseAddress_; }
    u64 size() const noexcept override { return data_.size(); }
    u8 read8(u64 offset) override;
    void write8(u64 offset, u8 value) override;

private:
    std::vector<u8> data_;
    u64 baseAddress_;
};

}  // namespace sampc
