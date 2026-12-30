#include "sampc/machine/bus.hpp"

namespace sampc {

// ---------------- MemoryBus ----------------

void MemoryBus::addRegion(IMemoryDevice* device) {
    regions_.push_back(device);
}

IMemoryDevice* MemoryBus::findRegion(PhysAddr address) {
    for (IMemoryDevice* device : regions_) {
        if (device->contains(address)) {
            return device;
        }
    }
    return nullptr;
}

u8 MemoryBus::read8(PhysAddr address) {
    IMemoryDevice* device = findRegion(address);
    if (device == nullptr) {
        ++unmappedReads_;
        return kOpenBusValue;
    }
    return device->read8(address - device->baseAddress());
}

void MemoryBus::write8(PhysAddr address, u8 value) {
    IMemoryDevice* device = findRegion(address);
    if (device == nullptr) {
        ++unmappedWrites_;
        return;
    }
    device->write8(address - device->baseAddress(), value);
}

u16 MemoryBus::read16(PhysAddr address) {
    return static_cast<u16>(read8(address)) |
           (static_cast<u16>(read8(address + 1)) << 8);
}

void MemoryBus::write16(PhysAddr address, u16 value) {
    write8(address, static_cast<u8>(value & 0xFF));
    write8(address + 1, static_cast<u8>((value >> 8) & 0xFF));
}

u32 MemoryBus::read32(PhysAddr address) {
    return static_cast<u32>(read16(address)) |
           (static_cast<u32>(read16(address + 2)) << 16);
}

void MemoryBus::write32(PhysAddr address, u32 value) {
    write16(address, static_cast<u16>(value & 0xFFFF));
    write16(address + 2, static_cast<u16>((value >> 16) & 0xFFFF));
}

u64 MemoryBus::read64(PhysAddr address) {
    return static_cast<u64>(read32(address)) |
           (static_cast<u64>(read32(address + 4)) << 32);
}

void MemoryBus::write64(PhysAddr address, u64 value) {
    write32(address, static_cast<u32>(value & 0xFFFFFFFFu));
    write32(address + 4, static_cast<u32>((value >> 32) & 0xFFFFFFFFu));
}

// ---------------- PortBus ----------------

void PortBus::addDevice(IPortDevice* device) {
    devices_.push_back(device);
}

IPortDevice* PortBus::findDevice(u16 port) {
    for (IPortDevice* device : devices_) {
        if (device->contains(port)) {
            return device;
        }
    }
    return nullptr;
}

u8 PortBus::read8(u16 port) {
    IPortDevice* device = findDevice(port);
    if (device == nullptr) {
        ++unmappedReads_;
        return kOpenBusValue;
    }
    return device->portRead8(static_cast<u16>(port - device->basePort()));
}

void PortBus::write8(u16 port, u8 value) {
    IPortDevice* device = findDevice(port);
    if (device == nullptr) {
        ++unmappedWrites_;
        return;
    }
    device->portWrite8(static_cast<u16>(port - device->basePort()), value);
}

u16 PortBus::read16(u16 port) {
    IPortDevice* device = findDevice(port);
    if (device == nullptr) {
        return static_cast<u16>(read8(port)) |
               (static_cast<u16>(read8(static_cast<u16>(port + 1))) << 8);
    }
    return device->portRead16(static_cast<u16>(port - device->basePort()));
}

void PortBus::write16(u16 port, u16 value) {
    IPortDevice* device = findDevice(port);
    if (device == nullptr) {
        write8(port, static_cast<u8>(value & 0xFF));
        write8(static_cast<u16>(port + 1), static_cast<u8>((value >> 8) & 0xFF));
        return;
    }
    device->portWrite16(static_cast<u16>(port - device->basePort()), value);
}

}  // namespace sampc
