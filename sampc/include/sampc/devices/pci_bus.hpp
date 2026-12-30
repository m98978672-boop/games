#pragma once

#include "sampc/machine/device.hpp"

#include <array>
#include <functional>
#include <map>
#include <utility>

namespace sampc {

// Минимальная шина PCI: реестр функций с их конфигурационным
// пространством (256 байт на функцию). Первое устройство на шине 0 -
// хост-бридж 440FX; он же отвечает за порты 0xCF8/0xCFC (CF8 - адрес,
// CFC - данные), как настоящее железо.
// Устройство-на-владельце BAR может повесить колбэк на запись BAR:
// при смене адреса регистры устройства переезжают следом.
class PciBus final {
public:
    struct Identity {
        u16 vendorId = 0;
        u16 deviceId = 0;
        u8 revision = 0;
        u8 progIf = 0;
        u8 subclass = 0;
        u8 classCode = 0;
        u16 subsystemVendor = 0;
        u16 subsystemId = 0;
        u8 interruptLine = 0;
        u8 interruptPin = 0;
    };

    struct BarSpec {
        u32 defaultValue = 0;   // значение после сброса
        u32 writeMask = 0;      // какие биты гость может менять (0 = BAR жёсткий)
    };

    using BarWriteCallback = std::function<void(u32 newValue)>;

    // Регистрирует функцию. bars[i] описывает BAR0..BAR5 (i>=count неактивны).
    void addFunction(int device, int function, const Identity& identity,
                     const std::array<BarSpec, 6>& bars);
    void setBarWriteCallback(int device, int function, int barIndex, BarWriteCallback callback);

    u8 readConfigByte(int device, int function, u8 offset) const;
    void writeConfigByte(int device, int function, u8 offset, u8 value);

    u16 readConfigWord(int device, int function, u8 offset) const;
    u32 readConfigDword(int device, int function, u8 offset) const;
    void writeConfigWord(int device, int function, u8 offset, u16 value);
    void writeConfigDword(int device, int function, u8 offset, u32 value);

    u32 barValue(int device, int function, int barIndex) const;
    bool functionPresent(int device, int function) const;

    // Маршрутизация PCI-прерываний через PIIX3 (функция 01.0):
    // пины устройств свиззлятся на PIRQA..D (регистры маршрутизации
    // 0x60..0x63), значение регистра - номер IRQ/GSI лини (бит 7 -
    // отключено). Доставка - колбэк владельца шины (обычно машина:
    // линия IRQ -> PIC, а оттуда observer уже ведёт в IOAPIC).
    using IrqDeliverCallback = std::function<void(int gsi, bool asserted)>;
    void setIrqDeliverCallback(IrqDeliverCallback callback) { irqDeliver_ = std::move(callback); }
    void routeInterrupt(int device, int function, int pin, bool asserted);

    // Сброс: конфигурация возвращается к значениям регистрации,
    // BAR-колбэки получают дефолтное значение.
    void reset();

private:
    struct Function {
        std::array<u8, 256> config{};
        std::array<u8, 256> defaults{};
        std::array<BarWriteCallback, 6> barCallbacks{};
        std::array<BarSpec, 6> bars{};
    };
    using Key = std::pair<int, int>;

    Function* find(int device, int function);
    const Function* find(int device, int function) const;
    static u8 writableMaskFor(const Function& fn, u8 offset);

    std::map<Key, Function> functions_;
    IrqDeliverCallback irqDeliver_;
};

// Хост-бридж 440FX со стороны портов: 0xCF8 - CONFIG_ADDRESS (dword),
// 0xCFC..0xCFF - CONFIG_DATA. Чтения отсутствующей функции дают 0xFF.
class PciHostBridge final : public IPortDevice {
public:
    explicit PciHostBridge(PciBus& bus) : bus_(bus) {}

    void reset() override;
    void tick(u64 /*cycles*/) override {}
    std::string_view name() const noexcept override { return "PCI host bridge 440FX"; }

    u16 basePort() const noexcept override { return 0xCF8; }
    u16 portCount() const noexcept override { return 8; }
    u8 portRead8(u16 offset) override;
    void portWrite8(u16 offset, u8 value) override;

private:
    bool decodeAddress(int& device, int& function, u8& regOffset, u8& byteInReg) const;

    PciBus& bus_;
    u32 latch_ = 0;
};

// Стандартные функции нашей платы: 440FX (00.0), PIIX3 ISA (01.0),
// PIIX3 IDE (01.1). IDE регистрирует машина через IdeController.
void register440fxHostBridge(PciBus& bus);
void registerPiix3IsaBridge(PciBus& bus);

}  // namespace sampc
