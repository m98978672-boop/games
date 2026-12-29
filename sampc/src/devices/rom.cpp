#include "sampc/devices/rom.hpp"

#include "sampc/core/types.hpp"

#include <algorithm>
#include <cstring>

namespace sampc {

RomDevice::RomDevice(std::size_t sizeBytes, u64 baseAddress)
    : data_(sizeBytes, 0), baseAddress_(baseAddress) {}

u8 RomDevice::read8(u64 offset) {
    return (offset < data_.size()) ? data_[static_cast<std::size_t>(offset)] : kOpenBusValue;
}

void RomDevice::loadImage(const u8* bytes, std::size_t count, std::size_t offset) {
    if (bytes == nullptr || offset >= data_.size()) {
        return;
    }
    const std::size_t writable = std::min(count, data_.size() - offset);
    std::memcpy(data_.data() + offset, bytes, writable);
}

}  // namespace sampc
