#pragma once

#include "sampc/core/types.hpp"

#include <fstream>
#include <memory>
#include <string>
#include <vector>

namespace sampc {

// Образ блочного носителя: жёсткий диск (RAW, сектор 512 байт) или
// CD-ROM (ISO9660, сектор 2048 байт). Файловый образ читается потоково
// (seek/read по секторам), большой образ не держится целиком в памяти.
// Образ из памяти (loadFromBytes) нужен тестам и встроенным носителям.
class DiskImage final {
public:
    enum class Kind { HardDisk, CdRom };

    DiskImage() = default;
    DiskImage(const DiskImage&) = delete;
    DiskImage& operator=(const DiskImage&) = delete;
    DiskImage(DiskImage&&) noexcept = default;
    DiskImage& operator=(DiskImage&&) noexcept = default;

    // Открывает файл образа. writable=true - диск можно писать, записи
    // сразу уходят в файл. При ошибке возвращает false и пишет error.
    bool loadFromFile(const std::string& path, Kind kind, bool writable, std::string& error);

    // Подключает образ из памяти (копия данных). Для CD размер
    // округляется вверх до сектора 2048, для HDD - до 512.
    void loadFromBytes(std::vector<u8> data, Kind kind);

    bool present() const { return present_; }
    Kind kind() const { return kind_; }
    const std::string& path() const { return path_; }
    bool writable() const { return writable_; }
    u32 sectorSize() const { return kind_ == Kind::CdRom ? 2048u : 512u; }
    u64 sectorCount() const { return present_ ? totalBytes_ / sectorSize() : 0; }
    u64 totalBytes() const { return totalBytes_; }

    // Читает/пишет ровно один сектор по LBA в единицах sectorSize().
    // Вне носителя - false, буфер не трогается.
    bool readSector(u64 lba, u8* destination) const;
    bool writeSector(u64 lba, const u8* source);

private:
    Kind kind_ = Kind::HardDisk;
    bool present_ = false;
    bool writable_ = false;
    u64 totalBytes_ = 0;
    std::string path_;
    std::vector<u8> memory_;                       // только для образов в памяти
    mutable std::fstream file_;                    // потоковый доступ к файлу
};

}  // namespace sampc
