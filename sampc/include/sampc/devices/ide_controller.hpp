#pragma once

#include "sampc/devices/disk_image.hpp"
#include "sampc/devices/pci_bus.hpp"
#include "sampc/machine/bus.hpp"
#include "sampc/machine/device.hpp"

#include <array>
#include <functional>
#include <string>
#include <string_view>
#include <vector>

namespace sampc {

class Pic8259;

// Контроллер IDE из набора PIIX3 (функция PCI 00:01.1):
// два канала (primary 1F0h/IRQ14, secondary 170h/IRQ15), master/slave,
// ATA PIO (LBA28/LBA/ext, CHS), IDENTIFY(+PACKET), ATAPI PACKET с
// базовыми SCSI-командами (READ10/12, INQUIRY, READ CAPACITY, REQUEST
// SENSE, TEST UNIT READY) и bus-master DMA по PRD-таблице.
// Transfers PIO синхронны: сектор целиком буферизуется устройством,
// гость читает/пишет слова через порт данных - как проверяемое железо.
class IdeController final : public IDevice {
public:
    static constexpr int kPrimary = 0;
    static constexpr int kSecondary = 1;
    static constexpr u32 kDefaultBusMasterBase = 0xC000;

    IdeController(Pic8259& pic, MemoryBus& memoryBus) : pic_(pic), memoryBus_(memoryBus) {}

    // Уровень PCI-линии прерывания контроллера (общий INTA обоих
    // каналов). Если установлен, машина маршрутизирует его через
    // PIIX3 PIRQ -> IRQ; без колбэка - старое прямое поднятие PIC.
    using PciIrqCallback = std::function<void(bool asserted)>;
    void setPciIrqCallback(PciIrqCallback callback) { pciIrqCallback_ = std::move(callback); }

    void reset() override;
    void tick(u64 /*cycles*/) override {}
    std::string_view name() const noexcept override { return "PIIX3 IDE"; }

    // Подключение носителей (до reset или в любой момент - устройство
    // покажет себя при следующем выборе мастер/слейв).
    bool attachDisk(int channel, int drive, DiskImage&& image);
    bool attachHardDiskFile(int channel, int drive, const std::string& path, bool writable,
                            std::string& error);
    bool attachCdRomFile(int channel, int drive, const std::string& path, std::string& error);
    void attachHardDiskBytes(int channel, int drive, std::vector<u8> data);
    void attachCdRomBytes(int channel, int drive, std::vector<u8> data);
    const DiskImage* diskImage(int channel, int drive) const;
    bool drivePresent(int channel, int drive) const;

    // Регистрация PCI-функции 00:01.1 (BAR4 - bus-master регистры).
    void registerPciFunction(PciBus& bus);
    u32 busMasterBase() const { return busMasterBase_; }
    u8 busMasterStatus(int channel) const;

    IPortDevice* taskfilePortDevice(int channel) { return &taskAdapters_[static_cast<std::size_t>(channel)]; }
    IPortDevice* controlPortDevice(int channel) { return &controlAdapters_[static_cast<std::size_t>(channel)]; }
    IPortDevice* busMasterPortDevice() { return &busMasterAdapter_; }

    // Доступ для отладки/тестов.
    u8 statusRegister(int channel) const;
    bool interruptPending(int channel) const;

private:
    struct Drive {
        DiskImage image;
        bool present() const { return image.present(); }
        bool atapi() const { return image.present() && image.kind() == DiskImage::Kind::CdRom; }
    };

    struct Transfer {
        enum class Kind { None, DataIn, DataOut, PacketOut };
        Kind kind = Kind::None;
        u64 nextLba = 0;          // следующий сектор на носителе
        u64 chunksAfterCurrent = 0;  // DataIn: секторов после буфера; DataOut: включая текущий
        u32 chunkSize = 512;
        std::array<u8, 2048> buffer{};
        std::size_t buffered = 0;  // байт в текущем буфере (DataIn/identify)
        std::size_t pos = 0;       // сколько уже передано гостю / принято от гостя
    };

    struct Channel {
        std::array<Drive, 2> drives;
        int selected = 0;
        u8 feature = 0;
        u8 sectorCount = 0;
        u8 lbaLow = 0;
        u8 lbaMid = 0;
        u8 lbaHigh = 0;
        u8 featureHi = 0;
        u8 sectorCountHi = 0;
        u8 lbaLowHi = 0;
        u8 lbaMidHi = 0;
        u8 lbaHighHi = 0;
        bool wroteHi[5] = {};
        u8 deviceHead = 0xE0;
        u8 control = 0;  // бит1 nIEN, бит2 SRST
        u8 errorReg = 0;
        bool errorFlag = false;
        bool irqPending = false;
        bool signatureShowing = true;
        Transfer transfer;
        // ATAPI sense (KEY/ASC/ASCQ) для REQUEST SENSE.
        u8 senseKey = 0;
        u8 senseAsc = 0;
        u8 senseAscq = 0;
        // Bus-master DMA.
        u8 bmCommand = 0;
        bool bmError = false;
        bool bmInterrupt = false;
        u32 bmPrdAddr = 0;
        bool pendingDma = false;
        bool pendingDmaWrite = false;
        u64 pendingDmaLba = 0;
        u64 pendingDmaSectors = 0;
    };

    class TaskfileAdapter final : public IPortDevice {
    public:
        TaskfileAdapter(IdeController* owner, int channel) : owner_(owner), channel_(channel) {}
        void reset() override {}
        void tick(u64) override {}
        std::string_view name() const noexcept override { return "IDE taskfile"; }
        u16 basePort() const noexcept override { return channel_ == 0 ? 0x1F0 : 0x170; }
        u16 portCount() const noexcept override { return 8; }
        u8 portRead8(u16 offset) override { return owner_->readTaskRegister(channel_, offset); }
        void portWrite8(u16 offset, u8 value) override { owner_->writeTaskRegister(channel_, offset, value); }
        u16 portRead16(u16 offset) override {
            return offset == 0 ? owner_->readDataWord(channel_)
                               : IPortDevice::portRead16(offset);
        }
        void portWrite16(u16 offset, u16 value) override {
            if (offset == 0) {
                owner_->writeDataWord(channel_, value);
            } else {
                IPortDevice::portWrite16(offset, value);
            }
        }

    private:
        IdeController* owner_;
        int channel_;
    };

    class ControlAdapter final : public IPortDevice {
    public:
        ControlAdapter(IdeController* owner, int channel) : owner_(owner), channel_(channel) {}
        void reset() override {}
        void tick(u64) override {}
        std::string_view name() const noexcept override { return "IDE control"; }
        u16 basePort() const noexcept override { return channel_ == 0 ? 0x3F6 : 0x376; }
        u16 portCount() const noexcept override { return 1; }
        u8 portRead8(u16 /*offset*/) override { return owner_->readAltStatus(channel_); }
        void portWrite8(u16 /*offset*/, u8 value) override { owner_->writeControl(channel_, value); }

    private:
        IdeController* owner_;
        int channel_;
    };

    class BusMasterAdapter final : public IPortDevice {
    public:
        explicit BusMasterAdapter(IdeController* owner) : owner_(owner) {}
        void reset() override {}
        void tick(u64) override {}
        std::string_view name() const noexcept override { return "IDE bus master"; }
        u16 basePort() const noexcept override {
            return static_cast<u16>(owner_->busMasterBase_ & 0xFFFF);
        }
        u16 portCount() const noexcept override { return 16; }
        u8 portRead8(u16 offset) override { return owner_->readBusMasterRegister(offset); }
        void portWrite8(u16 offset, u8 value) override { owner_->writeBusMasterRegister(offset, value); }

    private:
        IdeController* owner_;
    };

    const Drive* selectedDrive(const Channel& ch) const;
    Drive* selectedDrive(Channel& ch);
    static int irqLine(int channel) { return channel == 0 ? 14 : 15; }
    bool interruptsEnabled(const Channel& ch) const { return (ch.control & 0x02) == 0; }

    void resetChannel(Channel& ch);
    u8 computeStatus(const Channel& ch) const;
    void raiseInterruptIfEnabled(Channel& ch, int channelIndex);
    void finishWithError(Channel& ch, int channelIndex, u8 errorCode);
    void finishOk(Channel& ch, int channelIndex);

    // Загрузка следующего сектора в буфер DataIn. false - конец/ошибка.
    bool loadNextChunkIn(Channel& ch, int channelIndex);
    void startDataInFromDisk(Channel& ch, int channelIndex, u64 firstLba, u64 sectors, u32 chunkSize);
    void startDataInBuffer(Channel& ch, int channelIndex, const u8* data, std::size_t bytes);
    void advanceAfterChunkIn(Channel& ch, int channelIndex);
    void finishChunkOut(Channel& ch, int channelIndex);

    u16 readDataWord(int channelIndex);
    void writeDataWord(int channelIndex, u16 value);
    u8 readDataByte(int channelIndex);
    void writeDataByte(int channelIndex, u8 value);

    u8 readTaskRegister(int channelIndex, u16 offset);
    void writeTaskRegister(int channelIndex, u16 offset, u8 value);
    u8 readAltStatus(int channelIndex);
    void writeControl(int channelIndex, u8 value);

    u8 readBusMasterRegister(u16 offset);
    void writeBusMasterRegister(u16 offset, u8 value);
    void executeDma(Channel& ch, int channelIndex, bool writeToDevice, u64 lba, u64 sectors);

    void executeCommand(Channel& ch, int channelIndex, u8 command);
    void executePacket(Channel& ch, int channelIndex);
    std::array<u8, 512> buildIdentify(const Drive& drive) const;

    u64 taskLba28(const Channel& ch) const;
    u64 taskLba48(const Channel& ch) const;
    u32 taskCount28(const Channel& ch) const;
    u32 taskCount48(const Channel& ch) const;

    void updateIrqLine();

    Pic8259& pic_;
    PciIrqCallback pciIrqCallback_;
    MemoryBus& memoryBus_;
    std::array<Channel, 2> channels_{};
    u32 busMasterBase_ = kDefaultBusMasterBase;
    TaskfileAdapter taskAdapters_[2] = {TaskfileAdapter(this, 0), TaskfileAdapter(this, 1)};
    ControlAdapter controlAdapters_[2] = {ControlAdapter(this, 0), ControlAdapter(this, 1)};
    BusMasterAdapter busMasterAdapter_{this};
};

}  // namespace sampc
