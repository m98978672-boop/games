#include "sampc/devices/disk_image.hpp"

#include <algorithm>
#include <cstring>

namespace sampc {

bool DiskImage::loadFromFile(const std::string& path, Kind kind, bool writable, std::string& error) {
    std::fstream file;
    if (writable) {
        file.open(path, std::ios::in | std::ios::out | std::ios::binary);
        if (!file) {
            // Файл может быть открыт только на чтение (права) - пробуем так.
            file.clear();
            file.open(path, std::ios::in | std::ios::binary);
            if (!file) {
                error = "cannot open disk image: " + path;
                return false;
            }
            writable = false;
        }
    } else {
        file.open(path, std::ios::in | std::ios::binary);
        if (!file) {
            error = "cannot open disk image: " + path;
            return false;
        }
    }

    file.seekg(0, std::ios::end);
    const std::streampos end = file.tellg();
    if (end < 0) {
        error = "cannot size disk image: " + path;
        return false;
    }

    kind_ = kind;
    path_ = path;
    writable_ = writable;
    memory_.clear();
    file_ = std::move(file);
    totalBytes_ = static_cast<u64>(end);
    present_ = true;
    return true;
}

void DiskImage::loadFromBytes(std::vector<u8> data, Kind kind) {
    kind_ = kind;
    path_.clear();
    const std::size_t sector = sectorSize();
    const std::size_t rounded = ((data.size() + sector - 1) / sector) * sector;
    data.resize(rounded, 0);
    memory_ = std::move(data);
    file_.close();
    writable_ = true;
    totalBytes_ = memory_.size();
    present_ = true;
}

bool DiskImage::readSector(u64 lba, u8* destination) const {
    if (!present_ || destination == nullptr) {
        return false;
    }
    const u64 offset = lba * sectorSize();
    if (offset + sectorSize() > totalBytes_) {
        return false;
    }
    if (!memory_.empty()) {
        std::memcpy(destination, memory_.data() + offset, sectorSize());
        return true;
    }
    file_.clear();
    file_.seekg(static_cast<std::streamoff>(offset), std::ios::beg);
    file_.read(reinterpret_cast<char*>(destination), sectorSize());
    return file_.good();
}

bool DiskImage::writeSector(u64 lba, const u8* source) {
    if (!present_ || !writable_ || source == nullptr) {
        return false;
    }
    const u64 offset = lba * sectorSize();
    if (offset + sectorSize() > totalBytes_) {
        return false;
    }
    if (!memory_.empty()) {
        std::memcpy(memory_.data() + offset, source, sectorSize());
        return true;
    }
    file_.clear();
    file_.seekp(static_cast<std::streamoff>(offset), std::ios::beg);
    file_.write(reinterpret_cast<const char*>(source), sectorSize());
    file_.flush();
    return file_.good();
}

}  // namespace sampc
