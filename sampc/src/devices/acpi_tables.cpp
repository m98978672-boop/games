#include "sampc/devices/acpi_tables.hpp"

#include <cstring>
#include <string>
#include <vector>

namespace sampc {
namespace {

// ---------- маленькие помощники сборки таблиц ----------

void put8(std::vector<u8>& buf, std::size_t at, u8 value) {
    if (at >= buf.size()) {
        buf.resize(at + 1, 0);
    }
    buf[at] = value;
}

void put16(std::vector<u8>& buf, std::size_t at, u16 value) {
    put8(buf, at, static_cast<u8>(value));
    put8(buf, at + 1, static_cast<u8>(value >> 8));
}

void put32(std::vector<u8>& buf, std::size_t at, u32 value) {
    put16(buf, at, static_cast<u16>(value));
    put16(buf, at + 2, static_cast<u16>(value >> 16));
}

void put64(std::vector<u8>& buf, std::size_t at, u64 value) {
    put32(buf, at, static_cast<u32>(value));
    put32(buf, at + 4, static_cast<u32>(value >> 32));
}

void putBytes(std::vector<u8>& buf, std::size_t at, const void* data, std::size_t count) {
    const auto* bytes = static_cast<const u8*>(data);
    for (std::size_t i = 0; i < count; ++i) {
        put8(buf, at + i, bytes[i]);
    }
}

// Стандартный 36-байтный заголовок ACPI-таблицы.
void writeTableHeader(std::vector<u8>& buf, std::size_t at, const char* signature,
                      u32 length, u8 revision, const char* oemTableId) {
    putBytes(buf, at, signature, 4);
    put32(buf, at + 4, length);
    put8(buf, at + 8, revision);
    put8(buf, at + 9, 0);  // checksum - позже
    putBytes(buf, at + 10, "SAMPC\0", 6);
    char tableId[9] = {0};
    std::strncpy(tableId, oemTableId, 8);
    putBytes(buf, at + 16, tableId, 8);
    put32(buf, at + 24, 1);        // OEM revision
    putBytes(buf, at + 28, "SAMP", 4);
    put32(buf, at + 32, 1);        // creator revision
}

void fixChecksum(std::vector<u8>& buf, std::size_t at, std::size_t length) {
    unsigned sum = 0;
    for (std::size_t i = 0; i < length; ++i) {
        sum += buf[at + i];
    }
    buf[at + 9] = static_cast<u8>(buf[at + 9] - (sum & 0xFFu));
}

// Generic Address Structure (12 байт).
void writeGas(std::vector<u8>& buf, std::size_t at, u8 spaceId, u8 bitWidth,
              u8 bitOffset, u8 accessSize, u64 address) {
    put8(buf, at + 0, spaceId);
    put8(buf, at + 1, bitWidth);
    put8(buf, at + 2, bitOffset);
    put8(buf, at + 3, accessSize);
    put64(buf, at + 4, address);
}

// AML: кодирование PkgLength (число байтов, следующих за полем).
void appendPkgLength(std::vector<u8>& out, std::size_t following) {
    if (following < 64) {
        out.push_back(static_cast<u8>(following));
    } else if (following < 0x1000) {
        out.push_back(static_cast<u8>(0x40u | (following & 0xFu)));
        out.push_back(static_cast<u8>((following >> 4) & 0xFFu));
    } else {
        out.push_back(static_cast<u8>(0x50u | (following & 0xFu)));
        out.push_back(static_cast<u8>((following >> 4) & 0xFFu));
        out.push_back(static_cast<u8>((following >> 12) & 0xFFu));
    }
}

void appendNameSeg(std::vector<u8>& out, const char* seg) {
    for (int i = 0; i < 4; ++i) {
        out.push_back(static_cast<u8>(seg[i]));
    }
}

// Минимальный, но настоящий DSDT: \_SB.PCI0 с _ADR/_HID/_BBN/_PRT.
std::vector<u8> buildDsdtAml() {
    std::vector<u8> out;
    // Package одной записи _PRT: {0x00010002, 0, 0, 11} (IDE, INTA -> GSI 11)
    std::vector<u8> entryBody;
    entryBody.push_back(0x0A); entryBody.push_back(0x04);              // NumElements=4
    entryBody.push_back(0x0C);                                          // DWord
    entryBody.push_back(0x02); entryBody.push_back(0x00);
    entryBody.push_back(0x01); entryBody.push_back(0x00);              // 0x00010002
    entryBody.push_back(0x0A); entryBody.push_back(0x00);              // PIN 0 (INTA)
    entryBody.push_back(0x0A); entryBody.push_back(0x00);              // Source 0
    entryBody.push_back(0x0A); entryBody.push_back(11);                // Link GSI 11
    std::vector<u8> entry;
    entry.push_back(0x12);
    appendPkgLength(entry, entryBody.size());
    entry.insert(entry.end(), entryBody.begin(), entryBody.end());

    std::vector<u8> prtBody;
    prtBody.push_back(0x0A); prtBody.push_back(0x01);                   // 1 запись
    prtBody.insert(prtBody.end(), entry.begin(), entry.end());
    std::vector<u8> prt;
    prt.push_back(0x08);
    appendNameSeg(prt, "_PRT");
    prt.push_back(0x12);
    appendPkgLength(prt, prtBody.size());
    prt.insert(prt.end(), prtBody.begin(), prtBody.end());

    std::vector<u8> deviceBody;
    deviceBody.push_back(0x08);
    appendNameSeg(deviceBody, "_ADR");
    deviceBody.push_back(0x0C);
    for (int i = 0; i < 4; ++i) deviceBody.push_back(0);
    deviceBody.push_back(0x08);
    appendNameSeg(deviceBody, "_HID");
    deviceBody.push_back(0x0D);                                         // StringOp
    for (const char* p = "PNP0A08"; *p != '\0'; ++p) {
        deviceBody.push_back(static_cast<u8>(*p));
    }
    deviceBody.push_back(0);
    deviceBody.push_back(0x08);
    appendNameSeg(deviceBody, "_BBN");
    deviceBody.push_back(0x0A); deviceBody.push_back(0x00);
    deviceBody.insert(deviceBody.end(), prt.begin(), prt.end());

    std::vector<u8> device;
    device.push_back(0x5B); device.push_back(0x82);                     // DeviceOp
    appendPkgLength(device, deviceBody.size() + 4);
    appendNameSeg(device, "PCI0");
    device.insert(device.end(), deviceBody.begin(), deviceBody.end());

    std::vector<u8> scope;
    scope.push_back(0x10);                                              // ScopeOp
    appendPkgLength(scope, device.size() + 4);
    appendNameSeg(scope, "_SB\0");
    scope.insert(scope.end(), device.begin(), device.end());
    out = scope;
    return out;
}

}  // namespace

void buildAcpiTables(MemoryBus& bus) {
    std::vector<u8> img(1024, 0);  // весь EBDA — 1 КБ

    // --- DSDT (FADT должен на него сослаться) ---
    const std::vector<u8> aml = buildDsdtAml();
    const u32 dsdtLen = 36 + static_cast<u32>(aml.size());
    const std::size_t dsdtOff = 544;
    writeTableHeader(img, dsdtOff, "DSDT", dsdtLen, 1, "DSDT");
    putBytes(img, dsdtOff + 36, aml.data(), aml.size());
    fixChecksum(img, dsdtOff, dsdtLen);

    // --- FADT (244 байта, ревизия 2) ---
    const std::size_t fadtOff = 156;
    constexpr u32 kFadtLen = 244;
    writeTableHeader(img, fadtOff, "FADT", kFadtLen, 2, "FADT");
    put32(img, fadtOff + 36, 0);                                 // FirmwareCtrl
    put32(img, fadtOff + 40, static_cast<u32>(kEbdaBaseAddress + dsdtOff));  // DSDT
    put8(img, fadtOff + 44, 0);                                  // Reserved
    put8(img, fadtOff + 45, 1);                                  // Desktop
    put16(img, fadtOff + 46, 9);                                 // SCI_INT
    put32(img, fadtOff + 48, 0xB2);                              // SMI_CMD
    put8(img, fadtOff + 52, 0xF0);                               // ACPI_ENABLE
    put8(img, fadtOff + 53, 0xF1);                               // ACPI_DISABLE
    put8(img, fadtOff + 54, 0);                                  // S4BIOS_REQ
    put8(img, fadtOff + 55, 0);                                  // PSTATE_CNT
    put32(img, fadtOff + 56, 0x400);                             // PM1a_EVT_BLK
    put32(img, fadtOff + 60, 0);                                 // PM1b_EVT_BLK
    put32(img, fadtOff + 64, 0x404);                             // PM1a_CNT_BLK
    put32(img, fadtOff + 68, 0);                                 // PM1b_CNT_BLK
    put32(img, fadtOff + 72, 0);                                 // PM2_CNT_BLK
    put32(img, fadtOff + 76, 0x408);                             // PM_TMR_BLK
    put32(img, fadtOff + 80, 0x420);                             // GPE0_BLK
    put32(img, fadtOff + 84, 0);                                 // GPE1_BLK
    put8(img, fadtOff + 88, 0);                                  // GPE1_BASE
    put16(img, fadtOff + 89, 0);                                 // C2_LATENCY
    put16(img, fadtOff + 91, 0);                                 // C3_LATENCY
    put16(img, fadtOff + 93, 8);                                 // GPE0_BLOCK_LEN
    put16(img, fadtOff + 95, 0);                                 // GPE1_BLOCK_LEN
    // 97..111: IA_PC_BOOT_ARCH и резерв — нули.
    put32(img, fadtOff + 112, 0x430);                            // Flags: PWR/SLP buttons + RESET_REG_SUP
    writeGas(img, fadtOff + 116, 1, 8, 0, 0, 0xCF9);             // RESET_REG
    put8(img, fadtOff + 128, 2);                                 // RESET_VALUE (бит 1)
    writeGas(img, fadtOff + 132, 1, 16, 0, 2, 0x400);            // X_PM1a_EVT_BLK
    writeGas(img, fadtOff + 144, 1, 16, 0, 2, 0x404);            // X_PM1a_CNT_BLK
    writeGas(img, fadtOff + 156, 1, 32, 0, 3, 0x408);            // X_PM_TMR_BLK
    writeGas(img, fadtOff + 168, 1, 8, 0, 0, 0x420);             // X_GPE0_BLK
    fixChecksum(img, fadtOff, kFadtLen);

    // --- MADT ---
    const std::size_t madtOff = 400;
    constexpr u32 kMadtLen = 36 + 4 + 4 + 8 + 12 + 10 + 10;
    writeTableHeader(img, madtOff, "APIC", kMadtLen, 1, "MADT");
    put32(img, madtOff + 36, 0xFEE00000);                        // LocalApicAddr
    put32(img, madtOff + 40, 1);                                 // PCAT_COMPAT
    std::size_t e = madtOff + 44;
    put8(img, e + 0, 0); put8(img, e + 1, 8);                    // LAPIC
    put8(img, e + 2, 0); put8(img, e + 3, 0);
    put32(img, e + 4, 1);                                        // enabled
    e += 8;
    put8(img, e + 0, 1); put8(img, e + 1, 12);                   // IOAPIC
    put8(img, e + 2, 0); put8(img, e + 3, 0);
    put32(img, e + 4, 0xFEC00000);                               // адрес IOAPIC
    put32(img, e + 8, 0);                                        // GSI base
    e += 12;
    // ISO: источник 0 -> GSI 2, уровневый активный низкий (0x0D как у SeaBIOS/QEMU)
    put8(img, e + 0, 2); put8(img, e + 1, 10);
    put8(img, e + 2, 0); put8(img, e + 3, 0);
    put32(img, e + 4, 2);
    put16(img, e + 8, 0x000D);
    e += 10;
    put8(img, e + 0, 2); put8(img, e + 1, 10);
    put8(img, e + 2, 0); put8(img, e + 3, 9);
    put32(img, e + 4, 9);
    put16(img, e + 8, 0x000D);
    fixChecksum(img, madtOff, kMadtLen);

    // --- HPET-таблица ---
    const std::size_t hpetOff = 484;
    constexpr u32 kHpetLen = 36 + 4 + 12 + 1 + 1 + 2;
    writeTableHeader(img, hpetOff, "HPET", kHpetLen, 1, "HPET");
    put32(img, hpetOff + 36, 0x80860150);                        // vendor/rev/timers
    writeGas(img, hpetOff + 40, 0, 64, 0, 3, 0xFED00000);
    put8(img, hpetOff + 52, 0);                                  // Number (не legacy)
    put8(img, hpetOff + 53, 0);                                  // MinTick
    fixChecksum(img, hpetOff, kHpetLen);

    // --- RSDT и XSDT ---
    const u32 tblFadt = static_cast<u32>(kEbdaBaseAddress + fadtOff);
    const u32 tblMadt = static_cast<u32>(kEbdaBaseAddress + madtOff);
    const u32 tblHpet = static_cast<u32>(kEbdaBaseAddress + hpetOff);

    const std::size_t rsdtOff = 48;
    constexpr u32 kRsdtLen = 36 + 3 * 4;
    writeTableHeader(img, rsdtOff, "RSDT", kRsdtLen, 1, "RSDT");
    put32(img, rsdtOff + 36, tblFadt);
    put32(img, rsdtOff + 40, tblMadt);
    put32(img, rsdtOff + 44, tblHpet);
    fixChecksum(img, rsdtOff, kRsdtLen);

    const std::size_t xsdtOff = 96;
    constexpr u32 kXsdtLen = 36 + 3 * 8;
    writeTableHeader(img, xsdtOff, "XSDT", kXsdtLen, 1, "XSDT");
    put64(img, xsdtOff + 36, tblFadt);
    put64(img, xsdtOff + 44, tblMadt);
    put64(img, xsdtOff + 52, tblHpet);
    fixChecksum(img, xsdtOff, kXsdtLen);

    // --- RSDP (2.0) в начале EBDA ---
    putBytes(img, 0, "RSD PTR ", 8);
    putBytes(img, 10, "SAMPC\0", 6);
    put8(img, 14, 2);                                            // revision 2
    put32(img, 16, static_cast<u32>(kEbdaBaseAddress + rsdtOff));
    put32(img, 20, 36);                                          // length
    put64(img, 24, kEbdaBaseAddress + xsdtOff);
    unsigned sum20 = 0;
    for (int i = 0; i < 20; ++i) sum20 += img[static_cast<std::size_t>(i)];
    img[8] = static_cast<u8>(-static_cast<int>(sum20 & 0xFFu));
    unsigned sum36 = 0;
    for (int i = 0; i < 36; ++i) sum36 += img[static_cast<std::size_t>(i)];
    img[32] = static_cast<u8>(-static_cast<int>(sum36 & 0xFFu));

    // BDA: 40:13 = 640 КБ conventional memory (задаёт EBDA-сегмент
    // 0x9FC0 заодно). RAM в этот момент уже сброшена reset-ом машины.
    bus.write16(0x413, 640);
    for (std::size_t i = 0; i < img.size(); ++i) {
        bus.write8(kEbdaBaseAddress + i, img[i]);
    }
}

namespace {

struct SmbiosBuilder {
    std::vector<u8> table;
    u16 maxStructureSize = 0;
    u16 count = 0;

    void add(u8 type, u16 handle, const std::vector<u8>& formatted,
             const std::vector<std::string>& strings) {
        std::vector<u8> bytes;
        bytes.push_back(type);
        bytes.push_back(static_cast<u8>(4 + formatted.size()));
        bytes.push_back(static_cast<u8>(handle));
        bytes.push_back(static_cast<u8>(handle >> 8));
        bytes.insert(bytes.end(), formatted.begin(), formatted.end());
        for (const std::string& str : strings) {
            for (char ch : str) {
                bytes.push_back(static_cast<u8>(ch));
            }
            bytes.push_back(0);
        }
        bytes.push_back(0);  // конец строк/структуры
        if (bytes.size() > maxStructureSize) {
            maxStructureSize = static_cast<u16>(bytes.size());
        }
        table.insert(table.end(), bytes.begin(), bytes.end());
        ++count;
    }
};

}  // namespace

void buildSmbiosTables(RomDevice& rom, u32 ramSizeMb) {
    SmbiosBuilder b;
    const u32 ramBytes = ramSizeMb * 1024u * 1024u;

    {  // Type 0: BIOS information
        std::vector<u8> f;
        f.push_back(1);                       // vendor
        f.push_back(2);                       // version
        f.push_back(0x00); f.push_back(0xE0); // сегмент начала 0xE000
        f.push_back(3);                       // release date
        f.push_back(0);                       // ROM size 64K
        const u64 chars = (1ull << 5) | (1ull << 13) | (1ull << 16);  // PCI, BootCD, EDD
        for (int i = 0; i < 8; ++i) f.push_back(static_cast<u8>(chars >> (i * 8)));
        f.push_back(0x01);                    // ACPI supported
        f.push_back(1); f.push_back(0);       // BIOS major/minor
        f.push_back(0); f.push_back(0);       // embedded ctrl major/minor
        f.push_back(0);                       // паддинг до длины 24
        b.add(0, 0x0000, f, {"SamPC", "1.0", "12/29/2026"});
    }
    {  // Type 1: system information
        std::vector<u8> f;
        f.push_back(1); f.push_back(2); f.push_back(3); f.push_back(4);
        const u8 uuid[16] = {0x53, 0x61, 0x6D, 0x50, 0x43, 0x2D, 0x31, 0x39,
                             0x38, 0x36, 0x2D, 0x53, 0x41, 0x4D, 0x50, 0x43};
        f.insert(f.end(), uuid, uuid + 16);
        f.push_back(2);  // wake-up: кнопка питания
        f.push_back(0);  // SKU
        f.push_back(0);  // family
        b.add(1, 0x0100, f, {"SamPC", "SamPC i440FX", "1.0", "SAMPC-0001"});
    }
    {  // Type 2: baseboard
        std::vector<u8> f;
        f.push_back(1); f.push_back(2); f.push_back(3); f.push_back(4); f.push_back(0);
        f.push_back(0);                        // feature flags
        f.push_back(0);                        // location
        f.push_back(0x00); f.push_back(0x03);  // chassis handle 0x0300
        b.add(2, 0x0200, f, {"SamPC", "440FX/PIIX3", "1.0", "SB-0001"});
    }
    {  // Type 3: chassis
        std::vector<u8> f;
        f.push_back(1);                        // manufacturer
        f.push_back(3);                        // desktop
        f.push_back(2); f.push_back(3); f.push_back(0);
        f.push_back(3); f.push_back(3); f.push_back(3); f.push_back(1);
        for (int i = 0; i < 4; ++i) f.push_back(0);   // OEM
        f.push_back(0); f.push_back(0); f.push_back(0); f.push_back(0);
        b.add(3, 0x0300, f, {"SamPC", "1.0", "CH-0001"});
    }
    {  // Type 4: processor
        std::vector<u8> f;
        f.push_back(1);                        // socket
        f.push_back(3);                        // central
        f.push_back(0x1C);                     // family Pentium 4
        f.push_back(2);                        // manufacturer
        for (int i = 0; i < 8; ++i) f.push_back(0);   // processor ID
        f[4] = 0x29; f[5] = 0x0F;              // signature 0x00000F29 (младшее слово)
        f.push_back(3);                        // version
        f.push_back(0x85);                     // voltage 1.3V
        f.push_back(100); f.push_back(0);      // external clock
        f.push_back(0xB8); f.push_back(0x0B);  // max 3000
        f.push_back(0xB8); f.push_back(0x0B);  // current 3000
        f.push_back(0x41);                     // status: populated+enabled
        f.push_back(1);                        // upgrade: другой
        f.push_back(0x00); f.push_back(0x07);  // L1 handle
        f.push_back(0x01); f.push_back(0x07);  // L2 handle
        f.push_back(0xFF); f.push_back(0xFF);  // L3 нет
        f.push_back(0); f.push_back(0); f.push_back(0);   // serial/asset/part
        f.push_back(1); f.push_back(1); f.push_back(1);   // cores/enabled/threads
        while (f.size() < 38) f.push_back(0);  // длина 42 стандарта 2.4
        b.add(4, 0x0400, f, {"Socket 1", "SamPC", "SamPC x86 EMU"});
    }
    const auto cacheStruct = [&b](u16 handle, const char* name, u16 config, u16 sizeKb) {
        std::vector<u8> f;
        f.push_back(1);
        f.push_back(static_cast<u8>(config));
        f.push_back(static_cast<u8>(config >> 8));
        f.push_back(static_cast<u8>(sizeKb));
        f.push_back(static_cast<u8>(sizeKb >> 8));
        f.push_back(static_cast<u8>(sizeKb));
        f.push_back(static_cast<u8>(sizeKb >> 8));
        f.push_back(3); f.push_back(0);        // SRAM supported/current
        f.push_back(0);                        // speed (неизвестно)
        f.push_back(2);                        // error correction: none
        f.push_back(1);                        // системный кэш: internal
        f.push_back(2);                        // associativity: unknown
        b.add(7, handle, f, {name});
    };
    cacheStruct(0x0700, "L1 Cache", 0x0180, 32);
    cacheStruct(0x0701, "L2 Cache", 0x0181, 512);
    {  // Type 16: physical memory array
        std::vector<u8> f;
        f.push_back(3);                        // system board
        f.push_back(3);                        // system memory
        f.push_back(0xFE); f.push_back(0xFF);  // error info: нет
        for (int i = 0; i < 4; ++i) f.push_back(static_cast<u8>(ramBytes >> (i * 8)));
        f.push_back(0); f.push_back(0); f.push_back(0);
        b.add(16, 0x1000, f, {});
    }
    {  // Type 17: memory device
        std::vector<u8> f;
        f.push_back(0x00); f.push_back(0x10);  // array handle 0x1000
        f.push_back(0xFE); f.push_back(0xFF);  // error info
        f.push_back(64); f.push_back(0);       // width
        f.push_back(64); f.push_back(0);       // data width
        f.push_back(static_cast<u8>(ramSizeMb)); f.push_back(0);  // size, MB
        f.push_back(9);                        // form factor DIMM
        f.push_back(0);                        // device set
        f.push_back(1);                        // device locator -> "DIMM0"
        f.push_back(2);                        // bank locator -> "Bank 0"
        f.push_back(3);                        // DRAM
        f.push_back(0); f.push_back(0);        // type detail
        f.push_back(0); f.push_back(0);        // speed
        f.push_back(0); f.push_back(0); f.push_back(0); f.push_back(0);
        b.add(17, 0x1100, f, {"DIMM0", "Bank 0"});
    }
    {  // Type 19: mapped address
        std::vector<u8> f;
        const u32 last = ramBytes - 1;
        for (int i = 0; i < 4; ++i) f.push_back(0);
        for (int i = 0; i < 4; ++i) f.push_back(static_cast<u8>(last >> (i * 8)));
        f.push_back(0x00); f.push_back(0x10);  // array handle
        f.push_back(1);                        // partition width
        f.push_back(0);
        b.add(19, 0x1200, f, {});
    }
    b.add(127, 0x7F00, {}, {});  // end of table

    // Entry point по спецификации SMBIOS 2.x (31 байт): "_SM_" в начале,
    // контрольная сумма в 0x04, "_DMI_" по смещению 0x10, длина таблиц и
    // их адрес в хвосте. Загрузчики ищут именно эту сигнатуру.
    std::vector<u8> ep(0x1F, 0);
    std::memcpy(ep.data(), "_SM_", 4);
    ep[5] = 0x1F;    // длина EP
    ep[6] = 2;       // major
    ep[7] = 8;       // minor
    ep[8] = static_cast<u8>(b.maxStructureSize);
    ep[9] = static_cast<u8>(b.maxStructureSize >> 8);
    ep[10] = 0;      // entry point revision
    // 0x0B..0x0F - зарезервировано
    std::memcpy(&ep[0x10], "_DMI_", 5);
    ep[0x15] = 2;    // DMI major revision
    // 0x16 - промежуточная контрольная сумма (ниже)
    ep[0x17] = 0x28; // DMI revision BCD 2.8 (слово)
    ep[0x18] = 0;
    ep[0x19] = static_cast<u8>(b.table.size());
    ep[0x1A] = static_cast<u8>(b.table.size() >> 8);
    const u32 tableAddress =
        0xF0000u + static_cast<u32>(kSmbiosEntryRomOffset) +
        static_cast<u32>(ep.size());
    ep[0x1B] = static_cast<u8>(tableAddress);
    ep[0x1C] = static_cast<u8>(tableAddress >> 8);
    ep[0x1D] = static_cast<u8>(tableAddress >> 16);
    ep[0x1E] = static_cast<u8>(tableAddress >> 24);
    unsigned mid = 0;
    for (std::size_t i = 0x10; i < ep.size(); ++i) {
        if (i != 0x16) mid += ep[i];
    }
    ep[0x16] = static_cast<u8>(-static_cast<int>(mid & 0xFFu));
    unsigned total = 0;
    for (std::size_t i = 0; i < ep.size(); ++i) {
        if (i != 4) total += ep[i];
    }
    ep[4] = static_cast<u8>(-static_cast<int>(total & 0xFFu));

    rom.loadImage(ep.data(), ep.size(), kSmbiosEntryRomOffset);
    rom.loadImage(b.table.data(), b.table.size(), kSmbiosEntryRomOffset + ep.size());
}

}  // namespace sampc
