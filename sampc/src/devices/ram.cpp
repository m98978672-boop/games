#include "sampc/devices/ram.hpp"

#include "sampc/core/types.hpp"

namespace sampc {

RamDevice::RamDevice(std::size_t sizeBytes, u64 baseAddress)
    : data_(sizeBytes, 0), baseAddress_(baseAddress) {}

void RamDevice::reset() {
    std::fill(data_.begin(), data_.end(), u8{0});
}

u8 RamDevice::read8(u64 offset) {
    if (offset >= data_.size()) {
        return kOpenBusValue;
    }
    return data_[static_cast<std::size_t>(offset)];
}

void RamDevice::write8(u64 offset, u8 value) {
    if (offset >= data_.size()) {
        return;
    }
    data_[static_cast<std::size_t>(offset)] = value;
}

}  // namespace sampc
