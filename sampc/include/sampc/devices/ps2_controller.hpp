#pragma once

#include "sampc/machine/device.hpp"

#include <deque>

namespace sampc {

class Pic8259;

// Контроллер клавиатуры i8042 (PS/2): порт данных 0x60, статус/команды 0x64.
// Клавиатура шлёт сканкоды Set1, мышь — пакеты по 3 байта; контроллер
// складывает байты в очередь и поднимает IRQ1/IRQ12, если гость их разрешил.
class Ps2Controller final : public IPortDevice {
public:
    explicit Ps2Controller(Pic8259& pic) : pic_(pic) {}

    void reset() override;
    void tick(u64 /*cycles*/) override {}
    std::string_view name() const noexcept override { return "PS/2 i8042"; }

    u16 basePort() const noexcept override { return 0x60; }
    u16 portCount() const noexcept override { return 5; }  // 0x60..0x64
    u8 portRead8(u16 offset) override;
    void portWrite8(u16 offset, u8 value) override;

    // Хостовая сторона: сюда frontend кладёт события настоящих клавиш/мыши.
    void injectKeyboardByte(u8 scancodeSet1);
    void injectMousePacket(int dx, int dy, bool left, bool right, bool middle);

    u8 commandByte() const { return commandByte_; }
    std::size_t queuedBytes() const { return output_.size(); }

private:
    void enqueue(u8 byte, int irqLine);
    void writeCommand(u8 value);
    void writeData(u8 value);
    void keyboardCommand(u8 value);

    Pic8259& pic_;
    std::deque<u8> output_;
    u8 commandByte_ = 0;
    bool expectCommandByte_ = false;
    bool expectMouseByte_ = false;
    bool keyboardScanning_ = true;
    bool keyboardParamPending_ = false;
    bool lastWasCommand_ = false;
};

}  // namespace sampc
