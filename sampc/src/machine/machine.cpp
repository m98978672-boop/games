#include "sampc/machine/machine.hpp"

#include "sampc/devices/bios_image.hpp"
#include "sampc/engine/logger.hpp"

#include <string>

namespace sampc {
namespace {
constexpr u64 kConventionalRamSize = 0xA0000;    // 640K
constexpr u64 kHighRamBase = 0x100000;           // 1 MiB
constexpr std::size_t kBiosRomSize = 0x10000;    // 64K в F0000h..FFFFFh
constexpr u64 kBiosBase = 0xF0000;
}  // namespace

std::unique_ptr<RamDevice> Machine::makeHighRam(const Config& config) {
    if (config.ramSizeMb <= 1) {
        return nullptr;
    }
    const std::size_t bytes = static_cast<std::size_t>(config.ramSizeMb - 1) * 1024 * 1024;
    return std::make_unique<RamDevice>(bytes, kHighRamBase);
}

Machine::Machine(const Config& config)
    : config_(config),
      ramLow_(std::make_unique<RamDevice>(static_cast<std::size_t>(kConventionalRamSize), 0)),
      ramHigh_(makeHighRam(config)),
      rom_(std::make_unique<RomDevice>(kBiosRomSize, kBiosBase)),
      vga_(std::make_unique<VgaDevice>()),
      debugConsole_(std::make_unique<DebugConsoleDevice>()),
      pic_(std::make_unique<Pic8259>()),
      pit_(std::make_unique<Pit8254>(*pic_)),
      rtc_(std::make_unique<RtcCmos>(*pic_)),
      ps2_(std::make_unique<Ps2Controller>(*pic_)),
      dma_(std::make_unique<Dma8237>()),
      cpu_(std::make_unique<Cpu>(memoryBus_, portBus_)) {
    // Карта памяти.
    memoryBus_.addRegion(ramLow_.get());
    memoryBus_.addRegion(vga_.get());
    memoryBus_.addRegion(rom_.get());
    if (ramHigh_) {
        memoryBus_.addRegion(ramHigh_.get());
    }

    // Наш BIOS в ROM: код с нуля сегмента, reset-джамп на FFF0h.
    rom_->loadImage(kBiosCode, sizeof(kBiosCode), 0);
    rom_->loadImage(kBiosReset, sizeof(kBiosReset), kBiosResetOffset);

    // Порты ввода-вывода.
    portBus_.addDevice(debugConsole_.get());
    portBus_.addDevice(pic_->masterPortDevice());
    portBus_.addDevice(pic_->slavePortDevice());
    portBus_.addDevice(pit_.get());
    portBus_.addDevice(rtc_.get());
    portBus_.addDevice(ps2_.get());
    portBus_.addDevice(vga_.get());
    portBus_.addDevice(dma_->mainPortDevice());
    portBus_.addDevice(dma_->pagePortDevice());

    // Тики и сброса устройств — в детерминированном порядке.
    addDevice(pic_.get());
    addDevice(pit_.get());
    addDevice(rtc_.get());
    addDevice(ps2_.get());
    addDevice(vga_.get());
    addDevice(dma_.get());
    addDevice(ramLow_.get());
    if (ramHigh_) {
        addDevice(ramHigh_.get());
    }
    addDevice(debugConsole_.get());

    // Прерывания PIC доставляются CPU между инструкциями.
    cpu_->setInterruptHook([this] { return pic_->pollInterrupt(); });
}

void Machine::reset() {
    for (IDevice* device : tickDevices_) {
        device->reset();
    }
    cpu_->reset();
    Logger::debug("machine reset (ram_mb=" + std::to_string(config_.ramSizeMb) + ")");
}

void Machine::tick(u32 cycles) {
    cpu_->execute(cycles);
    // Устройствам достаётся полный бюджет тика: виртуальное время идёт,
    // даже если CPU встал в HLT и не потратил бюджет (иначе PIT никогда
    // не поднимет IRQ, который должен разбудить CPU).
    for (IDevice* device : tickDevices_) {
        device->tick(cycles);
    }
}

}  // namespace sampc
