#pragma once

#include "sampc/cpu/cpu.hpp"
#include "sampc/devices/debug_console.hpp"
#include "sampc/devices/disk_image.hpp"
#include "sampc/devices/dma8237.hpp"
#include "sampc/devices/ide_controller.hpp"
#include "sampc/devices/pci_bus.hpp"
#include "sampc/devices/pic8259.hpp"
#include "sampc/devices/pit8254.hpp"
#include "sampc/devices/ps2_controller.hpp"
#include "sampc/devices/ram.hpp"
#include "sampc/devices/rom.hpp"
#include "sampc/devices/rtc_cmos.hpp"
#include "sampc/devices/vga.hpp"
#include "sampc/devices/acpi_pm.hpp"
#include "sampc/devices/hpet.hpp"
#include "sampc/devices/io_apic.hpp"
#include "sampc/devices/local_apic.hpp"
#include "sampc/engine/config.hpp"
#include "sampc/machine/bus.hpp"

#include <memory>
#include <vector>

namespace sampc {

// Виртуальная машина: связывает воедино CPU, шины и устройства в карту
// памяти классического ПК:
//   00000h..9FFFFh  обычная RAM (640K)
//   A0000h..BFFFFh  видеопамять VGA (текст — B8000h)
//   F0000h..FFFFFh  ROM с нашим BIOS (reset-вектор F000:FFF0)
//   100000h..       extended RAM
class Machine {
public:
    explicit Machine(const Config& config);

    void reset();
    // Один тик машины: CPU исполняет до cycles инструкций, затем
    // устройства получают свои циклы. Порядок важен для детерминизма.
    void tick(u32 cycles);

    // Регистрация устройства: машина начинает звать его reset/tick.
    void addDevice(IDevice* device) { tickDevices_.push_back(device); }

    const Config& config() const { return config_; }
    MemoryBus& memoryBus() { return memoryBus_; }
    const MemoryBus& memoryBus() const { return memoryBus_; }
    PortBus& portBus() { return portBus_; }
    const PortBus& portBus() const { return portBus_; }
    Cpu& cpu() { return *cpu_; }
    const Cpu& cpu() const { return *cpu_; }

    RamDevice& ram() { return *ramLow_; }  // обычная память до A0000h
    RamDevice* ramHigh() { return ramHigh_.get(); }
    RomDevice& rom() { return *rom_; }
    VgaDevice& vga() { return *vga_; }
    Pic8259& pic() { return *pic_; }
    Pit8254& pit() { return *pit_; }
    RtcCmos& rtc() { return *rtc_; }
    Ps2Controller& ps2() { return *ps2_; }
    Dma8237& dma() { return *dma_; }
    DebugConsoleDevice& debugConsole() { return *debugConsole_; }
    const DebugConsoleDevice& debugConsole() const { return *debugConsole_; }
    IdeController& ide() { return ide_; }
    const IdeController& ide() const { return ide_; }
    LocalApic& lapic() { return lapic_; }
    const LocalApic& lapic() const { return lapic_; }
    IoApic& ioapic() { return ioapic_; }
    const IoApic& ioapic() const { return ioapic_; }
    Hpet& hpet() { return hpet_; }
    const Hpet& hpet() const { return hpet_; }
    PciBus& pciBus() { return pciBus_; }
    const PciBus& pciBus() const { return pciBus_; }

    // Подключение носителей: HDD - primary master, CD - secondary master.
    // Если путь из конфига не открылся, машина честно пишет ошибку в лог
    // и продолжает без этого носителя (BIOS сообщит NO BOOTABLE DEVICE).
    bool attachHardDiskFile(const std::string& path, bool writable, std::string& error);
    bool attachCdRomFile(const std::string& path, std::string& error);
    void attachHardDiskBytes(std::vector<u8> data);
    void attachCdRomBytes(std::vector<u8> data);

private:
    static std::unique_ptr<RamDevice> makeHighRam(const Config& config);

    Config config_;
    std::unique_ptr<RamDevice> ramLow_;
    std::unique_ptr<RamDevice> ramHigh_;
    std::unique_ptr<RomDevice> rom_;
    std::unique_ptr<VgaDevice> vga_;
    std::unique_ptr<DebugConsoleDevice> debugConsole_;
    MemoryBus memoryBus_;
    PortBus portBus_;
    std::unique_ptr<Pic8259> pic_;
    std::unique_ptr<Pit8254> pit_;
    std::unique_ptr<RtcCmos> rtc_;
    std::unique_ptr<Ps2Controller> ps2_;
    std::unique_ptr<Dma8237> dma_;
    PciBus pciBus_;
    PciHostBridge hostBridge_{pciBus_};
    IdeController ide_;
    // Этап 5: APIC-стек и ACPI PM. Порядок важен: IOAPIC ссылается
    // на LAPIC, HPET — на IOAPIC.
    LocalApic lapic_;
    IoApic ioapic_{&lapic_};
    Hpet hpet_{&ioapic_};
    AcpiPmDevice acpiPm_;
    bool resetRequested_ = false;
    std::unique_ptr<Cpu> cpu_;
    std::vector<IDevice*> tickDevices_;
};

}  // namespace sampc
