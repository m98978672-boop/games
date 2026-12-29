#pragma once

#include "sampc/core/types.hpp"
#include "sampc/machine/device.hpp"

#include <vector>

namespace sampc {

// Шина физического адресного пространства гостя.
// Диспетчеризует обращения по устройствам-регионам; 16/32/64-битные
// обращения собирает из байтовых, как это делает настоящее железо
// (little-endian). Неадресованное чтение возвращает kOpenBusValue.
class MemoryBus {
public:
    void addRegion(IMemoryDevice* device);

    u8 read8(PhysAddr address);
    void write8(PhysAddr address, u8 value);
    u16 read16(PhysAddr address);
    void write16(PhysAddr address, u16 value);
    u32 read32(PhysAddr address);
    void write32(PhysAddr address, u32 value);
    u64 read64(PhysAddr address);
    void write64(PhysAddr address, u64 value);

    u64 unmappedReads() const { return unmappedReads_; }
    u64 unmappedWrites() const { return unmappedWrites_; }

private:
    IMemoryDevice* findRegion(PhysAddr address);

    std::vector<IMemoryDevice*> regions_;
    u64 unmappedReads_ = 0;
    u64 unmappedWrites_ = 0;
};

// Шина портов ввода-вывода x86 (IN/OUT).
class PortBus {
public:
    void addDevice(IPortDevice* device);

    u8 read8(u16 port);
    void write8(u16 port, u8 value);
    u16 read16(u16 port);
    void write16(u16 port, u16 value);

    u64 unmappedReads() const { return unmappedReads_; }
    u64 unmappedWrites() const { return unmappedWrites_; }

private:
    IPortDevice* findDevice(u16 port);

    std::vector<IPortDevice*> devices_;
    u64 unmappedReads_ = 0;
    u64 unmappedWrites_ = 0;
};

}  // namespace sampc
