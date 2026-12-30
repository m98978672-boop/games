#pragma once

#include "sampc/machine/device.hpp"

#include <array>

namespace sampc {

class Pic8259;

// Программируемый интервал-таймер 8254: каналы 0..2 на портах 0x40..0x43.
// Терминальный сигнал канала 0 идёт в IRQ0 контроллера прерываний.
class Pit8254 final : public IPortDevice {
public:
    explicit Pit8254(Pic8259& pic) : pic_(pic) {}

    void reset() override;
    void tick(u64 cycles) override;
    std::string_view name() const noexcept override { return "PIT8254"; }

    u16 basePort() const noexcept override { return 0x40; }
    u16 portCount() const noexcept override { return 4; }
    u8 portRead8(u16 offset) override;
    void portWrite8(u16 offset, u8 value) override;

    // Для тестов и отладчика.
    u16 channelCount(int channel) const;
    u16 channelReload(int channel) const;
    u8 channelMode(int channel) const;
    bool channelOutput(int channel) const;

private:
    struct Channel {
        u16 reload = 0;
        u32 count = 0;  // u32: делитель 65536 не влезает в u16
        u8 mode = 0;
        u8 accessMode = 0;  // 1=только младший, 2=только старший, 3=младший+старший
        bool writeHighNext = false;
        bool readHighNext = false;
        u16 latch = 0;
        bool latchPending = false;
        bool latchHighNext = false;
        bool output = false;
    };

    void writeControl(u8 value);
    void writeCounter(int channel, u8 value);
    u8 readCounter(int channel);
    void stepChannel(int channel, u64& cyclesLeft);

    Pic8259& pic_;
    std::array<Channel, 3> channels_{};
};

}  // namespace sampc
