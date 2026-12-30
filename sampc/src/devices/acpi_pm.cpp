#include "sampc/devices/acpi_pm.hpp"

namespace sampc {

void AcpiPmDevice::reset() {
    pm1EvtSts_ = 0;
    pm1Cnt_ = 0x0001;  // SCI_EN поднят: Windows видит включённый ACPI
    pmTimer_ = 0;
    gpe0Sts_ = 0;
    gpe0En_ = 0;
    smiCmd_ = 0;
    resetReg_ = 0x02;
}

void AcpiPmDevice::tick(u64 cycles) {
    pmTimer_ += static_cast<u32>(cycles);
}

u32 AcpiPmDevice::readPm32(u16 offset) {
    if (offset == 0x08) {  // PM_TMR_BLK: 32-битный счётчик
        return pmTimer_;
    }
    if (offset >= 0x20) {  // GPE0: STS|EN двумя байтами
        return static_cast<u32>(gpe0Sts_) | (static_cast<u32>(gpe0En_) << 8);
    }
    return 0;
}

u8 AcpiPmDevice::readPmByte(u16 offset) {
    switch (offset) {
        case 0x00: return static_cast<u8>(pm1EvtSts_);
        case 0x01: return static_cast<u8>(pm1EvtSts_ >> 8);
        case 0x04: return static_cast<u8>(pm1Cnt_);
        case 0x05: return static_cast<u8>(pm1Cnt_ >> 8);
        case 0x08: return static_cast<u8>(pmTimer_);
        case 0x09: return static_cast<u8>(pmTimer_ >> 8);
        case 0x0A: return static_cast<u8>(pmTimer_ >> 16);
        case 0x0B: return static_cast<u8>(pmTimer_ >> 24);
        case 0x20: return gpe0Sts_;
        case 0x21: return gpe0En_;
        default: return 0xFF;
    }
}

void AcpiPmDevice::writePmByte(u16 offset, u8 value) {
    switch (offset) {
        case 0x00: pm1EvtSts_ = static_cast<u16>(pm1EvtSts_ & ~value); break;
        case 0x01: pm1EvtSts_ = static_cast<u16>(pm1EvtSts_ & ~(static_cast<u16>(value) << 8)); break;
        case 0x04: pm1Cnt_ = static_cast<u16>((pm1Cnt_ & 0xFF00u) | value); break;
        case 0x05: pm1Cnt_ = static_cast<u16>((pm1Cnt_ & 0x00FFu) | (static_cast<u16>(value) << 8)); break;
        case 0x20: gpe0Sts_ = static_cast<u8>(gpe0Sts_ & ~value); break;
        case 0x21: gpe0En_ = value; break;
        default: break;  // таймер пишется только чтением; остальное игнор
    }
}

u8 AcpiPmDevice::readSmiByte() {
    return smiCmd_;
}

void AcpiPmDevice::writeSmiByte(u8 value) {
    smiCmd_ = value;
    if (value == 0xF0) {  // ACPI_ENABLE
        pm1Cnt_ = static_cast<u16>(pm1Cnt_ | 0x0001u);
    } else if (value == 0xF1) {  // ACPI_DISABLE
        pm1Cnt_ = static_cast<u16>(pm1Cnt_ & ~0x0001u);
    }
}

u8 AcpiPmDevice::readResetByte() {
    return resetReg_;
}

void AcpiPmDevice::writeResetByte(u8 value) {
    resetReg_ = value;
    if ((value & 0x02u) != 0 && resetCallback_) {
        resetCallback_();
    }
}

u8 AcpiPmDevice::BytePort::portRead8(u16) {
    return base_ == 0xB2 ? pm_->readSmiByte() : pm_->readResetByte();
}

void AcpiPmDevice::BytePort::portWrite8(u16, u8 value) {
    if (base_ == 0xB2) {
        pm_->writeSmiByte(value);
    } else {
        pm_->writeResetByte(value);
    }
}

}  // namespace sampc
