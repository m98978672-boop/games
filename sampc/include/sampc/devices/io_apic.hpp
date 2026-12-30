#pragma once

#include "sampc/devices/local_apic.hpp"
#include "sampc/machine/device.hpp"

#include <array>

namespace sampc {

// IOAPIC (MMIO 0xFEC00000): 24 линии, регистр выбора IOREGSEL (0x00)
// и окно данных IOWIN (0x10). Записи перенаправления (RTE) задают
// вектор/полярность/триггер/маску; входные события приходят от
// устройств через pinRising/pinFalling (машина связывает их с
// наблюдателем линий PIC, чтобы legacy-устройства не менялись).
// Доставка — только Fixed mode локальному APIC, как делает ядро
// Windows 7 для обычных устройств.
class IoApic final : public IMemoryDevice {
public:
    explicit IoApic(LocalApic* lapic) : lapic_(lapic) { reset(); }

    void reset() override;
    void tick(u64 /*cycles*/) override;  // переоценка уровневых линий
    std::string_view name() const noexcept override { return "IOAPIC"; }

    u64 baseAddress() const noexcept override { return kBase; }
    u64 size() const noexcept override { return kSize; }
    u8 read8(u64 offset) override;
    void write8(u64 offset, u8 value) override;

    void pinRising(int pin);
    void pinFalling(int pin);

    static constexpr u64 kBase = 0xFEC00000;
    static constexpr u64 kSize = 0x1000;
    static constexpr int kPinCount = 24;

private:
    u32 readWindow32() const;        // значение по IOREGSEL
    void writeWindow32(u32 value);   // запись в IOWIN
    bool pinAsserted(int pin) const; // с учётом полярности RTE
    void evaluatePin(int pin);       // edge-доставка при фронте
    void deliver(int pin);           // запрос вектора в LAPIC

    LocalApic* lapic_;
    u32 regSel_ = 0;
    std::array<u8, 0x14> winShadow_{};  // сборка 32-бит записи в окно
    std::array<u64, kPinCount> redir_{};       // RTE: младшее слово - биты 0..31
    std::array<bool, kPinCount> pinHigh_{};    // сырое состояние входа
    std::array<bool, kPinCount> asserted_{};   // с учётом полярности
};

}  // namespace sampc
