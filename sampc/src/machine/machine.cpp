#include "sampc/machine/machine.hpp"

#include "sampc/devices/acpi_tables.hpp"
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
      ide_(*pic_, memoryBus_),
      cpu_(std::make_unique<Cpu>(memoryBus_, portBus_)) {
    // Карта памяти.
    memoryBus_.addRegion(ramLow_.get());
    memoryBus_.addRegion(vga_.get());
    memoryBus_.addRegion(rom_.get());
    if (ramHigh_) {
        memoryBus_.addRegion(ramHigh_.get());
    }
    // APIC/HPET живут в старшем MMIO-пространстве 0xFEC00000+.
    memoryBus_.addRegion(&lapic_);
    memoryBus_.addRegion(&ioapic_);
    memoryBus_.addRegion(&hpet_);

    // Наш BIOS в ROM: код с нуля сегмента, reset-джамп на FFF0h.
    rom_->loadImage(kBiosCode, sizeof(kBiosCode), 0);
    rom_->loadImage(kBiosReset, sizeof(kBiosReset), kBiosResetOffset);
    // SMBIOS-структуры - на свободном месте ROM (адрес не обязан
    // совпадать с кодом BIOS: загрузчики ищут сигнатуру $SMB$).
    buildSmbiosTables(*rom_, config_.ramSizeMb);

    // Плата: 440FX + PIIX3. Конфигурационное пространство PCI
    // регистрируют сами устройства; host bridge отвечает за CF8/CFC.
    register440fxHostBridge(pciBus_);
    registerPiix3IsaBridge(pciBus_);
    ide_.registerPciFunction(pciBus_);
    // PCI-прерывание IDE (INTA) маршрутизируется через PIIX3 PIRQ
    // в линию IRQ; PIC observer дальше ведёт её в IOAPIC.
    ide_.setPciIrqCallback([this](bool asserted) {
        pciBus_.routeInterrupt(1, 1, 1, asserted);
    });
    pciBus_.setIrqDeliverCallback([this](int gsi, bool asserted) {
        if (asserted) {
            pic_->raiseIrq(gsi);
        } else {
            pic_->lowerIrq(gsi);
        }
    });

    // Образы из конфига подключаются до первого reset: BIOS на POST
    // сразу видит носитель и может с него загрузиться.
    if (!config_.diskImage.empty()) {
        std::string error;
        if (!attachHardDiskFile(config_.diskImage, !config_.diskReadonly, error)) {
            Logger::error("hard disk image not attached: " + error);
        }
    }
    if (!config_.cdImage.empty()) {
        std::string error;
        if (!attachCdRomFile(config_.cdImage, error)) {
            Logger::error("CD image not attached: " + error);
        }
    }

    // Порты ввода-вывода.
    portBus_.addDevice(&hostBridge_);
    portBus_.addDevice(ide_.taskfilePortDevice(IdeController::kPrimary));
    portBus_.addDevice(ide_.controlPortDevice(IdeController::kPrimary));
    portBus_.addDevice(ide_.taskfilePortDevice(IdeController::kSecondary));
    portBus_.addDevice(ide_.controlPortDevice(IdeController::kSecondary));
    portBus_.addDevice(ide_.busMasterPortDevice());
    portBus_.addDevice(debugConsole_.get());
    portBus_.addDevice(pic_->masterPortDevice());
    portBus_.addDevice(pic_->slavePortDevice());
    portBus_.addDevice(pit_.get());
    portBus_.addDevice(rtc_.get());
    portBus_.addDevice(ps2_.get());
    portBus_.addDevice(vga_.get());
    portBus_.addDevice(dma_->mainPortDevice());
    portBus_.addDevice(dma_->pagePortDevice());
    portBus_.addDevice(acpiPm_.pmPortDevice());
    portBus_.addDevice(acpiPm_.smiPortDevice());
    portBus_.addDevice(acpiPm_.resetPortDevice());
    acpiPm_.setResetCallback([this] { resetRequested_ = true; });

    // Линии PIC параллельно уходят в IOAPIC: legacy-устройства при
    // этом не меняются, а гость в APIC-режиме получит прерывания
    // через маршрутизацию RTE.
    pic_->setIrqObserver([this](int line, bool raised) {
        if (raised) {
            ioapic_.pinRising(line);
        } else {
            ioapic_.pinFalling(line);
        }
    });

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
    addDevice(&hostBridge_);
    addDevice(&ide_);
    addDevice(&lapic_);
    addDevice(&ioapic_);
    addDevice(&hpet_);
    addDevice(&acpiPm_);

    // Прерывания доставляются CPU между инструкциями. В APIC-режиме
    // побеждает больший класс вектора (старший ниббл); в legacy
    // LAPIC молчит (все LVT замаскированы), и работает PIC как раньше.
    cpu_->setInterruptHook([this] {
        const int lapicVector = lapic_.peekInterrupt();
        const int picVector = pic_->peekInterrupt();
        if (lapicVector >= 0 && picVector >= 0) {
            return (lapicVector >> 4) >= (picVector >> 4) ? lapic_.pollInterrupt()
                                                          : pic_->pollInterrupt();
        }
        if (lapicVector >= 0) {
            return lapic_.pollInterrupt();
        }
        return picVector >= 0 ? pic_->pollInterrupt() : -1;
    });
}

bool Machine::attachHardDiskFile(const std::string& path, bool writable, std::string& error) {
    return ide_.attachHardDiskFile(IdeController::kPrimary, 0, path, writable, error);
}

bool Machine::attachCdRomFile(const std::string& path, std::string& error) {
    return ide_.attachCdRomFile(IdeController::kSecondary, 0, path, error);
}

void Machine::attachHardDiskBytes(std::vector<u8> data) {
    ide_.attachHardDiskBytes(IdeController::kPrimary, 0, std::move(data));
}

void Machine::attachCdRomBytes(std::vector<u8> data) {
    ide_.attachCdRomBytes(IdeController::kSecondary, 0, std::move(data));
}

void Machine::reset() {
    for (IDevice* device : tickDevices_) {
        device->reset();
    }
    cpu_->reset();
    // ACPI-таблицы и BDA пишутся поверх уже сброшенной RAM.
    buildAcpiTables(memoryBus_);
    // CMOS-регистры размера памяти: BIOS INT 15h AH=88h/E801h их читает.
    const u32 extKb = config_.ramSizeMb > 1 ? (config_.ramSizeMb - 1) * 1024 : 0;
    const auto cmosWrite = [this](u8 reg, u8 value) {
        portBus_.write8(0x70, reg);
        portBus_.write8(0x71, value);
    };
    cmosWrite(0x30, static_cast<u8>(640));
    cmosWrite(0x31, static_cast<u8>(640 >> 8));
    cmosWrite(0x34, static_cast<u8>(extKb));
    cmosWrite(0x35, static_cast<u8>(extKb >> 8));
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
    if (resetRequested_) {  // запись в порт 0xCF9
        resetRequested_ = false;
        reset();
    }
}

}  // namespace sampc
