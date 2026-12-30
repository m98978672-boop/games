#pragma once

#include "sampc/core/types.hpp"
#include "sampc/devices/rom.hpp"
#include "sampc/machine/bus.hpp"

#include <cstddef>

namespace sampc {

// EBDA живёт в последнем килобайте обычной памяти: BDA 40:13 = 640
// (размер conventional memory в КБ) задаёт её сегмент 0x9FC0 тем же
// историческим трюком, что у настоящего железа.
inline constexpr u64 kEbdaBaseAddress = 0x9FC00;

// Смещение SMBIOS entry point в образе BIOS ROM (сегмент F000h).
inline constexpr std::size_t kSmbiosEntryRomOffset = 0xE000;

// Строит RSDP/RSDT/XSDT/FADT/DSDT/MADT/HPET в EBDA и ставит 640 в BDA.
void buildAcpiTables(MemoryBus& bus);

// Строит SMBIOS entry point и структуры на свободном месте ROM.
void buildSmbiosTables(RomDevice& rom, u32 ramSizeMb);

}  // namespace sampc
