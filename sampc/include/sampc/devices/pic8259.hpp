#pragma once

#include "sampc/machine/device.hpp"
#include "sampc/machine/interrupt_controller.hpp"

#include <array>
#include <functional>
#include <memory>

namespace sampc {

// Пара контроллеров прерываний 8259A (master + slave, каскад на IRQ2).
// Устройства зовут raiseIrq/lowerIrq; гость программирует чипты через
// порты 0x20/0x21 и 0xA0/0xA1 (ICW1-4 при инициализации, OCW1 маски,
// OCW2 EOI, OCW3 выбор IRR/ISR). Приоритет фиксированный, полностью
// вложенный (fully nested) режим, как после настоящего ICW4.
class Pic8259 final : public IDevice {
public:
    void reset() override;
    void tick(u64 /*cycles*/) override {}
    std::string_view name() const noexcept override { return "PIC8259 x2"; }

    // Линии 0..15 — входные линии устройств (0 таймер, 1 клавиатура,
    // 8..15 slave). Линия 2 зарезервирована под каскад.
    void raiseIrq(int line);
    void lowerIrq(int line);

    // Если есть готовое к доставке прерывание: переносит его IRR->ISR
    // и возвращает вектор (база из ICW2 + номер линии), иначе -1.
    int pollInterrupt();

    // Тот же выбор, но без побочных эффектов: нужен машине, чтобы
    // сравнить приоритет PIC с LAPIC перед доставкой.
    int peekInterrupt() const;

    // Наблюдатель линий IRQ (для IOAPIC): зовётся на каждый raise/lower.
    using IrqObserver = std::function<void(int line, bool raised)>;
    void setIrqObserver(IrqObserver observer) { observer_ = std::move(observer); }

    bool pending(int line) const;
    u8 masterMask() const { return master_.mask; }
    u8 slaveMask() const { return slave_.mask; }
    u8 masterIrrSnapshot() const { return master_.irr.snapshot(); }
    u8 masterIsrSnapshot() const { return packBits(master_.isr); }

    // Доступ через порты (вызывают адаптеры ниже).
    u8 readCommand(bool slave);
    u8 readData(bool slave);
    void writeCommand(bool slave, u8 value);
    void writeData(bool slave, u8 value);

    IPortDevice* masterPortDevice() { return &masterPort_; }
    IPortDevice* slavePortDevice() { return &slavePort_; }

private:
    struct Chip {
        InterruptController irr;
        std::array<bool, 8> isr{};
        u8 mask = 0xFF;
        u8 vectorBase = 0;
        u8 icw3 = 0;
        u8 icw4 = 0;
        int initStage = 0;  // 0 = работа (OCW), 1..3 = приём ICW2..ICW4
        bool needIcw4 = false;
        bool singleMode = false;
        bool readIsr = false;
    };

    class PortDevice final : public IPortDevice {
    public:
        PortDevice(Pic8259* pic, bool slave) : pic_(pic), slave_(slave) {}
        void reset() override {}
        void tick(u64) override {}
        std::string_view name() const noexcept override { return slave_ ? "PIC slave ports" : "PIC master ports"; }
        u16 basePort() const noexcept override { return slave_ ? 0xA0 : 0x20; }
        u16 portCount() const noexcept override { return 2; }
        u8 portRead8(u16 offset) override {
            return offset == 0 ? pic_->readCommand(slave_) : pic_->readData(slave_);
        }
        void portWrite8(u16 offset, u8 value) override {
            if (offset == 0) pic_->writeCommand(slave_, value);
            else pic_->writeData(slave_, value);
        }

    private:
        Pic8259* pic_;
        bool slave_;
    };

    static u8 packBits(const std::array<bool, 8>& bits);
    int selectLine() const;  // линия 0..15 или -1, логика как в pollInterrupt
    IrqObserver observer_;
    static int highestSetBit(u8 value);  // младший номер установленного бита или -1
    void syncCascade();
    bool slaveHasPendingUnmasked() const;
    void sendEoi(Chip& chip, u8 value);

    Chip master_;
    Chip slave_;
    std::array<bool, 16> inputs_{};
    PortDevice masterPort_{this, false};
    PortDevice slavePort_{this, true};
};

}  // namespace sampc
