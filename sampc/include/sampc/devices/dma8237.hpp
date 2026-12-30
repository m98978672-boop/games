#pragma once

#include "sampc/machine/bus.hpp"
#include "sampc/machine/device.hpp"

#include <array>
#include <functional>

namespace sampc {

// Контроллер DMA 8237 (главный, каналы 0..3): регистры адреса/счётчика,
// страница памяти, режим, маска, flip-flop. Само перемещение байтов
// делает execute() через колбэки устройства-потребителя (диск, звук):
// контроллер только честно ведёт адрес/счётчик и зовёт terminal count.
class Dma8237 final : public IDevice {
public:
    enum class Direction {
        ToDevice,   // память -> устройство (DMA "read" по терминологии 8237)
        ToMemory,   // устройство -> память (DMA "write")
    };
    using ByteSource = std::function<u8()>;
    using ByteSink = std::function<void(u8)>;

    void reset() override;
    void tick(u64 /*cycles*/) override {}
    std::string_view name() const noexcept override { return "DMA8237"; }

    // Одно перемещение по каналу: count+1 байт по page<<16|current. Возвращает
    // число перемещённых байт. Направление задаёт потребитель явно.
    std::size_t execute(int channel, MemoryBus& bus, Direction direction,
                        ByteSource source, ByteSink sink);

    // Порт-доступ (вызывают адаптеры ниже).
    u8 readRegister(u16 offset);
    void writeRegister(u16 offset, u8 value);
    void writePageRegister(int channel, u8 value);
    u8 pageRegister(int channel) const;

    int channelAddress(int channel) const;
    int channelCount(int channel) const;
    bool channelMasked(int channel) const;
    int lastTerminalChannel() const { return lastTerminalChannel_; }

    IPortDevice* mainPortDevice() { return &mainPort_; }
    IPortDevice* pagePortDevice() { return &pagePort_; }

private:
    struct Channel {
        u16 baseAddress = 0;
        u16 currentAddress = 0;
        u16 baseCount = 0;
        u16 currentCount = 0;
        u8 page = 0;
        u8 mode = 0;
        bool masked = true;
    };

    class PortDevice final : public IPortDevice {
    public:
        PortDevice(Dma8237* dma, bool page) : dma_(dma), page_(page) {}
        void reset() override {}
        void tick(u64) override {}
        std::string_view name() const noexcept override { return page_ ? "DMA page regs" : "DMA8237 ports"; }
        u16 basePort() const noexcept override { return page_ ? 0x81 : 0x00; }
        u16 portCount() const noexcept override { return page_ ? 7 : 16; }
        u8 portRead8(u16 offset) override;
        void portWrite8(u16 offset, u8 value) override;

    private:
        Dma8237* dma_;
        bool page_;
    };

    std::array<Channel, 4> channels_{};
    bool flipFlop_ = false;
    u8 commandReg_ = 0;
    int lastTerminalChannel_ = -1;
    PortDevice mainPort_{this, false};
    PortDevice pagePort_{this, true};
};

}  // namespace sampc
