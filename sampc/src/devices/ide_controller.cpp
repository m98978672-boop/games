#include "sampc/devices/ide_controller.hpp"

#include "sampc/devices/pic8259.hpp"
#include "sampc/engine/logger.hpp"

#include <algorithm>
#include <cstring>

namespace sampc {
namespace {

constexpr u8 kStatusDrdy = 0x40;
constexpr u8 kStatusDsc = 0x10;
constexpr u8 kStatusDrq = 0x08;
constexpr u8 kStatusErr = 0x01;
constexpr u8 kErrAbort = 0x04;
constexpr u8 kErrIdNotFound = 0x10;

bool validSlot(int channel, int drive) {
    return channel >= 0 && channel <= 1 && drive >= 0 && drive <= 1;
}

}  // namespace

// ---------------- подключение носителей ----------------

bool IdeController::attachDisk(int channel, int drive, DiskImage&& image) {
    if (!validSlot(channel, drive)) {
        return false;
    }
    channels_[static_cast<std::size_t>(channel)].drives[static_cast<std::size_t>(drive)].image =
        std::move(image);
    return true;
}

bool IdeController::attachHardDiskFile(int channel, int drive, const std::string& path, bool writable,
                                       std::string& error) {
    DiskImage image;
    if (!image.loadFromFile(path, DiskImage::Kind::HardDisk, writable, error)) {
        return false;
    }
    Logger::info("IDE primary/secondary disk attached: " + path +
                 " (" + std::to_string(image.sectorCount()) + " sectors x 512)");
    return attachDisk(channel, drive, std::move(image));
}

bool IdeController::attachCdRomFile(int channel, int drive, const std::string& path,
                                    std::string& error) {
    DiskImage image;
    if (!image.loadFromFile(path, DiskImage::Kind::CdRom, false, error)) {
        return false;
    }
    Logger::info("ATAPI CD-ROM attached: " + path +
                 " (" + std::to_string(image.sectorCount()) + " sectors x 2048)");
    return attachDisk(channel, drive, std::move(image));
}

void IdeController::attachHardDiskBytes(int channel, int drive, std::vector<u8> data) {
    DiskImage image;
    image.loadFromBytes(std::move(data), DiskImage::Kind::HardDisk);
    attachDisk(channel, drive, std::move(image));
}

void IdeController::attachCdRomBytes(int channel, int drive, std::vector<u8> data) {
    DiskImage image;
    image.loadFromBytes(std::move(data), DiskImage::Kind::CdRom);
    attachDisk(channel, drive, std::move(image));
}

const DiskImage* IdeController::diskImage(int channel, int drive) const {
    if (!validSlot(channel, drive)) {
        return nullptr;
    }
    const Drive& d = channels_[static_cast<std::size_t>(channel)].drives[static_cast<std::size_t>(drive)];
    return d.present() ? &d.image : nullptr;
}

bool IdeController::drivePresent(int channel, int drive) const {
    return diskImage(channel, drive) != nullptr;
}

void IdeController::registerPciFunction(PciBus& bus) {
    PciBus::Identity id;
    id.vendorId = 0x8086;
    id.deviceId = 0x7010;  // PIIX3 IDE
    id.revision = 0x00;
    id.progIf = 0x80;
    id.classCode = 0x01;
    id.subclass = 0x01;
    id.subsystemVendor = 0x8086;
    id.subsystemId = 0x7010;
    id.interruptLine = 11;  // BIOS программирует линию по PIRQ-маршрутизации
    id.interruptPin = 1;

    std::array<PciBus::BarSpec, 6> bars{};
    bars[0] = {0x000001F1, 0};          // legacy primary taskfile (compat)
    bars[1] = {0x000003F5, 0};          // legacy primary control
    bars[2] = {0x00000171, 0};          // legacy secondary taskfile
    bars[3] = {0x00000375, 0};          // legacy secondary control
    bars[4] = {kDefaultBusMasterBase | 0x1, 0xFFFFFFFCu};  // bus-master IO, переставляемый
    bus.addFunction(1, 1, id, bars);
    bus.setBarWriteCallback(1, 1, 4, [this](u32 value) { busMasterBase_ = value & ~0xFu; });
}

// ---------------- базовые помощники ----------------

const IdeController::Drive* IdeController::selectedDrive(const Channel& ch) const {
    return &ch.drives[static_cast<std::size_t>(ch.selected)];
}

IdeController::Drive* IdeController::selectedDrive(Channel& ch) {
    return &ch.drives[static_cast<std::size_t>(ch.selected)];
}

void IdeController::resetChannel(Channel& ch) {
    ch.selected = 0;
    ch.feature = 0;
    ch.sectorCount = 0;
    ch.lbaLow = 0;
    ch.lbaMid = 0;
    ch.lbaHigh = 0;
    ch.featureHi = 0;
    ch.sectorCountHi = 0;
    ch.lbaLowHi = 0;
    ch.lbaMidHi = 0;
    ch.lbaHighHi = 0;
    for (bool& flag : ch.wroteHi) {
        flag = false;
    }
    ch.deviceHead = 0xE0;
    ch.control = 0;
    ch.errorReg = 0;
    ch.errorFlag = false;
    ch.irqPending = false;
    ch.signatureShowing = true;
    ch.transfer = Transfer{};
    ch.senseKey = 0;
    ch.senseAsc = 0;
    ch.senseAscq = 0;
    ch.bmCommand = 0;
    ch.bmError = false;
    ch.bmInterrupt = false;
    ch.bmPrdAddr = 0;
    ch.pendingDma = false;
}

void IdeController::reset() {
    for (Channel& ch : channels_) {
        resetChannel(ch);
    }
    busMasterBase_ = kDefaultBusMasterBase;
}

u8 IdeController::computeStatus(const Channel& ch) const {
    const Drive* drive = selectedDrive(ch);
    if (!drive->present()) {
        return 0xFF;  // висящая шина на отсутствующем устройстве
    }
    u8 status = kStatusDrdy | kStatusDsc;
    const Transfer& t = ch.transfer;
    bool drq = false;
    if (t.kind == Transfer::Kind::DataIn) {
        drq = t.pos < t.buffered;
    } else if (t.kind == Transfer::Kind::DataOut) {
        drq = t.pos < t.chunkSize;
    } else if (t.kind == Transfer::Kind::PacketOut) {
        drq = t.pos < 12;
    }
    if (drq) {
        status |= kStatusDrq;
    }
    if (ch.errorFlag) {
        status |= kStatusErr;
    }
    return status;
}

u8 IdeController::statusRegister(int channel) const {
    return computeStatus(channels_[static_cast<std::size_t>(channel)]);
}

bool IdeController::interruptPending(int channel) const {
    return channels_[static_cast<std::size_t>(channel)].irqPending;
}

void IdeController::raiseInterruptIfEnabled(Channel& ch, int channelIndex) {
    (void)channelIndex;
    if (interruptsEnabled(ch)) {
        ch.irqPending = true;
    }
    updateIrqLine();
}

void IdeController::updateIrqLine() {
    const bool level = channels_[0].irqPending || channels_[1].irqPending;
    if (pciIrqCallback_) {
        pciIrqCallback_(level);
        return;
    }
    for (int i = 0; i < 2; ++i) {
        if (channels_[static_cast<std::size_t>(i)].irqPending) {
            pic_.raiseIrq(irqLine(i));
        } else {
            pic_.lowerIrq(irqLine(i));
        }
    }
}

void IdeController::finishOk(Channel& ch, int channelIndex) {
    ch.transfer.kind = Transfer::Kind::None;
    ch.errorFlag = false;
    ch.errorReg = 0;
    raiseInterruptIfEnabled(ch, channelIndex);
}

void IdeController::finishWithError(Channel& ch, int channelIndex, u8 errorCode) {
    ch.transfer.kind = Transfer::Kind::None;
    ch.errorFlag = true;
    ch.errorReg = errorCode;
    raiseInterruptIfEnabled(ch, channelIndex);
}

// ---------------- PIO-передача ----------------

bool IdeController::loadNextChunkIn(Channel& ch, int channelIndex) {
    Drive* drive = selectedDrive(ch);
    Transfer& t = ch.transfer;
    if (t.nextLba >= drive->image.sectorCount() ||
        !drive->image.readSector(t.nextLba, t.buffer.data())) {
        finishWithError(ch, channelIndex, kErrIdNotFound);
        return false;
    }
    ++t.nextLba;
    t.buffered = t.chunkSize;
    t.pos = 0;
    return true;
}

void IdeController::startDataInFromDisk(Channel& ch, int channelIndex, u64 firstLba, u64 sectors,
                                        u32 chunkSize) {
    Transfer& t = ch.transfer;
    t = Transfer{};
    t.kind = Transfer::Kind::DataIn;
    t.nextLba = firstLba;
    t.chunkSize = chunkSize;
    t.chunksAfterCurrent = sectors > 0 ? sectors - 1 : 0;
    if (sectors == 0) {
        finishOk(ch, channelIndex);
        return;
    }
    if (loadNextChunkIn(ch, channelIndex)) {
        raiseInterruptIfEnabled(ch, channelIndex);
    }
}

void IdeController::startDataInBuffer(Channel& ch, int channelIndex, const u8* data,
                                      std::size_t bytes) {
    Transfer& t = ch.transfer;
    t = Transfer{};
    t.kind = Transfer::Kind::DataIn;
    t.chunkSize = static_cast<u32>(bytes);
    t.buffered = bytes;
    t.pos = 0;
    t.chunksAfterCurrent = 0;
    std::memcpy(t.buffer.data(), data, std::min(bytes, t.buffer.size()));
    raiseInterruptIfEnabled(ch, channelIndex);
}

void IdeController::advanceAfterChunkIn(Channel& ch, int channelIndex) {
    Transfer& t = ch.transfer;
    if (t.chunksAfterCurrent > 0) {
        --t.chunksAfterCurrent;
        if (loadNextChunkIn(ch, channelIndex)) {
            raiseInterruptIfEnabled(ch, channelIndex);
        }
    } else {
        finishOk(ch, channelIndex);
    }
}

void IdeController::finishChunkOut(Channel& ch, int channelIndex) {
    Drive* drive = selectedDrive(ch);
    Transfer& t = ch.transfer;
    if (drive->atapi() || !drive->image.writeSector(t.nextLba, t.buffer.data())) {
        finishWithError(ch, channelIndex, kErrAbort);
        return;
    }
    ++t.nextLba;
    if (t.chunksAfterCurrent > 1) {
        --t.chunksAfterCurrent;
        t.pos = 0;
        std::fill(t.buffer.begin(), t.buffer.end(), 0);
        raiseInterruptIfEnabled(ch, channelIndex);
    } else {
        finishOk(ch, channelIndex);
    }
}

u8 IdeController::readDataByte(int channelIndex) {
    Channel& ch = channels_[static_cast<std::size_t>(channelIndex)];
    Transfer& t = ch.transfer;
    if (t.kind != Transfer::Kind::DataIn || t.pos >= t.buffered) {
        return 0;
    }
    const u8 value = t.buffer[t.pos++];
    if (t.pos >= t.buffered) {
        advanceAfterChunkIn(ch, channelIndex);
    }
    return value;
}

u16 IdeController::readDataWord(int channelIndex) {
    Channel& ch = channels_[static_cast<std::size_t>(channelIndex)];
    Transfer& t = ch.transfer;
    if (t.kind != Transfer::Kind::DataIn || t.pos >= t.buffered) {
        return 0;
    }
    u16 value = t.buffer[t.pos++];
    if (t.pos < t.buffered) {
        value |= (static_cast<u16>(t.buffer[t.pos++]) << 8);
    }
    if (t.pos >= t.buffered) {
        advanceAfterChunkIn(ch, channelIndex);
    }
    return value;
}

void IdeController::writeDataByte(int channelIndex, u8 value) {
    Channel& ch = channels_[static_cast<std::size_t>(channelIndex)];
    Transfer& t = ch.transfer;
    if (t.kind == Transfer::Kind::DataOut) {
        if (t.pos < t.chunkSize) {
            t.buffer[t.pos++] = value;
            if (t.pos >= t.chunkSize) {
                finishChunkOut(ch, channelIndex);
            }
        }
    } else if (t.kind == Transfer::Kind::PacketOut) {
        if (t.pos < 12) {
            t.buffer[t.pos++] = value;
            if (t.pos >= 12) {
                executePacket(ch, channelIndex);
            }
        }
    }
}

void IdeController::writeDataWord(int channelIndex, u16 value) {
    writeDataByte(channelIndex, static_cast<u8>(value & 0xFF));
    // После первого байта PacketOut мог уже исполниться и заменить
    // transfer; второй байт тогда пишется только если фаза та же.
    Channel& ch = channels_[static_cast<std::size_t>(channelIndex)];
    if (ch.transfer.kind == Transfer::Kind::PacketOut || ch.transfer.kind == Transfer::Kind::DataOut) {
        writeDataByte(channelIndex, static_cast<u8>(value >> 8));
    }
}

// ---------------- taskfile-регистры ----------------

u8 IdeController::readTaskRegister(int channelIndex, u16 offset) {
    Channel& ch = channels_[static_cast<std::size_t>(channelIndex)];
    if (offset == 0) {
        return readDataByte(channelIndex);
    }
    Drive* drive = selectedDrive(ch);
    if (!drive->present()) {
        return 0xFF;
    }
    switch (offset) {
        case 1:
            return ch.errorReg;
        case 2:
            if (ch.signatureShowing) {
                return drive->atapi() ? 0x14 : 0x01;
            }
            if (drive->atapi() && ch.transfer.kind == Transfer::Kind::PacketOut) {
                return 0x01;  // COD, нет IO
            }
            if (drive->atapi() && ch.transfer.kind == Transfer::Kind::DataIn) {
                return 0x03;  // COD + IO
            }
            return ch.sectorCount;
        case 3:
            return ch.signatureShowing ? (drive->atapi() ? 0xEB : 0x00) : ch.lbaLow;
        case 4:
            return ch.signatureShowing ? (drive->atapi() ? 0x14 : 0x00) : ch.lbaMid;
        case 5:
            return ch.signatureShowing ? (drive->atapi() ? 0xEB : 0x00) : ch.lbaHigh;
        case 6:
            return ch.deviceHead;
        case 7: {
            const u8 status = computeStatus(ch);
            ch.irqPending = false;  // чтение status гасит ожидание прерывания
            updateIrqLine();
            return status;
        }
        default:
            return 0xFF;
    }
}

void IdeController::writeTaskRegister(int channelIndex, u16 offset, u8 value) {
    Channel& ch = channels_[static_cast<std::size_t>(channelIndex)];
    if (offset == 0) {
        writeDataByte(channelIndex, value);
        return;
    }
    if (offset == 6) {
        // Выбор устройства: сброс фазы передачи, подпись снова видна.
        ch.selected = (value >> 4) & 0x1;
        ch.deviceHead = value;
        ch.signatureShowing = true;
        ch.transfer = Transfer{};
        ch.errorFlag = false;
        ch.errorReg = 0;
        ch.irqPending = false;
        ch.pendingDma = false;
        updateIrqLine();
        return;
    }
    Drive* drive = selectedDrive(ch);
    if (!drive->present()) {
        return;
    }
    if (offset == 7) {
        executeCommand(ch, channelIndex, value);
        return;
    }
    ch.signatureShowing = false;
    const auto latch = [](u8& low, u8& hi, bool& wroteHi, u8 v) {
        if (!wroteHi) {
            hi = v;
            wroteHi = true;
        }
        low = v;  // первое (28-битное) обращение сразу попадает и в low
    };
    switch (offset) {
        case 1: latch(ch.feature, ch.featureHi, ch.wroteHi[0], value); break;
        case 2: latch(ch.sectorCount, ch.sectorCountHi, ch.wroteHi[1], value); break;
        case 3: latch(ch.lbaLow, ch.lbaLowHi, ch.wroteHi[2], value); break;
        case 4: latch(ch.lbaMid, ch.lbaMidHi, ch.wroteHi[3], value); break;
        case 5: latch(ch.lbaHigh, ch.lbaHighHi, ch.wroteHi[4], value); break;
        default: break;
    }
}

u8 IdeController::readAltStatus(int channelIndex) {
    const Channel& ch = channels_[static_cast<std::size_t>(channelIndex)];
    return computeStatus(ch);  // alt-status IRQ не гасит
}

void IdeController::writeControl(int channelIndex, u8 value) {
    Channel& ch = channels_[static_cast<std::size_t>(channelIndex)];
    if (value & 0x04) {
        resetChannel(ch);  // SRST: программный сброс канала
        ch.control = value & 0x02;
        return;
    }
    ch.control = value & 0x02;
}

// ---------------- параметры из taskfile ----------------

u64 IdeController::taskLba28(const Channel& ch) const {
    if ((ch.deviceHead & 0x40) == 0) {
        // CHS: геометрия IDENTIFY (16 голов, 63 сектора).
        const u64 cylinder = (static_cast<u64>(ch.lbaMid) << 8) | ch.lbaHigh;
        const u64 head = ch.deviceHead & 0x0F;
        const u64 sector = ch.lbaLow;
        if (sector == 0) {
            return 0;
        }
        return ((cylinder * 16) + head) * 63 + (sector - 1);
    }
    return (static_cast<u64>(ch.deviceHead & 0x0F) << 24) |
           (static_cast<u64>(ch.lbaHigh) << 16) |
           (static_cast<u64>(ch.lbaMid) << 8) | ch.lbaLow;
}

u64 IdeController::taskLba48(const Channel& ch) const {
    return static_cast<u64>(ch.lbaLow) |
           (static_cast<u64>(ch.lbaMid) << 8) |
           (static_cast<u64>(ch.lbaHigh) << 16) |
           (static_cast<u64>(ch.lbaLowHi) << 24) |
           (static_cast<u64>(ch.lbaMidHi) << 32) |
           (static_cast<u64>(ch.lbaHighHi) << 40);
}

u32 IdeController::taskCount28(const Channel& ch) const {
    return ch.sectorCount == 0 ? 256u : ch.sectorCount;
}

u32 IdeController::taskCount48(const Channel& ch) const {
    const u32 count = static_cast<u32>(ch.sectorCount) | (static_cast<u32>(ch.sectorCountHi) << 8);
    return count == 0 ? 65536u : count;
}

// ---------------- DMA ----------------

u8 IdeController::busMasterStatus(int channel) const {
    const Channel& ch = channels_[static_cast<std::size_t>(channel)];
    u8 status = 0x20;  // бит5: мастер поддерживает DMA
    if (ch.pendingDma) {
        status |= 0x01;
    }
    if (ch.bmError) {
        status |= 0x02;
    }
    if (ch.bmInterrupt) {
        status |= 0x04;
    }
    return status;
}

u8 IdeController::readBusMasterRegister(u16 offset) {
    const int channel = offset >= 8 ? 1 : 0;
    const u16 reg = static_cast<u16>(offset - channel * 8);
    const Channel& ch = channels_[static_cast<std::size_t>(channel)];
    switch (reg) {
        case 0: return ch.bmCommand;
        case 2: return busMasterStatus(channel);
        case 4:
        case 5:
        case 6:
        case 7:
            return static_cast<u8>((ch.bmPrdAddr >> ((reg - 4) * 8)) & 0xFF);
        default:
            return 0;
    }
}

void IdeController::writeBusMasterRegister(u16 offset, u8 value) {
    const int channel = offset >= 8 ? 1 : 0;
    const u16 reg = static_cast<u16>(offset - channel * 8);
    Channel& ch = channels_[static_cast<std::size_t>(channel)];
    switch (reg) {
        case 0: {
            ch.bmCommand = value;
            if ((value & 0x01) != 0 && ch.pendingDma) {
                const bool write = ch.pendingDmaWrite;
                const u64 lba = ch.pendingDmaLba;
                const u64 sectors = ch.pendingDmaSectors;
                ch.pendingDma = false;
                executeDma(ch, channel, write, lba, sectors);
            }
            break;
        }
        case 2:  // RW1C: запись 1 гасит бит ошибки/прерывания
            if (value & 0x02) ch.bmError = false;
            if (value & 0x04) ch.bmInterrupt = false;
            break;
        case 4:
        case 5:
        case 6:
        case 7: {
            const int shift = (reg - 4) * 8;
            ch.bmPrdAddr = (ch.bmPrdAddr & ~(0xFFu << shift)) |
                           (static_cast<u32>(value) << shift);
            break;
        }
        default:
            break;
    }
}

void IdeController::executeDma(Channel& ch, int channelIndex, bool writeToDevice, u64 lba,
                               u64 sectors) {
    Drive* drive = selectedDrive(ch);
    ch.bmError = false;
    ch.bmInterrupt = false;
    const u64 needed = sectors * 512;

    struct Segment {
        u32 address;
        u32 length;
    };
    std::vector<Segment> segments;
    u64 total = 0;
    u32 entry = ch.bmPrdAddr;
    const bool aborted = [&]() {
        if (entry == 0 || drive->atapi()) {
            return true;
        }
        for (int i = 0; i < 1024; ++i) {
            const u32 address = memoryBus_.read32(entry);
            const u32 control = memoryBus_.read32(entry + 4);
            u32 length = control & 0xFFFF;
            if (length == 0) {
                length = 65536;
            }
            segments.push_back({address, length});
            total += length;
            if ((control & 0x80000000u) != 0 || total >= needed) {
                break;
            }
            entry += 8;
        }
        return total < needed;
    }();

    if (aborted) {
        ch.bmError = true;
        finishWithError(ch, channelIndex, kErrAbort);
        return;
    }

    std::size_t segIndex = 0;
    u32 segOffset = 0;
    const auto advanceSegment = [&]() {
        while (segOffset >= segments[segIndex].length) {
            ++segIndex;
            segOffset = 0;
        }
    };
    const auto putByte = [&](u8 byte) {
        advanceSegment();
        memoryBus_.write8(segments[segIndex].address + segOffset++, byte);
    };
    const auto getByte = [&]() -> u8 {
        advanceSegment();
        return memoryBus_.read8(segments[segIndex].address + segOffset++);
    };

    std::array<u8, 512> sector{};
    for (u64 s = 0; s < sectors; ++s) {
        if (writeToDevice) {
            for (u8& byte : sector) {
                byte = getByte();
            }
            if (!drive->image.writeSector(lba + s, sector.data())) {
                ch.bmError = true;
                finishWithError(ch, channelIndex, kErrAbort);
                return;
            }
        } else {
            if (!drive->image.readSector(lba + s, sector.data())) {
                ch.bmError = true;
                finishWithError(ch, channelIndex, kErrIdNotFound);
                return;
            }
            for (u8 byte : sector) {
                putByte(byte);
            }
        }
    }

    ch.bmInterrupt = true;
    finishOk(ch, channelIndex);
}

// ---------------- команды ATA/ATAPI ----------------

void IdeController::executeCommand(Channel& ch, int channelIndex, u8 command) {
    for (bool& flag : ch.wroteHi) {
        flag = false;
    }
    ch.signatureShowing = false;
    ch.errorFlag = false;
    ch.errorReg = 0;
    ch.transfer = Transfer{};
    ch.pendingDma = false;

    Drive* drive = selectedDrive(ch);
    if (!drive->present()) {
        ch.errorFlag = true;
        ch.errorReg = kErrAbort;
        return;
    }

    const auto startRead = [&](u64 lba, u64 sectors) {
        startDataInFromDisk(ch, channelIndex, lba, sectors, drive->image.sectorSize());
    };
    const auto startWrite = [&](u64 lba, u64 sectors) {
        Transfer& t = ch.transfer;
        t = Transfer{};
        t.kind = Transfer::Kind::DataOut;
        t.nextLba = lba;
        t.chunkSize = 512;
        t.chunksAfterCurrent = sectors;
        raiseInterruptIfEnabled(ch, channelIndex);
    };
    const auto startDma = [&](bool writeToDevice, u64 lba, u64 sectors) {
        if ((ch.bmCommand & 0x01) != 0) {
            executeDma(ch, channelIndex, writeToDevice, lba, sectors);
        } else {
            ch.pendingDma = true;
            ch.pendingDmaWrite = writeToDevice;
            ch.pendingDmaLba = lba;
            ch.pendingDmaSectors = sectors;
        }
    };
    const auto abort = [&]() { finishWithError(ch, channelIndex, kErrAbort); };

    if (drive->atapi()) {
        switch (command) {
            case 0xA0: {  // PACKET
                Transfer& t = ch.transfer;
                t = Transfer{};
                t.kind = Transfer::Kind::PacketOut;
                t.chunkSize = 12;
                t.buffered = 12;
                raiseInterruptIfEnabled(ch, channelIndex);
                return;
            }
            case 0xA1: {  // IDENTIFY PACKET DEVICE
                const auto identify = buildIdentify(*drive);
                startDataInBuffer(ch, channelIndex, identify.data(), identify.size());
                return;
            }
            case 0x00:  // NOP
            case 0xE5:  // CHECK POWER MODE
                if (command == 0xE5) {
                    ch.sectorCount = 0xFF;
                }
                finishOk(ch, channelIndex);
                return;
            case 0x90:  // DIAGNOSTIC
                ch.errorReg = 0x01;
                finishOk(ch, channelIndex);
                return;
            default:
                abort();
                return;
        }
    }

    switch (command) {
        case 0x00:  // NOP
        case 0x10:  // RECALIBRATE
        case 0x70:  // SEEK
        case 0x91:  // INITIALIZE DEVICE PARAMETERS
        case 0xE0:  // STANDBY
        case 0xE1:  // STANDBY IMMEDIATE
        case 0xE2:  // IDLE IMMEDIATE
        case 0xE3:  // IDLE
            finishOk(ch, channelIndex);
            return;
        case 0xE5:  // CHECK POWER MODE
            ch.sectorCount = 0xFF;
            finishOk(ch, channelIndex);
            return;
        case 0xE7:  // FLUSH CACHE
        case 0xEA:  // FLUSH CACHE EXT (записи уже уходят в носитель сразу)
            finishOk(ch, channelIndex);
            return;
        case 0xEC: {  // IDENTIFY DEVICE
            const auto identify = buildIdentify(*drive);
            startDataInBuffer(ch, channelIndex, identify.data(), identify.size());
            return;
        }
        case 0x20:  // READ SECTORS
        case 0x21:
        case 0xC4:  // READ MULTIPLE (тот же PIO-конвейер)
            startRead(taskLba28(ch), taskCount28(ch));
            return;
        case 0x24:  // READ SECTORS EXT
            startRead(taskLba48(ch), taskCount48(ch));
            return;
        case 0x30:  // WRITE SECTORS
        case 0x31:
        case 0xC5:  // WRITE MULTIPLE
            startWrite(taskLba28(ch), taskCount28(ch));
            return;
        case 0x34:  // WRITE SECTORS EXT
            startWrite(taskLba48(ch), taskCount48(ch));
            return;
        case 0xC8:  // READ DMA
            startDma(false, taskLba28(ch), taskCount28(ch));
            return;
        case 0xCA:  // WRITE DMA
            startDma(true, taskLba28(ch), taskCount28(ch));
            return;
        case 0x25:  // READ DMA EXT
            startDma(false, taskLba48(ch), taskCount48(ch));
            return;
        case 0x35:  // WRITE DMA EXT
            startDma(true, taskLba48(ch), taskCount48(ch));
            return;
        case 0xC6:  // SET MULTIPLE MODE: секторный граф чтения у нас готов всегда
            finishOk(ch, channelIndex);
            return;
        case 0xEF: {  // SET FEATURES
            switch (ch.feature) {
                case 0x01:  // multiple mode (sectorCount)
                case 0x02:  // enable write cache
                case 0x03:  // set transfer mode (PIO/DMA выбирает младший бит)
                case 0x05:  // enable advanced power management
                case 0x06:  // set advanced power mode
                case 0x82:  // enable automatic acoustic management
                case 0x95:  // enable read-look-ahead
                case 0xAA:  // enable readahead
                case 0xC2:  // set HDD acoustic level / enable UDMA
                    finishOk(ch, channelIndex);
                    return;
                default:
                    abort();
                    return;
            }
        }
        default:
            abort();
            return;
    }
}

void IdeController::executePacket(Channel& ch, int channelIndex) {
    Drive* drive = selectedDrive(ch);
    std::array<u8, 12> packet{};
    std::memcpy(packet.data(), ch.transfer.buffer.data(), packet.size());
    ch.transfer = Transfer{};
    ch.errorFlag = false;
    ch.errorReg = 0;

    const u8 opcode = packet[0];
    const auto senseError = [&](u8 key, u8 asc, u8 ascq) {
        ch.senseKey = key;
        ch.senseAsc = asc;
        ch.senseAscq = ascq;
        finishWithError(ch, channelIndex, kErrAbort);
    };

    switch (opcode) {
        case 0x00:  // TEST UNIT READY
        case 0x1B:  // START STOP UNIT
        case 0x1E:  // PREVENT/ALLOW MEDIUM REMOVAL
        case 0x2B:  // SEEK(10)
            finishOk(ch, channelIndex);
            return;
        case 0x03: {  // REQUEST SENSE (18 байт, fixed format)
            std::array<u8, 18> sense{};
            sense[0] = 0x70;
            sense[2] = ch.senseKey;
            sense[7] = 10;
            sense[12] = ch.senseAsc;
            sense[13] = ch.senseAscq;
            const u8 key = ch.senseKey;
            (void)key;
            ch.senseKey = 0;
            ch.senseAsc = 0;
            ch.senseAscq = 0;
            startDataInBuffer(ch, channelIndex, sense.data(), sense.size());
            return;
        }
        case 0x12: {  // INQUIRY (36 байт)
            std::array<u8, 36> inquiry{};
            inquiry[0] = 0x05;   // CD-ROM
            inquiry[1] = 0x80;   // removable
            inquiry[2] = 0x00;
            inquiry[3] = 0x02;
            inquiry[4] = 31;
            const std::string vendor = "SamPC   ";
            const std::string product = "CD-ROM          ";
            const std::string revision = "1.00";
            std::memcpy(inquiry.data() + 8, vendor.data(), vendor.size());
            std::memcpy(inquiry.data() + 16, product.data(), product.size());
            std::memcpy(inquiry.data() + 32, revision.data(), revision.size());
            startDataInBuffer(ch, channelIndex, inquiry.data(), inquiry.size());
            return;
        }
        case 0x25: {  // READ CAPACITY(10)
            std::array<u8, 8> capacity{};
            const u32 lastLba = drive->image.sectorCount() > 0
                                    ? static_cast<u32>(drive->image.sectorCount() - 1)
                                    : 0;
            capacity[0] = static_cast<u8>(lastLba >> 24);
            capacity[1] = static_cast<u8>(lastLba >> 16);
            capacity[2] = static_cast<u8>(lastLba >> 8);
            capacity[3] = static_cast<u8>(lastLba);
            capacity[4] = static_cast<u8>(2048u >> 24);
            capacity[5] = static_cast<u8>(2048u >> 16);
            capacity[6] = static_cast<u8>(2048u >> 8);
            capacity[7] = static_cast<u8>(2048u);
            startDataInBuffer(ch, channelIndex, capacity.data(), capacity.size());
            return;
        }
        case 0x28:  // READ(10)
        case 0xA8: {  // READ(12)
            const u64 lba = (static_cast<u64>(packet[2]) << 24) |
                            (static_cast<u64>(packet[3]) << 16) |
                            (static_cast<u64>(packet[4]) << 8) | packet[5];
            const u64 blocks = opcode == 0x28
                                   ? ((static_cast<u64>(packet[7]) << 8) | packet[8])
                                   : ((static_cast<u64>(packet[6]) << 24) |
                                      (static_cast<u64>(packet[7]) << 16) |
                                      (static_cast<u64>(packet[8]) << 8) | packet[9]);
            if (blocks == 0) {
                finishOk(ch, channelIndex);
                return;
            }
            if (lba >= drive->image.sectorCount()) {
                senseError(0x05, 0x21, 0x00);  // LBA вне носителя
                return;
            }
            startDataInFromDisk(ch, channelIndex, lba, blocks, 2048);
            return;
        }
        default:
            senseError(0x05, 0x20, 0x00);  // ILLEGAL REQUEST / invalid opcode
            return;
    }
}

// ---------------- IDENTIFY ----------------

std::array<u8, 512> IdeController::buildIdentify(const Drive& drive) const {
    std::array<u8, 512> words{};
    const auto put16 = [&words](int wordIndex, u16 value) {
        words[static_cast<std::size_t>(wordIndex * 2)] = static_cast<u8>(value & 0xFF);
        words[static_cast<std::size_t>(wordIndex * 2 + 1)] = static_cast<u8>(value >> 8);
    };
    const auto putAscii = [&words](int byteOffset, const std::string& text, std::size_t fieldBytes) {
        std::string padded = text;
        padded.resize(fieldBytes, ' ');
        for (std::size_t i = 0; i + 1 < fieldBytes; i += 2) {
            // Слово IDENTIFY: первый символ - старший байт слова.
            words[static_cast<std::size_t>(byteOffset + i)] = static_cast<u8>(padded[i + 1]);
            words[static_cast<std::size_t>(byteOffset + i + 1)] = static_cast<u8>(padded[i]);
        }
    };

    const bool atapi = drive.atapi();
    const u64 total = drive.image.sectorCount();
    u16 heads = 16;
    u16 sectorsPerTrack = 63;
    u16 cylinders = 1;
    if (atapi) {
        heads = 1;
        sectorsPerTrack = 75;
        cylinders = static_cast<u16>(std::clamp<u64>(total / 75, 1, 16383));
    } else {
        cylinders = static_cast<u16>(std::clamp<u64>(total / (16 * 63), 1, 16383));
    }
    const u32 total28 = static_cast<u32>(std::min<u64>(total, 0x0FFFFFFFull));

    put16(0, atapi ? 0x8585 : 0x0000);  // ATAPI: пакетное, съёмное, CD (тип 5)
    put16(1, cylinders);
    put16(3, heads);
    put16(4, static_cast<u16>(sectorsPerTrack * (atapi ? 2048 : 512)));
    put16(5, static_cast<u16>(drive.image.sectorSize()));
    put16(6, sectorsPerTrack);
    putAscii(20, "SAMPC000001", 20);      // серийный номер: слова 10..19
    putAscii(40, "1.0", 6);               // прошивка: слова 20..22
    putAscii(54, atapi ? "SamPC ATAPI CD-ROM" : "SamPC IDE Hard Disk", 40);  // модель 27..46

    put16(47, 0x0110);  // RW multiple: валидно + до 16 секторов
    put16(49, 0x0E00);  // LBA + DMA + IORDY
    put16(53, 0x0007);  // слова 54..58, 64..70 валидны
    put16(59, 0x0110);  // multiple sectors включён на 16
    put16(60, static_cast<u16>(total28 & 0xFFFF));
    put16(61, static_cast<u16>(total28 >> 16));
    put16(62, 0x0007);  // multiword DMA поддерживается
    put16(63, 0x0007);  // multiword DMA: выбрана/поддерживается мода 2 (упрощённо)
    put16(64, 0x0007);  // PIO modes поддерживаются
    put16(65, 120);
    put16(66, 120);
    put16(80, 0x1F00);  // версии ATA/ATAPI (упрощённо)
    put16(82, 0x0600);  // LBA48 + FLUSH CACHE поддерживаются
    put16(83, 0x0405);  // LBA48 поддерживается(+валидность)
    put16(84, 0x4000);  // расширения 48-битного набора
    put16(88, 0x3F00);  // UDMA поддерживается
    put16(100, static_cast<u16>(total & 0xFFFF));
    put16(101, static_cast<u16>((total >> 16) & 0xFFFF));
    put16(102, static_cast<u16>((total >> 32) & 0xFFFF));
    put16(103, static_cast<u16>((total >> 48) & 0xFFFF));
    put16(106, atapi ? 0x4000 : 0x0000);  // CD: сектор >256 слов
    put16(117, atapi ? 1024 : 0);         // сектор в словах (>256 - CD)
    put16(118, 0);

    // Контрольная сумма слова 255: сумма всех байт кратна 256.
    words[510] = 0x01;
    unsigned sum = 0;
    for (std::size_t i = 0; i < 510; ++i) {
        sum += words[i];
    }
    words[511] = static_cast<u8>((256 - (sum & 0xFF)) & 0xFF);
    return words;
}

}  // namespace sampc
