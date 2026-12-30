#pragma once

#include <cstdint>

namespace sampc {

using u8 = std::uint8_t;
using u16 = std::uint16_t;
using u32 = std::uint32_t;
using u64 = std::uint64_t;

// Физический адрес в адресном пространстве гостя.
// 64 бита с первого дня: машинам с RAM > 4 GB не понадобится переписывать шину.
using PhysAddr = u64;

// Значение, которое возвращает шина при чтении из незанятого адреса
// (аналог "open bus" у настоящего железа).
inline constexpr u8 kOpenBusValue = 0xFF;

}  // namespace sampc
