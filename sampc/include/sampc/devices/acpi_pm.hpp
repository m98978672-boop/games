#pragma once

#include "sampc/machine/device.hpp"

#include <functional>

namespace sampc {

// ACPI PM IO-набор PIIX3/PIIX4 на портах 0x400..0x42F:
// PM1a_EVT_STS (0x400), PM1a_CNT (0x404, SCI_EN сразу поднят —
// Windows это принимает), PM_TMR (0x408, 32-бит таймер), GPE0 (0x420).
// Отдельные адаптеры: SMI_CMD на 0xB2 и порт сброса 0xCF9
// (запись бита 1 — запрос сброса машины, как на настоящем железе).
class AcpiPmDevice final : public IDevice {
public:
    void reset() override;
    void tick(u64 cycles) override;
    std::string_view name() const noexcept override { return "ACPI PM"; }

    void setResetCallback(std::function<void()> callback) {
        resetCallback_ = std::move(callback);
    }

    IPortDevice* pmPortDevice() { return &pmPort_; }
    IPortDevice* smiPortDevice() { return &smiPort_; }
    IPortDevice* resetPortDevice() { return &resetPort_; }

    bool sciEnabled() const { return (pm1Cnt_ & 1u) != 0; }

private:
    class PmPort final : public IPortDevice {
    public:
        explicit PmPort(AcpiPmDevice* pm) : pm_(pm) {}
        void reset() override {}
        void tick(u64) override {}
        std::string_view name() const noexcept override { return "ACPI PM ports"; }
        u16 basePort() const noexcept override { return 0x400; }
        u16 portCount() const noexcept override { return 0x30; }
        u8 portRead8(u16 offset) override { return pm_->readPmByte(offset); }
        void portWrite8(u16 offset, u8 value) override { pm_->writePmByte(offset, value); }

    private:
        AcpiPmDevice* pm_;
    };

    class BytePort final : public IPortDevice {
    public:
        BytePort(AcpiPmDevice* pm, u16 base, const char* label)
            : pm_(pm), base_(base), label_(label) {}
        void reset() override {}
        void tick(u64) override {}
        std::string_view name() const noexcept override { return label_; }
        u16 basePort() const noexcept override { return base_; }
        u16 portCount() const noexcept override { return 1; }
        u8 portRead8(u16) override;
        void portWrite8(u16, u8 value) override;

    private:
        AcpiPmDevice* pm_;
        u16 base_;
        const char* label_;
    };

    u8 readPmByte(u16 offset);
    void writePmByte(u16 offset, u8 value);
    u32 readPm32(u16 offset);
    u8 readSmiByte();
    void writeSmiByte(u8 value);
    u8 readResetByte();
    void writeResetByte(u8 value);

    u16 pm1EvtSts_ = 0;   // статусные биты (запись единицы очищает)
    u16 pm1Cnt_ = 0;      // бит0 SCI_EN, биты10-12 SLP_TYP, бит13 SLP_EN
    u32 pmTimer_ = 0;
    u8 gpe0Sts_ = 0;
    u8 gpe0En_ = 0;
    u8 smiCmd_ = 0;
    u8 resetReg_ = 0x02;
    std::function<void()> resetCallback_;

    PmPort pmPort_{this};
    BytePort smiPort_{this, 0xB2, "SMI_CMD"};
    BytePort resetPort_{this, 0xCF9, "Reset control"};
};

}  // namespace sampc
