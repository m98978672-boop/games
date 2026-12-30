#pragma once

#include "sampc/core/types.hpp"

#include <string_view>

namespace sampc {

// Базовый интерфейс любого виртуального устройства.
// Устройство ничего не знает про хост: только своё состояние и тики по циклам.
class IDevice {
public:
    virtual ~IDevice() = default;

    virtual void reset() = 0;
    virtual void tick(u64 cycles) = 0;
    virtual std::string_view name() const noexcept = 0;
};

// Устройство, живущее в физическом адресном пространстве (RAM, MMIO-регистры).
// offset = адрес - baseAddress().
class IMemoryDevice : public virtual IDevice {
public:
    virtual u64 baseAddress() const noexcept = 0;
    virtual u64 size() const noexcept = 0;
    virtual u8 read8(u64 offset) = 0;
    virtual void write8(u64 offset, u8 value) = 0;

    bool contains(PhysAddr address) const {
        const u64 base = baseAddress();
        return address >= base && (address - base) < size();
    }
};

// Устройство на портах ввода-вывода (x86 IN/OUT): PIT, PIC, RTC, i8042...
class IPortDevice : public virtual IDevice {
public:
    virtual u16 basePort() const noexcept = 0;
    virtual u16 portCount() const noexcept = 0;
    virtual u8 portRead8(u16 offset) = 0;
    virtual void portWrite8(u16 offset, u8 value) = 0;

    // Словесный доступ одним обращением к устройству. Умолчание - сборка
    // из байтовых обращений (как у большинства регистров), но устройства
    // с16-битным портом данных (IDE 1F0h) переопределяют: для них пара
    // байтовых чтений соседних портов была бы неверна.
    virtual u16 portRead16(u16 offset) {
        return static_cast<u16>(portRead8(offset)) |
               (static_cast<u16>(portRead8(static_cast<u16>(offset + 1))) << 8);
    }
    virtual void portWrite16(u16 offset, u16 value) {
        portWrite8(offset, static_cast<u8>(value & 0xFF));
        portWrite8(static_cast<u16>(offset + 1), static_cast<u8>(value >> 8));
    }

    bool contains(u16 port) const {
        return port >= basePort() && (port - basePort()) < portCount();
    }
};

}  // namespace sampc
