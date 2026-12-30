#include "sampc/cpu/cpu.hpp"

#include "sampc/engine/logger.hpp"

#include <algorithm>
#include <cstring>
#include <iomanip>
#include <sstream>
#include <string>

namespace sampc {
namespace {

// ALU-коды в порядке поля reg у групп 80/81/83 и битов 5..3 у первичных опкодов.
enum AluOp : int { ALU_ADD = 0, ALU_OR = 1, ALU_ADC = 2, ALU_SBB = 3,
                   ALU_AND = 4, ALU_SUB = 5, ALU_XOR = 6, ALU_CMP = 7 };

bool signBit(u32 value, int sizeBytes) {
    const int bit = sizeBytes * 8 - 1;
    return ((value >> bit) & 1u) != 0;
}

std::string hexU64(u64 value) {
    std::ostringstream out;
    out << "0x" << std::hex << std::uppercase << value;
    return out.str();
}

}  // namespace

void Cpu::reset() {
    regs_ = CpuRegisters{};
    regs_.segment(SegReg::CS) = 0xF000;
    regs_.rip = 0xFFF0;
    regs_.rflags = 0x0002;  // зарезервированный бит 1
    state_ = State::Running;
    instructions_ = 0;
    cycles_ = 0;
    faultOpcode_ = 0;
    faultRip_ = 0;
    lastInterrupt_ = -1;
    // Этап 5: управляющие регистры и дескрипторные таблицы сброшены,
    // кэш CS соответствует reset-вектору F000:FFF0.
    cr_[0] = cr_[1] = cr_[2] = cr_[3] = cr_[4] = 0;
    dr_.fill(0);
    gdtrBase_ = idtrBase_ = 0;
    gdtrLimit_ = idtrLimit_ = 0;
    ldtr_ = tr_ = 0;
    ldtCache_ = TableCache{};
    trCache_ = TableCache{};
    cpl_ = 0;
    pendingException_ = PendingException{};
    msrs_.clear();
    segCache_.fill(SegmentCache{});
    SegmentCache& cs = segCache_[static_cast<std::size_t>(SegReg::CS)];
    cs.base = 0xF0000;
    cs.limit = 0xFFFF;
    cs.access = 0x9B;
    cs.db = false;
    cs.valid = true;
    for (int i = 0; i < 6; ++i) {
        segCache_[static_cast<std::size_t>(i)].base =
            static_cast<u64>(regs_.seg[static_cast<std::size_t>(i)] & 0xFFFF) << 4;
    }
    cs.base = 0xF0000;
}

u64 Cpu::segmentBase(int segmentIndex) const {
    if (protectedMode()) {
        return segCache_[static_cast<std::size_t>(segmentIndex)].base;
    }
    return (regs_.seg[static_cast<std::size_t>(segmentIndex)] & 0xFFFF) << 4;
}

u64 Cpu::linearAddress(int segmentIndex, u64 offset) const {
    return segmentBase(segmentIndex) + offset;
}

u64 Cpu::maskOffset(u64 offset) const {
    return (addrSize_ == 4) ? (offset & 0xFFFFFFFFull) : (offset & 0xFFFFull);
}

u32 Cpu::maskForSize(int sizeBytes) const {
    switch (sizeBytes) {
        case 1: return 0xFFu;
        case 2: return 0xFFFFu;
        default: return 0xFFFFFFFFu;
    }
}

u8 Cpu::fetch8() {
    if (protectedMode()) {
        const SegmentCache& cs = segCache_[static_cast<std::size_t>(SegReg::CS)];
        if (!cs.valid || fetchPos_ > cs.limit) {
            setPendingException(13, selectorErrorCode(static_cast<u16>(regs_.segment(SegReg::CS)), false), true);
        }
    }
    const u64 linear = linearAddress(static_cast<int>(SegReg::CS), fetchPos_);
    u8 value = 0;
    if (pagingEnabled()) {
        const bool hadFault = pendingException_.active;
        const PhysAddr phys = translateLinear(linear, false, true);
        value = (!hadFault && pendingException_.active) ? 0 : bus_.read8(phys);
    } else {
        value = bus_.read8(linear);
    }
    ++fetchPos_;
    return value;
}

u16 Cpu::fetch16() {
    return static_cast<u16>(fetch8()) | (static_cast<u16>(fetch8()) << 8);
}

u32 Cpu::fetch32() {
    return static_cast<u32>(fetch16()) | (static_cast<u32>(fetch16()) << 16);
}

u32 Cpu::fetchImmediate(int sizeBytes) {
    switch (sizeBytes) {
        case 1: return fetch8();
        case 2: return fetch16();
        default: return fetch32();
    }
}

u8 Cpu::getReg8(int index) const {
    if (index < 4) {
        return static_cast<u8>(regs_.gp[static_cast<std::size_t>(index)] & 0xFF);
    }
    return static_cast<u8>((regs_.gp[static_cast<std::size_t>(index - 4)] >> 8) & 0xFF);
}

void Cpu::setReg8(int index, u8 value) {
    if (index < 4) {
        u64& reg = regs_.gp[static_cast<std::size_t>(index)];
        reg = (reg & ~0xFFull) | value;
    } else {
        u64& reg = regs_.gp[static_cast<std::size_t>(index - 4)];
        reg = (reg & ~0xFF00ull) | (static_cast<u64>(value) << 8);
    }
}

u32 Cpu::getReg(int index, int sizeBytes) const {
    switch (sizeBytes) {
        case 1: return getReg8(index);
        case 2: return static_cast<u32>(regs_.gp[static_cast<std::size_t>(index)] & 0xFFFF);
        default: return static_cast<u32>(regs_.gp[static_cast<std::size_t>(index)] & 0xFFFFFFFFu);
    }
}

void Cpu::setReg(int index, int sizeBytes, u32 value) {
    switch (sizeBytes) {
        case 1:
            setReg8(index, static_cast<u8>(value));
            break;
        case 2: {
            u64& reg = regs_.gp[static_cast<std::size_t>(index)];
            reg = (reg & ~0xFFFFull) | (value & 0xFFFFu);
            break;
        }
        default:
            regs_.gp[static_cast<std::size_t>(index)] = value & 0xFFFFFFFFu;
            break;
    }
}

u32 Cpu::readOperand(const Operand& operand, int sizeBytes) {
    if (operand.isRegister) {
        return getReg(operand.regIndex, sizeBytes);
    }
    switch (sizeBytes) {
        case 1: return memRead8(operand.linear);
        case 2: return memRead16(operand.linear);
        default: return memRead32(operand.linear);
    }
}

void Cpu::writeOperand(const Operand& operand, int sizeBytes, u32 value) {
    if (operand.isRegister) {
        setReg(operand.regIndex, sizeBytes, value);
        return;
    }
    switch (sizeBytes) {
        case 1: memWrite8(operand.linear, static_cast<u8>(value)); break;
        case 2: memWrite16(operand.linear, static_cast<u16>(value)); break;
        default: memWrite32(operand.linear, value); break;
    }
}

u32 Cpu::readPort(u16 port, int sizeBytes) {
    switch (sizeBytes) {
        case 1: return portBus_.read8(port);
        case 2: return portBus_.read16(port);
        default: {
            const u32 lo = portBus_.read16(port);
            const u32 hi = portBus_.read16(static_cast<u16>(port + 2));
            return lo | (hi << 16);
        }
    }
}

void Cpu::writePort(u16 port, int sizeBytes, u32 value) {
    switch (sizeBytes) {
        case 1: portBus_.write8(port, static_cast<u8>(value)); break;
        case 2: portBus_.write16(port, static_cast<u16>(value)); break;
        default:
            portBus_.write16(port, static_cast<u16>(value & 0xFFFF));
            portBus_.write16(static_cast<u16>(port + 2), static_cast<u16>(value >> 16));
            break;
    }
}

void Cpu::pushValue(u32 value, int sizeBytes) {
    u32 offset = getReg(static_cast<int>(GpReg::RSP), addrSize_);
    offset = (offset - static_cast<u32>(sizeBytes)) & static_cast<u32>(maskOffset(0xFFFFFFFFull));
    if (addrSize_ == 2) {
        offset &= 0xFFFFu;
    }
    setReg(static_cast<int>(GpReg::RSP), addrSize_, offset);
    const u64 addr = linearAddress(static_cast<int>(SegReg::SS), offset);
    switch (sizeBytes) {
        case 1: memWrite8(addr, static_cast<u8>(value)); break;
        case 2: memWrite16(addr, static_cast<u16>(value)); break;
        default: memWrite32(addr, value); break;
    }
}

u32 Cpu::popValue(int sizeBytes) {
    u32 offset = getReg(static_cast<int>(GpReg::RSP), addrSize_);
    const u64 addr = linearAddress(static_cast<int>(SegReg::SS), offset);
    u32 value = 0;
    switch (sizeBytes) {
        case 1: value = memRead8(addr); break;
        case 2: value = memRead16(addr); break;
        default: value = memRead32(addr); break;
    }
    offset = (offset + static_cast<u32>(sizeBytes)) & static_cast<u32>(maskOffset(0xFFFFFFFFull));
    if (addrSize_ == 2) {
        offset &= 0xFFFFu;
    }
    setReg(static_cast<int>(GpReg::RSP), addrSize_, offset);
    return value;
}

void Cpu::setFlag(u32 mask, bool on) {
    if (on) {
        regs_.rflags |= mask;
    } else {
        regs_.rflags &= ~mask;
    }
}

void Cpu::setSZP(u32 result, int sizeBytes) {
    const u32 masked = result & maskForSize(sizeBytes);
    setFlag(flags::ZF, masked == 0);
    setFlag(flags::SF, signBit(masked, sizeBytes));
    // PF = чётность младшего байта (установлен при чётном числе единиц).
    u32 low = masked & 0xFF;
    low ^= low >> 4;
    low ^= low >> 2;
    low ^= low >> 1;
    setFlag(flags::PF, (low & 1u) == 0);
}

u32 Cpu::alu(int operation, u32 a, u32 b, int sizeBytes) {
    const u32 mask = maskForSize(sizeBytes);
    a &= mask;
    b &= mask;
    const bool carryIn = flag(flags::CF);
    u32 result = 0;

    switch (operation) {
        case ALU_ADD:
        case ALU_ADC: {
            const bool useCarry = (operation == ALU_ADC) && carryIn;
            const u64 full = static_cast<u64>(a) + b + (useCarry ? 1 : 0);
            result = static_cast<u32>(full) & mask;
            setFlag(flags::CF, full > mask);
            setFlag(flags::OF, signBit(a, sizeBytes) == signBit(b, sizeBytes) &&
                                   signBit(result, sizeBytes) != signBit(a, sizeBytes));
            setFlag(flags::AF, ((a ^ b ^ result) & 0x10u) != 0);
            break;
        }
        case ALU_SUB:
        case ALU_SBB:
        case ALU_CMP: {
            const u32 subtrahend = b + (((operation == ALU_SBB) && carryIn) ? 1u : 0u);
            result = (a - subtrahend) & mask;
            setFlag(flags::CF, a < subtrahend);
            setFlag(flags::OF, signBit(a, sizeBytes) != signBit(b, sizeBytes) &&
                                   signBit(result, sizeBytes) != signBit(a, sizeBytes));
            setFlag(flags::AF, ((a ^ b ^ result) & 0x10u) != 0);
            break;
        }
        case ALU_AND:
            result = a & b;
            setFlag(flags::CF, false);
            setFlag(flags::OF, false);
            setFlag(flags::AF, false);
            break;
        case ALU_OR:
            result = a | b;
            setFlag(flags::CF, false);
            setFlag(flags::OF, false);
            setFlag(flags::AF, false);
            break;
        case ALU_XOR:
            result = a ^ b;
            setFlag(flags::CF, false);
            setFlag(flags::OF, false);
            setFlag(flags::AF, false);
            break;
        default:
            result = a;
            break;
    }

    setSZP(result, sizeBytes);
    return result;
}

bool Cpu::conditionMet(u8 condition) const {
    const bool cf = flag(flags::CF);
    const bool zf = flag(flags::ZF);
    const bool sf = flag(flags::SF);
    const bool of = flag(flags::OF);
    const bool pf = flag(flags::PF);
    switch (condition & 0xF) {
        case 0x0: return of;
        case 0x1: return !of;
        case 0x2: return cf;
        case 0x3: return !cf;
        case 0x4: return zf;
        case 0x5: return !zf;
        case 0x6: return cf || zf;
        case 0x7: return !cf && !zf;
        case 0x8: return sf;
        case 0x9: return !sf;
        case 0xA: return pf;
        case 0xB: return !pf;
        case 0xC: return sf != of;
        case 0xD: return sf == of;
        case 0xE: return zf || (sf != of);
        default: return !zf && (sf == of);
    }
}

Cpu::Operand Cpu::decodeModRM(int /*sizeBytes*/) {
    Operand operand;
    const u8 modrm = fetch8();
    const int mod = (modrm >> 6) & 3;
    modRmReg_ = (modrm >> 3) & 7;
    const int rm = modrm & 7;

    if (mod == 3) {
        operand.isRegister = true;
        operand.regIndex = rm;
        return operand;
    }

    int defaultSegment = static_cast<int>(SegReg::DS);
    u64 ea = 0;

    if (addrSize_ == 2) {
        // 16-битная адресация: [BX+SI][BX+DI][BP+SI][BP+DI][SI][DI][BP|disp16][BX]
        static constexpr int kBaseRegs[8][2] = {
            {3, 6}, {3, 7}, {5, 6}, {5, 7}, {6, -1}, {7, -1}, {5, -1}, {3, -1},
        };
        static constexpr bool kUsesBP[8] = {false, false, true, true, false, false, true, false};
        if (rm == 6 && mod == 0) {
            ea = fetch16();
        } else {
            ea = getReg(static_cast<int>(kBaseRegs[rm][0]), 2);
            if (kBaseRegs[rm][1] >= 0) {
                ea += getReg(kBaseRegs[rm][1], 2);
            }
            if (kUsesBP[rm]) {
                defaultSegment = static_cast<int>(SegReg::SS);
            }
            if (mod == 1) {
                ea += static_cast<std::int64_t>(static_cast<std::int8_t>(fetch8()));
            } else if (mod == 2) {
                ea += fetch16();
            }
        }
        ea &= 0xFFFFu;
    } else {
        // 32-битная адресация, включая SIB.
        if (rm == 4) {
            const u8 sib = fetch8();
            const u32 scale = 1u << ((sib >> 6) & 3);
            const int index = (sib >> 3) & 7;
            const int base = sib & 7;
            const u64 indexValue = (index == 4) ? 0 : getReg(index, 4) * scale;
            if (mod == 0 && base == 5) {
                // Нет базы: EA = index*scale + disp32.
                ea = static_cast<std::int64_t>(static_cast<std::int32_t>(fetch32())) + indexValue;
            } else {
                ea = getReg(base, 4) + indexValue;
                if (base == 4 || base == 5) {
                    defaultSegment = static_cast<int>(SegReg::SS);
                }
                if (mod == 1) {
                    ea += static_cast<std::int64_t>(static_cast<std::int8_t>(fetch8()));
                } else if (mod == 2) {
                    ea += static_cast<std::int64_t>(static_cast<std::int32_t>(fetch32()));
                }
            }
        } else if (rm == 5 && mod == 0) {
            ea = fetch32();
        } else {
            ea = getReg(rm, 4);
            if (rm == 5) {
                defaultSegment = static_cast<int>(SegReg::SS);
            }
            if (mod == 1) {
                ea += static_cast<std::int64_t>(static_cast<std::int8_t>(fetch8()));
            } else if (mod == 2) {
                ea += static_cast<std::int64_t>(static_cast<std::int32_t>(fetch32()));
            }
        }
        ea &= 0xFFFFFFFFull;
    }

    const int segment = (segOverride_ >= 0) ? segOverride_ : defaultSegment;
    operand.eaOffset = ea;
    operand.linear = linearAddress(segment, ea);
    operand.physical = operand.linear;
    if (protectedMode()) {
        const SegmentCache& cache = segCache_[static_cast<std::size_t>(segment)];
        if (!cache.valid || ea > cache.limit) {
            setPendingException(13, selectorErrorCode(static_cast<u16>(regs_.seg[static_cast<std::size_t>(segment)]), false), true);
        }
    }
    return operand;
}

void Cpu::fault(u8 opcode, u64 atRip) {
    state_ = State::Faulted;
    faultOpcode_ = opcode;
    faultRip_ = atRip;
    Logger::error("CPU fault: unimplemented opcode " + hexU64(opcode) + " at CS:IP=" + hexU64(atRip));
}


// ======================= Этап 5: пейджинг =======================

PhysAddr Cpu::translateLinear(u64 linear, bool isWrite, bool isFetch) {
    if (!pagingEnabled()) {
        return linear;
    }
    const u32 errBase = (isWrite ? 2u : 0u) | (cpl_ == 3 ? 4u : 0u) | (isFetch ? 16u : 0u);
    const auto pageFault = [&](bool present) -> PhysAddr {
        if (!pendingException_.active) {
            cr_[2] = static_cast<u32>(linear);  // CR2 = линейный адрес отказа
            setPendingException(14, errBase | (present ? 1u : 0u), true);
        }
        return 0;
    };
    const bool wp = (cr_[0] & 0x10000u) != 0;  // CR0.WP

    if (paeEnabled()) {
        // Трёхуровневый PAE: PDPT -> PD -> PT, записи 64-битные.
        const u64 pdptBase = cr_[3] & ~0x1Fu;
        const u64 pdpe = bus_.read64(pdptBase + ((linear >> 30) & 3u) * 8u);
        if ((pdpe & 1u) == 0) {
            return pageFault(false);
        }
        const u64 pdeAddr = (pdpe & 0x000FFFFFFFFFF000ull) + ((linear >> 21) & 0x1FFull) * 8ull;
        u64 pde = bus_.read64(pdeAddr);
        if ((pde & 1u) == 0) {
            return pageFault(false);
        }
        const bool us = ((pdpe & 4u) != 0) && ((pde & 4u) != 0);
        bool rw = ((pdpe & 2u) != 0) && ((pde & 2u) != 0);
        u64 physBase = 0;
        u32 pageMask = 0xFFFu;
        if ((pde & 0x80u) != 0) {  // страница 2 MiB
            physBase = pde & 0x000FFFFFE0000000ull;
            pageMask = 0x1FFFFFu;
            if ((pde & 0x20u) == 0 || (isWrite && (pde & 0x40u) == 0)) {
                pde |= 0x20u | (isWrite ? 0x40u : 0u);
                bus_.write64(pdeAddr, pde);
            }
        } else {
            const u64 pteAddr = (pde & 0x000FFFFFFFFFF000ull) + ((linear >> 12) & 0x1FFull) * 8ull;
            u64 pte = bus_.read64(pteAddr);
            if ((pte & 1u) == 0) {
                return pageFault(false);
            }
            rw = rw && ((pte & 2u) != 0);
            physBase = pte & 0x000FFFFFFFFFF000ull;
            if ((pte & 0x20u) == 0 || (isWrite && (pte & 0x40u) == 0)) {
                pte |= 0x20u | (isWrite ? 0x40u : 0u);
                bus_.write64(pteAddr, pte);
            }
        }
        if (cpl_ == 3 && !us) {
            return pageFault(true);
        }
        if (isWrite && !rw && (cpl_ == 3 || wp)) {
            return pageFault(true);
        }
        return physBase | (linear & pageMask);
    }

    // Классический 32-битный двухуровневый пейджинг.
    const u32 dirBase = cr_[3] & ~0xFFFu;
    const u32 pdeAddr = dirBase + static_cast<u32>(((linear >> 22) & 0x3FFull) * 4ull);
    const u32 pde = bus_.read32(pdeAddr);
    if ((pde & 1u) == 0) {
        return pageFault(false);
    }
    const bool large = (pde & 0x80u) != 0 && (cr_[4] & (1u << 4)) != 0;  // PSE
    u32 pte = pde;
    u64 physBase = 0;
    u32 pageMask = 0xFFFu;
    if (large) {
        physBase = pde & 0xFFC00000u;
        pageMask = 0x3FFFFFu;
        if (((pde & 0x20u) == 0 || (isWrite && (pde & 0x40u) == 0))) {
            bus_.write32(pdeAddr, pde | 0x20u | (isWrite ? 0x40u : 0u));
        }
    } else {
        const u32 pteAddr = (pde & ~0xFFFu) + static_cast<u32>(((linear >> 12) & 0x3FFull) * 4ull);
        pte = bus_.read32(pteAddr);
        if ((pte & 1u) == 0) {
            return pageFault(false);
        }
        physBase = pte & ~0xFFFu;
        if (((pte & 0x20u) == 0 || (isWrite && (pte & 0x40u) == 0))) {
            bus_.write32(pteAddr, pte | 0x20u | (isWrite ? 0x40u : 0u));
        }
    }
    const bool us = large ? ((pde & 4u) != 0) : (((pde & 4u) != 0) && ((pte & 4u) != 0));
    const bool rw = large ? ((pde & 2u) != 0) : (((pde & 2u) != 0) && ((pte & 2u) != 0));
    if (cpl_ == 3 && !us) {
        return pageFault(true);
    }
    if (isWrite && !rw && (cpl_ == 3 || wp)) {
        return pageFault(true);
    }
    return physBase | (linear & pageMask);
}

u8 Cpu::memRead8(u64 linear) {
    if (!pagingEnabled()) {
        return bus_.read8(linear);
    }
    const bool hadFault = pendingException_.active;
    const PhysAddr phys = translateLinear(linear, false, false);
    if (!hadFault && pendingException_.active) {
        return 0;
    }
    return bus_.read8(phys);
}

u16 Cpu::memRead16(u64 linear) {
    if (!pagingEnabled()) {
        return bus_.read16(linear);
    }
    if (((linear & 0xFFFu) + 2u) > 0x1000u) {  // переход страницы
        return static_cast<u16>(memRead8(linear)) |
               (static_cast<u16>(memRead8(linear + 1)) << 8);
    }
    const bool hadFault = pendingException_.active;
    const PhysAddr phys = translateLinear(linear, false, false);
    if (!hadFault && pendingException_.active) {
        return 0;
    }
    return bus_.read16(phys);
}

u32 Cpu::memRead32(u64 linear) {
    if (!pagingEnabled()) {
        return bus_.read32(linear);
    }
    if (((linear & 0xFFFu) + 4u) > 0x1000u) {
        return static_cast<u32>(memRead16(linear)) |
               (static_cast<u32>(memRead16(linear + 2)) << 16);
    }
    const bool hadFault = pendingException_.active;
    const PhysAddr phys = translateLinear(linear, false, false);
    if (!hadFault && pendingException_.active) {
        return 0;
    }
    return bus_.read32(phys);
}

void Cpu::memWrite8(u64 linear, u8 value) {
    if (!pagingEnabled()) {
        bus_.write8(linear, value);
        return;
    }
    const bool hadFault = pendingException_.active;
    const PhysAddr phys = translateLinear(linear, true, false);
    if (!hadFault && pendingException_.active) {
        return;
    }
    bus_.write8(phys, value);
}

void Cpu::memWrite16(u64 linear, u16 value) {
    if (!pagingEnabled()) {
        bus_.write16(linear, value);
        return;
    }
    if (((linear & 0xFFFu) + 2u) > 0x1000u) {
        memWrite8(linear, static_cast<u8>(value));
        memWrite8(linear + 1, static_cast<u8>(value >> 8));
        return;
    }
    const bool hadFault = pendingException_.active;
    const PhysAddr phys = translateLinear(linear, true, false);
    if (!hadFault && pendingException_.active) {
        return;
    }
    bus_.write16(phys, value);
}

void Cpu::memWrite32(u64 linear, u32 value) {
    if (!pagingEnabled()) {
        bus_.write32(linear, value);
        return;
    }
    if (((linear & 0xFFFu) + 4u) > 0x1000u) {
        memWrite16(linear, static_cast<u16>(value));
        memWrite16(linear + 2, static_cast<u16>(value >> 16));
        return;
    }
    const bool hadFault = pendingException_.active;
    const PhysAddr phys = translateLinear(linear, true, false);
    if (!hadFault && pendingException_.active) {
        return;
    }
    bus_.write32(phys, value);
}

// ================= Этап 5: дескрипторы и сегменты =================

bool Cpu::fetchDescriptor(u16 selector, Descriptor& out) {
    const bool useLdt = (selector & 4u) != 0;
    u32 tableBase = 0;
    u32 tableLimit = 0;
    if (useLdt) {
        if (!ldtCache_.valid) {
            return false;
        }
        tableBase = ldtCache_.base;
        tableLimit = ldtCache_.limit;
    } else {
        tableBase = gdtrBase_;
        tableLimit = gdtrLimit_;
    }
    const u32 offset = static_cast<u32>(selector >> 3) * 8u;
    if (offset + 7u > tableLimit) {
        return false;
    }
    const u64 raw = bus_.read64(tableBase + offset);
    out.limit = static_cast<u32>(raw & 0xFFFFu) |
                (static_cast<u32>((raw >> 48) & 0xFu) << 16);
    out.base = static_cast<u32>((raw >> 16) & 0xFFFFu) |
               (static_cast<u32>((raw >> 32) & 0xFFu) << 16) |
               (static_cast<u32>((raw >> 56) & 0xFFu) << 24);
    out.type = static_cast<u8>((raw >> 40) & 0xFu);
    out.system = ((raw >> 44) & 1u) == 0;
    out.dpl = static_cast<u8>((raw >> 45) & 3u);
    out.present = ((raw >> 47) & 1u) != 0;
    out.db = ((raw >> 54) & 1u) != 0;
    out.granularity = ((raw >> 55) & 1u) != 0;
    if (out.granularity) {
        out.limit = (out.limit << 12) | 0xFFFu;
    }
    return true;
}

u32 Cpu::selectorErrorCode(u16 selector, bool fromIdt) {
    u32 code = static_cast<u32>(selector >> 3) << 3;
    if ((selector & 4u) != 0) {
        code |= 4u;  // TI
    }
    if (fromIdt) {
        code |= 2u;
    }
    return code;
}

void Cpu::loadDataSegment(int segmentIndex, u16 selector) {
    regs_.seg[static_cast<std::size_t>(segmentIndex)] = selector;
    SegmentCache& cache = segCache_[static_cast<std::size_t>(segmentIndex)];
    if (!protectedMode()) {
        cache.base = static_cast<u64>(selector) << 4;
        cache.limit = 0xFFFF;
        cache.access = 0x93;
        cache.db = false;
        cache.valid = true;
        return;
    }
    if (segmentIndex == static_cast<int>(SegReg::CS)) {
        setPendingException(13, 0, true);
        return;
    }
    const bool nullSelector = ((selector >> 3) == 0) && ((selector & 4u) == 0);
    if (nullSelector) {
        if (segmentIndex == static_cast<int>(SegReg::SS)) {
            setPendingException(13, 0, true);
        } else {
            cache.valid = false;
            cache.base = 0;
            cache.limit = 0;
        }
        return;
    }
    Descriptor desc;
    if (!fetchDescriptor(selector, desc)) {
        setPendingException(13, selectorErrorCode(selector, false), true);
        return;
    }
    if (!desc.present) {
        setPendingException(11, selectorErrorCode(selector, false), true);
        return;
    }
    const bool isCode = !desc.system && (desc.type & 0x8u) != 0;
    if (segmentIndex == static_cast<int>(SegReg::SS)) {
        if (desc.system || isCode || (desc.type & 0x2u) == 0) {  // нужен writable data
            setPendingException(13, selectorErrorCode(selector, false), true);
            return;
        }
    } else if (isCode) {
        setPendingException(13, selectorErrorCode(selector, false), true);
        return;
    }
    cache.base = desc.base;
    cache.limit = desc.limit;
    cache.db = desc.db;
    cache.valid = true;
    cache.access = static_cast<u8>((desc.present ? 0x80u : 0u) |
                                   (static_cast<u32>(desc.dpl) << 5) |
                                   (desc.system ? 0u : 0x10u) | desc.type);
}

void Cpu::loadCodeSegment(u16 selector) {
    if (!protectedMode()) {
        regs_.segment(SegReg::CS) = selector;
        SegmentCache& cache = segCache_[static_cast<std::size_t>(SegReg::CS)];
        cache.base = static_cast<u64>(selector) << 4;
        cache.limit = 0xFFFF;
        cache.access = 0x9B;
        cache.db = false;
        cache.valid = true;
        cpl_ = selector & 3u;
        return;
    }
    if (((selector >> 3) == 0) && ((selector & 4u) == 0)) {
        setPendingException(13, 0, true);
        return;
    }
    Descriptor desc;
    if (!fetchDescriptor(selector, desc)) {
        setPendingException(13, selectorErrorCode(selector, false), true);
        return;
    }
    if (!desc.present) {
        setPendingException(11, selectorErrorCode(selector, false), true);
        return;
    }
    if (desc.system || (desc.type & 0x8u) == 0) {
        setPendingException(13, selectorErrorCode(selector, false), true);
        return;
    }
    SegmentCache& cache = segCache_[static_cast<std::size_t>(SegReg::CS)];
    cache.base = desc.base;
    cache.limit = desc.limit;
    cache.db = desc.db;
    cache.valid = true;
    cache.access = static_cast<u8>((desc.present ? 0x80u : 0u) |
                                   (static_cast<u32>(desc.dpl) << 5) |
                                   (desc.system ? 0u : 0x10u) | desc.type);
    regs_.segment(SegReg::CS) = selector;
    cpl_ = desc.dpl;
}

void Cpu::syncSegmentCachesFromSelectors() {
    for (int i = 0; i < 6; ++i) {
        SegmentCache& cache = segCache_[static_cast<std::size_t>(i)];
        cache.base = (regs_.seg[static_cast<std::size_t>(i)] & 0xFFFFu) << 4;
        cache.limit = 0xFFFF;
        cache.access = 0x93;
        cache.db = false;
        cache.valid = true;
    }
}

void Cpu::setPendingException(int vector, u32 errorCode, bool hasErrorCode) {
    if (!pendingException_.active) {
        pendingException_.active = true;
        pendingException_.vector = vector;
        pendingException_.errorCode = errorCode;
        pendingException_.hasErrorCode = hasErrorCode;
    }
}

void Cpu::illegalOpcode(u8 opcode, u64 atRip) {
    if (protectedMode()) {
        setPendingException(6, 0, false);  // #UD
    } else {
        fault(opcode, atRip);
    }
}

// ============ Этап 5: гейты прерываний, исключения, CR, MSR ============

bool Cpu::deliverThroughGate(int vector, u32 errorCode, bool hasErrorCode) {
    if (!protectedMode() || vector < 0 || vector > 255) {
        return false;
    }
    const u32 gateOffset = static_cast<u32>(vector) * 8u;
    if (gateOffset + 7u > idtrLimit_) {
        return false;
    }
    const u64 gate = bus_.read64(idtrBase_ + gateOffset);
    const u16 gateSelector = static_cast<u16>((gate >> 16) & 0xFFFFu);
    const u8 gateType = static_cast<u8>((gate >> 40) & 0xFu);
    const bool present = ((gate >> 47) & 1u) != 0;
    if (!present || (gateType != 0xEu && gateType != 0xFu)) {
        return false;  // task-гейты не поддерживаем
    }
    Descriptor target;
    if (!fetchDescriptor(gateSelector, target)) {
        return false;
    }
    if (!target.present || target.system || (target.type & 0x8u) == 0) {
        return false;
    }
    const u32 targetRip = static_cast<u32>(gate & 0xFFFFu) |
                          (static_cast<u32>((gate >> 48) & 0xFFFFu) << 16);
    const int frameSize = target.db ? 4 : 2;

    // Повышение привилегий: стек берём из TSS (ESP0/SS0).
    if (static_cast<int>(target.dpl) < static_cast<int>(cpl_)) {
        if (!trCache_.valid) {
            return false;
        }
        const u32 esp0 = bus_.read32(trCache_.base + 4u);
        const u16 ss0 = static_cast<u16>(bus_.read16(trCache_.base + 8u));
        Descriptor ssDesc;
        if (!fetchDescriptor(ss0, ssDesc) || !ssDesc.present || ssDesc.system ||
            (ssDesc.type & 0x8u) != 0) {
            return false;
        }
        SegmentCache& ssCache = segCache_[static_cast<std::size_t>(SegReg::SS)];
        ssCache.base = ssDesc.base;
        ssCache.limit = ssDesc.limit;
        ssCache.db = ssDesc.db;
        ssCache.valid = true;
        ssCache.access = static_cast<u8>((ssDesc.present ? 0x80u : 0u) |
                                         (static_cast<u32>(ssDesc.dpl) << 5) |
                                         (ssDesc.system ? 0u : 0x10u) | ssDesc.type);
        const u32 oldEsp = static_cast<u32>(regs_.reg(GpReg::RSP));
        const u16 oldSs = static_cast<u16>(regs_.segment(SegReg::SS));
        regs_.segment(SegReg::SS) = ss0;
        regs_.reg(GpReg::RSP) = esp0;
        // Как настоящее железо, кладём старые SS:ESP под кадр: IRET
        // при понижении привилегий снимет их обратно.
        pushValue(oldSs, frameSize);
        pushValue(oldEsp, frameSize);
    }

    const u32 returnRip = frameSize == 4 ? static_cast<u32>(regs_.rip & 0xFFFFFFFFull)
                                         : static_cast<u32>(regs_.rip & 0xFFFFull);
    pushValue(regs_.rflags | 0x0002u, frameSize);
    pushValue(static_cast<u32>(regs_.segment(SegReg::CS) & 0xFFFFu), 2);
    pushValue(returnRip, frameSize);
    if (hasErrorCode) {
        pushValue(errorCode, frameSize);
    }
    if (gateType == 0xEu) {  // interrupt gate гасит IF, trap — нет
        setFlag(flags::IF, false);
    }
    setFlag(flags::TF, false);

    SegmentCache& csCache = segCache_[static_cast<std::size_t>(SegReg::CS)];
    csCache.base = target.base;
    csCache.limit = target.limit;
    csCache.db = target.db;
    csCache.valid = true;
    csCache.access = static_cast<u8>((target.present ? 0x80u : 0u) |
                                     (static_cast<u32>(target.dpl) << 5) |
                                     (target.system ? 0u : 0x10u) | target.type);
    regs_.segment(SegReg::CS) = gateSelector;
    regs_.rip = frameSize == 4 ? targetRip : (targetRip & 0xFFFFu);
    cpl_ = target.dpl;
    return true;
}

bool Cpu::raiseException(int vector, u32 errorCode, bool hasErrorCode) {
    if (!protectedMode()) {
        fault(0, currentInstrRip_);
        return false;
    }
    if (deliverThroughGate(vector, errorCode, hasErrorCode)) {
        return true;
    }
    if (vector != 8 && deliverThroughGate(8, 0, true)) {  // двойное исключение
        return true;
    }
    fault(0, currentInstrRip_);
    return false;
}

void Cpu::deliverInterrupt(int vector, bool isSoftwareInt) {
    if (!protectedMode()) {
        deliverInterruptRealMode(vector);
        return;
    }
    if (isSoftwareInt) {
        // INT в PM проверяет DPL гейта; нарушение — #GP с IDT-кодом ошибки.
        const u32 gateOffset = static_cast<u32>(vector) * 8u;
        bool ok = false;
        if (gateOffset + 7u <= idtrLimit_) {
            const u64 gate = bus_.read64(idtrBase_ + gateOffset);
            const u8 gateType = static_cast<u8>((gate >> 40) & 0xFu);
            const u8 gateDpl = static_cast<u8>((gate >> 45) & 3u);
            const bool present = ((gate >> 47) & 1u) != 0;
            ok = present && (gateType == 0xEu || gateType == 0xFu) &&
                 static_cast<int>(gateDpl) >= static_cast<int>(cpl_);
        }
        if (!ok) {
            raiseException(13, selectorErrorCode(static_cast<u16>(vector), true), true);
            return;
        }
    }
    if (!deliverThroughGate(vector, 0, false)) {
        fault(0, currentInstrRip_);
    }
}

void Cpu::deliverInterruptRealMode(int vector) {
    // Кадр прерывания real mode: FLAGS, CS, IP — тот же порядок, что снимет IRET.
    pushValue(regs_.rflags | 0x0002u, 2);
    pushValue(static_cast<u32>(regs_.segment(SegReg::CS) & 0xFFFF), 2);
    pushValue(static_cast<u32>(maskOffset(regs_.rip)), 2);
    setFlag(flags::IF, false);
    setFlag(flags::TF, false);
    const PhysAddr ivtEntry = static_cast<PhysAddr>(vector) * 4;
    const u16 newIp = bus_.read16(ivtEntry);
    const u16 newCs = bus_.read16(ivtEntry + 2);
    regs_.segment(SegReg::CS) = newCs;
    regs_.rip = newIp;
    cpl_ = newCs & 3u;
}

void Cpu::writeControlRegister(int index, u32 value, u64 instrRip) {
    (void)instrRip;
    if (index < 0 || index > 4 || index == 1) {
        illegalOpcode(0x22, currentInstrRip_);
        return;
    }
    if (index == 0) {
        const bool wasPe = protectedMode();
        const bool newPe = (value & 1u) != 0;
        const bool newPg = (value & 0x80000000u) != 0;
        if (newPg && !newPe) {
            setPendingException(13, 0, true);
            return;
        }
        cr_[0] = value;
        if (!wasPe && newPe) {
            // Презентые сегменты продолжают работать со старыми базами
            // (selector<<4), пока гость не перезагрузит их из GDT.
            syncSegmentCachesFromSelectors();
        }
        return;
    }
    cr_[index] = value;
}

namespace {
constexpr u32 kMsrIa32Tsc = 0x10;
constexpr u32 kMsrApicBase = 0x1B0;
constexpr u32 kMsrSysenterCs = 0x174;
constexpr u32 kMsrSysenterEsp = 0x175;
constexpr u32 kMsrSysenterEip = 0x176;
constexpr u32 kMsrEfer = 0xC0000080;
}  // namespace

u64 Cpu::readMsr(u32 index) {
    if (index == kMsrIa32Tsc) {
        u64 extra = 0;
        const auto it = msrs_.find(index);
        if (it != msrs_.end()) {
            extra = it->second;
        }
        return cycles_ + extra;
    }
    if (index == kMsrApicBase) {
        return 0xFEE00800ull;  // база LAPIC включена, CPU — BSP
    }
    const auto it = msrs_.find(index);
    if (it != msrs_.end()) {
        return it->second;
    }
    if (index == kMsrSysenterCs || index == kMsrSysenterEsp || index == kMsrSysenterEip ||
        index == kMsrEfer || index == 0x1D9) {
        return 0;
    }
    setPendingException(13, 0, true);  // #GP на неизвестном MSR
    return 0;
}

void Cpu::writeMsr(u32 index, u64 value) {
    if (index == kMsrIa32Tsc) {
        msrs_[index] = value - cycles_;
        return;
    }
    if (index == kMsrApicBase) {
        return;  // база LAPIC фиксирована
    }
    msrs_[index] = value;
}

void Cpu::doSysenter(u64 instrRip) {
    (void)instrRip;
    if (cpl_ != 0) {
        setPendingException(13, 0, true);
        return;
    }
    const auto csIt = msrs_.find(kMsrSysenterCs);
    if (csIt == msrs_.end() || csIt->second == 0) {
        setPendingException(13, 0, true);
        return;
    }
    const u16 sysenterCs = static_cast<u16>(csIt->second);
    Descriptor codeDesc;
    if (!fetchDescriptor(static_cast<u16>(sysenterCs & ~3u), codeDesc) || !codeDesc.present ||
        codeDesc.system || (codeDesc.type & 0x8u) == 0) {
        setPendingException(13, 0, true);
        return;
    }
    const u16 ssSelector = static_cast<u16>((sysenterCs + 8u) & ~3u);
    Descriptor ssDesc;
    if (!fetchDescriptor(ssSelector, ssDesc) || !ssDesc.present || ssDesc.system ||
        (ssDesc.type & 0x8u) != 0) {
        setPendingException(13, 0, true);
        return;
    }
    // Кадр SYSENTER на новом стеке: SS, ESP, EFLAGS (push в этом порядке).
    const u32 oldEsp = static_cast<u32>(regs_.reg(GpReg::RSP));
    const u32 oldFlags = regs_.rflags;
    const u16 oldSs = static_cast<u16>(regs_.segment(SegReg::SS));
    SegmentCache& ssCache = segCache_[static_cast<std::size_t>(SegReg::SS)];
    ssCache.base = ssDesc.base;
    ssCache.limit = ssDesc.limit;
    ssCache.db = ssDesc.db;
    ssCache.valid = true;
    ssCache.access = static_cast<u8>((ssDesc.present ? 0x80u : 0u) |
                                     (static_cast<u32>(ssDesc.dpl) << 5) | 0x10u | ssDesc.type);
    regs_.segment(SegReg::SS) = ssSelector;
    const auto espIt = msrs_.find(kMsrSysenterEsp);
    regs_.reg(GpReg::RSP) = espIt != msrs_.end() ? espIt->second : 0;
    pushValue(oldSs, 4);
    pushValue(oldEsp, 4);
    pushValue(oldFlags, 4);
    SegmentCache& csCache = segCache_[static_cast<std::size_t>(SegReg::CS)];
    csCache.base = codeDesc.base;
    csCache.limit = codeDesc.limit;
    csCache.db = codeDesc.db;
    csCache.valid = true;
    csCache.access = static_cast<u8>((codeDesc.present ? 0x80u : 0u) |
                                     (static_cast<u32>(codeDesc.dpl) << 5) | 0x10u | codeDesc.type);
    regs_.segment(SegReg::CS) = static_cast<u16>(sysenterCs & ~3u);
    cpl_ = codeDesc.dpl;
    const auto eipIt = msrs_.find(kMsrSysenterEip);
    regs_.rip = eipIt != msrs_.end() ? eipIt->second : 0;
    setFlag(flags::IF, false);
}

void Cpu::doSysexit(u64 instrRip) {
    (void)instrRip;
    if (cpl_ != 0) {
        setPendingException(13, 0, true);
        return;
    }
    u64 sysenterCsValue = 0;
    const auto csIt = msrs_.find(kMsrSysenterCs);
    if (csIt != msrs_.end()) {
        sysenterCsValue = csIt->second;
    }
    const u16 sysenterCs = static_cast<u16>(sysenterCsValue);
    const u16 csSelector = static_cast<u16>((sysenterCs + 16u) & ~3u);
    const u16 ssSelector = static_cast<u16>((sysenterCs + 24u) & ~3u);
    Descriptor codeDesc;
    if (!fetchDescriptor(csSelector, codeDesc) || !codeDesc.present || codeDesc.system ||
        (codeDesc.type & 0x8u) == 0) {
        setPendingException(13, 0, true);
        return;
    }
    Descriptor ssDesc;
    if (!fetchDescriptor(ssSelector, ssDesc) || !ssDesc.present || ssDesc.system ||
        (ssDesc.type & 0x8u) != 0) {
        setPendingException(13, 0, true);
        return;
    }
    const u32 savedFlags = memRead32(static_cast<u32>(regs_.reg(GpReg::RSP)));
    const u32 newEsp = static_cast<u32>(regs_.reg(GpReg::RDX));
    const u32 newEip = static_cast<u32>(regs_.reg(GpReg::RCX));
    SegmentCache& ssCache = segCache_[static_cast<std::size_t>(SegReg::SS)];
    ssCache.base = ssDesc.base;
    ssCache.limit = ssDesc.limit;
    ssCache.db = ssDesc.db;
    ssCache.valid = true;
    ssCache.access = static_cast<u8>((ssDesc.present ? 0x80u : 0u) |
                                     (static_cast<u32>(ssDesc.dpl) << 5) | 0x10u | ssDesc.type);
    regs_.segment(SegReg::SS) = ssSelector;
    SegmentCache& csCache = segCache_[static_cast<std::size_t>(SegReg::CS)];
    csCache.base = codeDesc.base;
    csCache.limit = codeDesc.limit;
    csCache.db = codeDesc.db;
    csCache.valid = true;
    csCache.access = static_cast<u8>((codeDesc.present ? 0x80u : 0u) |
                                     (static_cast<u32>(codeDesc.dpl) << 5) | 0x10u | codeDesc.type);
    regs_.segment(SegReg::CS) = csSelector;
    regs_.reg(GpReg::RSP) = newEsp;
    regs_.rip = newEip;
    regs_.rflags = (savedFlags & 0x0FD5u) | (savedFlags & flags::IF) | 0x0002u;
    cpl_ = ssSelector & 3u;
}




u32 Cpu::execute(u32 cycleBudget) {
    u32 spentTotal = 0;

    while (spentTotal < cycleBudget) {
        if (state_ == State::Halted) {
            const int haltVector = (interruptHook_ && flag(flags::IF)) ? interruptHook_() : -1;
            if (haltVector < 0) {
                break;
            }
            state_ = State::Running;
            deliverInterrupt(haltVector, false);
            ++instructions_;
            cycles_ += 12;
            spentTotal += 12;
            continue;
        }
        if (state_ != State::Running) {
            break;
        }
        if (interruptHook_ && flag(flags::IF)) {
            const int vector = interruptHook_();
            if (vector >= 0) {
                deliverInterrupt(vector, false);
                ++instructions_;
                cycles_ += 12;
                spentTotal += 12;
                continue;
            }
        }
        if (traceHook_) {
            traceHook_(*this);
        }

        const u64 instrRip = regs_.rip;
        fetchPos_ = instrRip;
        currentInstrRip_ = instrRip;
        pendingException_.active = false;
        const bool default32 = protectedMode() &&
                               segCache_[static_cast<std::size_t>(SegReg::CS)].db;
        opSize_ = default32 ? 4 : 2;
        addrSize_ = default32 ? 4 : 2;
        segOverride_ = -1;
        modRmReg_ = 0;
        repPrefix_ = 0;

        bool isControl = false;
        u64 controlTarget = 0;
        int controlSegment = -1;
        bool pendingInterrupt = false;
        int pendingInterruptVector = -1;

        u8 opcode = fetch8();

        // Префиксы: 66h размер операнда, 67h размер адреса, сегментные.
        while (true) {
            if (opcode == 0x66) {
                opSize_ = (opSize_ == 2) ? 4 : 2;
            } else if (opcode == 0x67) {
                addrSize_ = (addrSize_ == 2) ? 4 : 2;
            } else if (opcode == 0x26) {
                segOverride_ = static_cast<int>(SegReg::ES);
            } else if (opcode == 0x2E) {
                segOverride_ = static_cast<int>(SegReg::CS);
            } else if (opcode == 0x36) {
                segOverride_ = static_cast<int>(SegReg::SS);
            } else if (opcode == 0x3E) {
                segOverride_ = static_cast<int>(SegReg::DS);
            } else if (opcode == 0x64) {
                segOverride_ = static_cast<int>(SegReg::FS);
            } else if (opcode == 0x65) {
                segOverride_ = static_cast<int>(SegReg::GS);
            } else if (opcode == 0xF0) {
                // LOCK: машина однопроцессорная, префикс просто игнорируем
            } else if (opcode == 0xF2 || opcode == 0xF3) {
                repPrefix_ = opcode;
            } else {
                break;
            }
            opcode = fetch8();
        }

        const auto fetchRel = [&]() -> std::int64_t {
            if (opSize_ == 2) {
                return static_cast<std::int16_t>(fetch16());
            }
            return static_cast<std::int32_t>(fetch32());
        };

        if ((opcode & 0xC0) == 0 && (opcode & 0x07) < 6) {
            // ALU первичные: ADD/OR/ADC/SBB/AND/SUB/XOR/CMP, формы 0..5.
            const int operation = (opcode >> 3) & 7;
            const int form = opcode & 7;
            if (form < 4) {
                const int size = (form & 1) ? opSize_ : 1;
                const Operand operand = decodeModRM(size);
                const u32 regValue = getReg(modRmReg_, size);
                const u32 rmValue = readOperand(operand, size);
                if (form >= 2) {
                    const u32 result = alu(operation, regValue, rmValue, size);
                    if (operation != ALU_CMP) setReg(modRmReg_, size, result);
                } else {
                    const u32 result = alu(operation, rmValue, regValue, size);
                    if (operation != ALU_CMP) writeOperand(operand, size, result);
                }
            } else {
                const int size = (form == 5) ? opSize_ : 1;
                const u32 imm = fetchImmediate(size);
                const u32 acc = getReg(0, size);
                const u32 result = alu(operation, acc, imm, size);
                if (operation != ALU_CMP) setReg(0, size, result);
            }
        } else if (opcode == 0x84 || opcode == 0x85 || opcode == 0x86 || opcode == 0x87) {
            const int size = (opcode == 0x84 || opcode == 0x86) ? 1 : opSize_;
            const Operand operand = decodeModRM(size);
            const u32 regValue = getReg(modRmReg_, size);
            const u32 rmValue = readOperand(operand, size);
            if (opcode <= 0x85) {
                alu(ALU_AND, rmValue, regValue, size);  // TEST, результат не сохраняем
            } else {
                writeOperand(operand, size, regValue);
                setReg(modRmReg_, size, rmValue);
            }
        } else if (opcode == 0xA8 || opcode == 0xA9) {
            const int size = (opcode == 0xA8) ? 1 : opSize_;
            const u32 imm = fetchImmediate(size);
            alu(ALU_AND, getReg(0, size), imm, size);  // TEST аккумулятор, результат не пишем
        } else if (opcode == 0x88 || opcode == 0x89 || opcode == 0x8A || opcode == 0x8B) {
            const int size = (opcode == 0x88 || opcode == 0x8A) ? 1 : opSize_;
            const Operand operand = decodeModRM(size);
            if (opcode <= 0x89) {
                writeOperand(operand, size, getReg(modRmReg_, size));
            } else {
                setReg(modRmReg_, size, readOperand(operand, size));
            }
        } else if (opcode == 0x8C || opcode == 0x8E) {
            const Operand operand = decodeModRM(2);
            if (modRmReg_ > 5) {
                fault(opcode, instrRip);
            } else if (opcode == 0x8E) {
                if (protectedMode() && modRmReg_ == static_cast<int>(SegReg::CS)) {
                    setPendingException(13, 0, true);
                } else {
                    loadDataSegment(modRmReg_, static_cast<u16>(readOperand(operand, 2)));
                }
            } else {
                writeOperand(operand, 2, static_cast<u32>(regs_.seg[static_cast<std::size_t>(modRmReg_)]));
            }
        } else if (opcode == 0x8D) {
            const Operand operand = decodeModRM(opSize_);
            if (operand.isRegister) {
                fault(opcode, instrRip);
            } else {
                setReg(modRmReg_, opSize_, static_cast<u32>(operand.eaOffset));
            }
        } else if (opcode == 0x80 || opcode == 0x81 || opcode == 0x82 || opcode == 0x83) {
            const int size = (opcode == 0x80 || opcode == 0x82) ? 1 : opSize_;
            const Operand operand = decodeModRM(size);
            u32 imm = 0;
            if (opcode == 0x83) {
                imm = static_cast<u32>(static_cast<std::int32_t>(static_cast<std::int8_t>(fetch8())));
            } else {
                imm = fetchImmediate(size);
            }
            const u32 result = alu(modRmReg_, readOperand(operand, size), imm, size);
            if (modRmReg_ != ALU_CMP) {
                writeOperand(operand, size, result);
            }
        } else if (opcode == 0xF6 || opcode == 0xF7) {
            const int size = (opcode == 0xF6) ? 1 : opSize_;
            const Operand operand = decodeModRM(size);
            const u32 value = readOperand(operand, size);
            const u32 mask = maskForSize(size);
            switch (modRmReg_) {
                case 0: {  // TEST imm
                    const u32 imm = fetchImmediate(size);
                    alu(ALU_AND, value, imm, size);
                    break;
                }
                case 2:  // NOT
                    writeOperand(operand, size, ~value & mask);
                    break;
                case 3:  // NEG
                    writeOperand(operand, size, alu(ALU_SUB, 0, value, size));
                    break;
                case 4:  // MUL: беззнаковое умножение, старшая половина в DX (или EDX/AH)
                case 5: {  // IMUL: знаковое
                    const bool isSigned = (modRmReg_ == 5);
                    const u64 a = getReg(static_cast<int>(GpReg::RAX), size);
                    u64 result = 0;
                    if (size == 1) {
                        const auto av = static_cast<int>(isSigned ? static_cast<std::int8_t>(a)
                                                                  : static_cast<std::int8_t>(a));
                        const auto bv = static_cast<int>(isSigned ? static_cast<std::int8_t>(value)
                                                                  : static_cast<std::int8_t>(value));
                        const u16 r = isSigned ? static_cast<u16>(static_cast<std::int16_t>(av * bv))
                                               : static_cast<u16>(static_cast<u8>(a) * static_cast<u8>(value));
                        setReg(static_cast<int>(GpReg::RAX), 2, r);
                        setFlag(flags::CF, (r >> 8) != 0);
                        setFlag(flags::OF, (r >> 8) != 0);
                    } else {
                        auto mul64 = [&](u64 x, u64 y) -> unsigned __int128 {
                            return static_cast<unsigned __int128>(x) * y;
                        };
                        unsigned __int128 r = 0;
                        if (isSigned) {
                            const auto signExtend = [size](u64 v) -> __int128 {
                                if (size == 2) return static_cast<std::int16_t>(v);
                                return static_cast<std::int32_t>(v);
                            };
                            const __int128 rr = signExtend(a) * signExtend(value);
                            r = static_cast<unsigned __int128>(rr);
                        } else {
                            r = mul64(a, value);
                        }
                        const u64 lo = static_cast<u64>(r) & mask;
                        const u64 hi = static_cast<u64>(r >> (size * 8));
                        setReg(static_cast<int>(GpReg::RAX), size, static_cast<u32>(lo));
                        setReg(static_cast<int>(GpReg::RDX), size, static_cast<u32>(hi));
                        const bool overflow = isSigned ? (hi != (lo & signBit(lo, size) ? mask : 0))
                                                       : (hi != 0);
                        setFlag(flags::CF, overflow);
                        setFlag(flags::OF, overflow);
                        result = lo;
                        (void)result;
                    }
                    break;
                }
                case 6:  // DIV: беззнаковое деление
                case 7: {  // IDIV: знаковое
                    const bool isSigned = (modRmReg_ == 7);
                    bool badDivide = (value == 0);
                    if (size == 1) {
                        const u16 dividend = static_cast<u16>(getReg(static_cast<int>(GpReg::RAX), 2));
                        if (!badDivide) {
                            if (isSigned) {
                                const int divisor = static_cast<std::int8_t>(value);
                                const int numer = static_cast<std::int16_t>(dividend);
                                const int q = numer / divisor;
                                const int r = numer % divisor;
                                if (q < -128 || q > 127) badDivide = true;
                                else {
                                    setReg8(0, static_cast<u8>(q));  // AL = частное
                                    setReg8(4, static_cast<u8>(r));  // AH = остаток
                                }
                            } else {
                                const u16 q = dividend / static_cast<u8>(value);
                                if (q > 0xFF) badDivide = true;
                                else {
                                    setReg8(0, static_cast<u8>(q));
                                    setReg8(4, static_cast<u8>(dividend % static_cast<u8>(value)));
                                }
                            }
                        }
                    } else {
                        const u64 dividendLo = getReg(static_cast<int>(GpReg::RAX), size);
                        const u64 dividendHi = getReg(static_cast<int>(GpReg::RDX), size);
                        if (isSigned) {
                            const auto signExtend = [size](u64 v) -> __int128 {
                                if (size == 2) return static_cast<std::int16_t>(v);
                                return static_cast<std::int32_t>(v);
                            };
                            const __int128 divisor = signExtend(value);
                            __int128 numer = signExtend(dividendHi);
                            numer = (numer << (size * 8)) | static_cast<__int128>(dividendLo);
                            if (divisor == 0) badDivide = true;
                            else {
                                const __int128 q = numer / divisor;
                                const __int128 r = numer % divisor;
                                const __int128 lim = (__int128)1 << (size * 8 - 1);
                                if (q < -lim || q >= lim) badDivide = true;
                                else {
                                    setReg(static_cast<int>(GpReg::RAX), size, static_cast<u32>(static_cast<u64>(q)));
                                    setReg(static_cast<int>(GpReg::RDX), size, static_cast<u32>(static_cast<u64>(r)));
                                }
                            }
                        } else {
                            if (value != 0) {
                                const unsigned __int128 numer =
                                    (static_cast<unsigned __int128>(dividendHi) << (size * 8)) | dividendLo;
                                const unsigned __int128 q = numer / value;
                                const unsigned __int128 r = numer % value;
                                const u64 limit = (size == 2) ? 0xFFFFu : 0xFFFFFFFFull;
                                if (q > limit) badDivide = true;
                                else {
                                    setReg(static_cast<int>(GpReg::RAX), size, static_cast<u32>(static_cast<u64>(q)));
                                    setReg(static_cast<int>(GpReg::RDX), size, static_cast<u32>(static_cast<u64>(r)));
                                }
                            }
                        }
                    }
                    if (badDivide) {
                        if (protectedMode()) {
                            setPendingException(0, 0, false);  // #DE
                        } else {
                            fault(opcode, instrRip);
                        }
                    }
                    break;
                }
                default:
                    fault(opcode, instrRip);
                    break;
            }
        } else if (opcode == 0xFE) {
            // Группа FE: INC/DEC байтового операнда (как FF, но размер 1).
            const Operand operand = decodeModRM(1);
            const u32 value = readOperand(operand, 1);
            if (modRmReg_ == 0) {  // INC r/m8
                const bool savedCf = flag(flags::CF);
                writeOperand(operand, 1, alu(ALU_ADD, value, 1, 1));
                setFlag(flags::CF, savedCf);
            } else if (modRmReg_ == 1) {  // DEC r/m8
                const bool savedCf = flag(flags::CF);
                writeOperand(operand, 1, alu(ALU_SUB, value, 1, 1));
                setFlag(flags::CF, savedCf);
            } else {
                fault(opcode, instrRip);
            }
        } else if (opcode == 0xFF) {
            const Operand operand = decodeModRM(opSize_);
            const u32 value = readOperand(operand, opSize_);
            switch (modRmReg_) {
                case 0: {  // INC r/m
                    const bool savedCf = flag(flags::CF);
                    writeOperand(operand, opSize_, alu(ALU_ADD, value, 1, opSize_));
                    setFlag(flags::CF, savedCf);
                    break;
                }
                case 1: {  // DEC r/m
                    const bool savedCf = flag(flags::CF);
                    writeOperand(operand, opSize_, alu(ALU_SUB, value, 1, opSize_));
                    setFlag(flags::CF, savedCf);
                    break;
                }
                case 2:  // CALL r/m
                    pushValue(static_cast<u32>(maskOffset(fetchPos_)), opSize_);
                    controlTarget = value;
                    isControl = true;
                    break;
                case 4:  // JMP r/m
                    controlTarget = value;
                    isControl = true;
                    break;
                case 3:  // CALL far m16:32
                case 5: {  // JMP far m16:32
                    if (operand.isRegister) {
                        illegalOpcode(opcode, instrRip);
                        break;
                    }
                    u32 off = 0;
                    u16 sel = 0;
                    if (opSize_ == 4) {
                        off = memRead32(operand.linear);
                        sel = static_cast<u16>(memRead16(operand.linear + 4));
                    } else {
                        off = memRead16(operand.linear);
                        sel = static_cast<u16>(memRead16(operand.linear + 2));
                    }
                    if (modRmReg_ == 3) {
                        pushValue(static_cast<u32>(regs_.segment(SegReg::CS) & 0xFFFF), 2);
                        pushValue(static_cast<u32>(maskOffset(fetchPos_)), opSize_);
                    }
                    controlTarget = off;
                    controlSegment = sel;
                    isControl = true;
                    break;
                }
                case 6:  // PUSH r/m
                    pushValue(value, opSize_);
                    break;
                default:
                    fault(opcode, instrRip);
                    break;
            }
        } else if ((opcode & 0xFE) == 0xD0 || (opcode & 0xFE) == 0xD2 ||
                   (opcode & 0xFE) == 0xC0) {
            // Сдвиги: D0/D1 по 1, D2/D3 из CL, C0/C1 imm8.
            const int size = ((opcode & 0x01) == 0) ? 1 : opSize_;  // чётные — байт, нечётные — слово/32
            const Operand operand = decodeModRM(size);
            u32 count = 0;
            if ((opcode & 0xFE) == 0xD0) {
                count = 1;
            } else if ((opcode & 0xFE) == 0xD2) {
                count = getReg8(static_cast<int>(GpReg::RCX));
            } else {
                count = fetch8();
            }
            count &= (size == 4) ? 31u : 63u;
            const u32 mask = maskForSize(size);
            u32 value = readOperand(operand, size);
            const u32 original = value;
            const int bits = size * 8;
            for (u32 i = 0; i < count; ++i) {
                bool newCf = flag(flags::CF);
                switch (modRmReg_) {
                    case 0:  // ROL
                        newCf = signBit(value, size);
                        value = ((value << 1) | (newCf ? 1u : 0u)) & mask;
                        break;
                    case 1:  // ROR
                        newCf = (value & 1u) != 0;
                        value = (value >> 1) | (newCf ? (1u << (bits - 1)) : 0u);
                        break;
                    case 2:  // RCL
                        newCf = signBit(value, size);
                        value = ((value << 1) | (flag(flags::CF) ? 1u : 0u)) & mask;
                        break;
                    case 3:  // RCR
                        newCf = (value & 1u) != 0;
                        value = (value >> 1) | (flag(flags::CF) ? (1u << (bits - 1)) : 0u);
                        break;
                    case 4:  // SHL
                        newCf = signBit(value, size);
                        value = (value << 1) & mask;
                        break;
                    case 5:  // SHR
                        newCf = (value & 1u) != 0;
                        value >>= 1;
                        break;
                    case 7: {  // SAR
                        newCf = (value & 1u) != 0;
                        const bool sign = signBit(value, size);
                        value >>= 1;
                        if (sign) {
                            value |= (1u << (bits - 1));
                        }
                        break;
                    }
                    default:  // 6 = SAL как SHL
                        newCf = signBit(value, size);
                        value = (value << 1) & mask;
                        break;
                }
                setFlag(flags::CF, newCf);
            }
            if (count > 0) {
                if (modRmReg_ >= 4) {
                    setSZP(value, size);
                }
                if (count == 1) {
                    bool newOf = false;
                    if (modRmReg_ == 4 || modRmReg_ == 6) {
                        newOf = signBit(value, size) != flag(flags::CF);
                    } else if (modRmReg_ == 5) {
                        newOf = signBit(original, size);
                    }
                    setFlag(flags::OF, newOf);
                }
            }
            writeOperand(operand, size, value);
        } else if (opcode >= 0xB0 && opcode <= 0xB7) {
            setReg8(opcode - 0xB0, fetch8());
        } else if (opcode >= 0xB8 && opcode <= 0xBF) {
            const int index = opcode - 0xB8;
            setReg(index, opSize_, fetchImmediate(opSize_));
        } else if (opcode == 0xC6 || opcode == 0xC7) {
            const int size = (opcode == 0xC6) ? 1 : opSize_;
            const Operand operand = decodeModRM(size);
            if (modRmReg_ != 0) {
                fault(opcode, instrRip);
            } else {
                writeOperand(operand, size, fetchImmediate(size));
            }
        } else if (opcode == 0xA0 || opcode == 0xA1 || opcode == 0xA2 || opcode == 0xA3) {
            const u64 offset = fetchImmediate(addrSize_);
            const int segment = (segOverride_ >= 0) ? segOverride_ : static_cast<int>(SegReg::DS);
            const PhysAddr addr = linearAddress(segment, offset);
            const int size = (opcode == 0xA0 || opcode == 0xA2) ? 1 : opSize_;
            if (opcode == 0xA0 || opcode == 0xA1) {
                setReg(0, size, size == 1 ? memRead8(addr) : (size == 2 ? memRead16(addr) : memRead32(addr)));
            } else if (size == 1) {
                memWrite8(addr, static_cast<u8>(getReg(0, 1)));
            } else if (size == 2) {
                memWrite16(addr, static_cast<u16>(getReg(0, 2)));
            } else {
                memWrite32(addr, getReg(0, 4));
            }
        } else if (opcode >= 0x40 && opcode <= 0x47) {
            const bool savedCf = flag(flags::CF);
            const int index = opcode - 0x40;
            setReg(index, opSize_, alu(ALU_ADD, getReg(index, opSize_), 1, opSize_));
            setFlag(flags::CF, savedCf);
        } else if (opcode >= 0x48 && opcode <= 0x4F) {
            const bool savedCf = flag(flags::CF);
            const int index = opcode - 0x48;
            setReg(index, opSize_, alu(ALU_SUB, getReg(index, opSize_), 1, opSize_));
            setFlag(flags::CF, savedCf);
        } else if (opcode >= 0x50 && opcode <= 0x57) {
            pushValue(getReg(opcode - 0x50, opSize_), opSize_);
        } else if (opcode >= 0x58 && opcode <= 0x5F) {
            setReg(opcode - 0x58, opSize_, popValue(opSize_));
        } else if (opcode >= 0x91 && opcode <= 0x97) {
            const int index = opcode - 0x90;
            const u32 a = getReg(0, opSize_);
            const u32 b = getReg(index, opSize_);
            setReg(0, opSize_, b);
            setReg(index, opSize_, a);
        } else if (opcode == 0x68) {
            pushValue(fetchImmediate(opSize_), opSize_);
        } else if (opcode == 0x6A) {
            const u32 value = static_cast<u32>(static_cast<std::int32_t>(static_cast<std::int8_t>(fetch8())));
            pushValue(value, opSize_);
        } else if (opcode == 0x8F) {
            const Operand operand = decodeModRM(opSize_);
            if (modRmReg_ != 0) {
                fault(opcode, instrRip);
            } else {
                writeOperand(operand, opSize_, popValue(opSize_));
            }
        } else if (opcode == 0xEB) {
            const auto rel = static_cast<std::int8_t>(fetch8());
            controlTarget = static_cast<u64>(static_cast<std::int64_t>(fetchPos_) + rel);
            isControl = true;
        } else if (opcode == 0xE9) {
            const std::int64_t rel = fetchRel();
            controlTarget = static_cast<u64>(static_cast<std::int64_t>(fetchPos_) + rel);
            isControl = true;
        } else if (opcode == 0xE8) {
            const std::int64_t rel = fetchRel();
            pushValue(static_cast<u32>(maskOffset(fetchPos_)), opSize_);
            controlTarget = static_cast<u64>(static_cast<std::int64_t>(fetchPos_) + rel);
            isControl = true;
        } else if (opcode == 0xC3) {
            controlTarget = popValue(opSize_);
            isControl = true;
        } else if (opcode == 0xC2) {
            controlTarget = popValue(opSize_);
            const u32 extra = fetch16();
            const u32 sp = getReg(static_cast<int>(GpReg::RSP), addrSize_);
            setReg(static_cast<int>(GpReg::RSP), addrSize_, (sp + extra) & static_cast<u32>(maskOffset(0xFFFFFFFFull)));
            isControl = true;
        } else if (opcode >= 0x70 && opcode <= 0x7F) {
            const auto rel = static_cast<std::int8_t>(fetch8());
            if (conditionMet(static_cast<u8>(opcode & 0xF))) {
                controlTarget = static_cast<u64>(static_cast<std::int64_t>(fetchPos_) + rel);
                isControl = true;
            }
        } else if (opcode == 0x0F) {
            const u8 op2 = fetch8();
            if (op2 >= 0x80 && op2 <= 0x8F) {  // Jcc rel
                const std::int64_t rel = fetchRel();
                if (conditionMet(static_cast<u8>(op2 & 0xF))) {
                    controlTarget = static_cast<u64>(static_cast<std::int64_t>(fetchPos_) + rel);
                    isControl = true;
                }
            } else if (op2 >= 0x40 && op2 <= 0x4F) {  // CMOVcc
                const Operand operand = decodeModRM(opSize_);
                if (conditionMet(static_cast<u8>(op2 & 0xF))) {
                    setReg(modRmReg_, opSize_, readOperand(operand, opSize_));
                }
            } else if (op2 >= 0x90 && op2 <= 0x9F) {  // SETcc r/m8
                const Operand operand = decodeModRM(1);
                writeOperand(operand, 1, conditionMet(static_cast<u8>(op2 & 0xF)) ? 1 : 0);
            } else if (op2 == 0x00) {  // SLDT/STR/LLDT/LTR/VERR/VERW
                const Operand operand = decodeModRM(2);
                switch (modRmReg_) {
                    case 0:
                        writeOperand(operand, 2, ldtr_);
                        break;
                    case 1:
                        writeOperand(operand, 2, tr_);
                        break;
                    case 2: {  // LLDT
                        const u16 sel = static_cast<u16>(readOperand(operand, 2));
                        ldtr_ = sel;
                        ldtCache_.valid = false;
                        if ((sel >> 3) != 0) {
                            Descriptor d;
                            if (fetchDescriptor(static_cast<u16>(sel & ~4u), d) && d.present) {
                                ldtCache_.base = d.base;
                                ldtCache_.limit = d.limit;
                                ldtCache_.valid = true;
                            }
                        }
                        break;
                    }
                    case 3: {  // LTR
                        const u16 sel = static_cast<u16>(readOperand(operand, 2));
                        tr_ = sel;
                        trCache_.valid = false;
                        if ((sel >> 3) != 0) {
                            Descriptor d;
                            if (fetchDescriptor(static_cast<u16>(sel & ~4u), d) && d.present) {
                                trCache_.base = d.base;
                                trCache_.limit = d.limit;
                                trCache_.valid = true;
                            } else {
                                setPendingException(11, selectorErrorCode(sel, false), true);
                            }
                        }
                        break;
                    }
                    case 4:
                    case 5: {  // VERR/VERW: мягкая проверка доступности
                        const u16 sel = static_cast<u16>(readOperand(operand, 2));
                        bool ok = false;
                        Descriptor d;
                        if (fetchDescriptor(sel, d) && d.present && !d.system) {
                            const bool isCode = (d.type & 0x8u) != 0;
                            ok = (modRmReg_ == 4) ? ((d.type & 0x2u) != 0 || !isCode)
                                                   : (!isCode && (d.type & 0x2u) != 0);
                        }
                        setFlag(flags::ZF, !ok);
                        break;
                    }
                    default:
                        illegalOpcode(op2, instrRip);
                        break;
                }
            } else if (op2 == 0x01) {  // SGDT/SIDT/LGDT/LIDT/SMSW/LMSW/INVLPG
                const Operand operand = decodeModRM(2);
                switch (modRmReg_) {
                    case 0:
                    case 1: {
                        if (operand.isRegister) {
                            illegalOpcode(op2, instrRip);
                            break;
                        }
                        memWrite16(operand.linear, modRmReg_ == 0 ? gdtrLimit_ : idtrLimit_);
                        memWrite32(operand.linear + 2, modRmReg_ == 0 ? gdtrBase_ : idtrBase_);
                        break;
                    }
                    case 2:
                    case 3: {
                        if (operand.isRegister) {
                            illegalOpcode(op2, instrRip);
                            break;
                        }
                        const u16 lim = memRead16(operand.linear);
                        const u32 base = memRead32(operand.linear + 2);
                        if (modRmReg_ == 2) {
                            gdtrBase_ = base;
                            gdtrLimit_ = lim;
                        } else {
                            idtrBase_ = base;
                            idtrLimit_ = lim;
                        }
                        break;
                    }
                    case 4:  // SMSW
                        writeOperand(operand, 2, cr_[0] & 0xFFFFu);
                        break;
                    case 6: {  // LMSW
                        const u32 v = readOperand(operand, 2);
                        writeControlRegister(0, (cr_[0] & ~0x1Fu) | (v & 0x1Fu), instrRip);
                        break;
                    }
                    case 7:  // INVLPG: TLB нет — просто пропускаем
                        break;
                    default:
                        illegalOpcode(op2, instrRip);
                        break;
                }
            } else if (op2 == 0x06) {  // CLTS
                cr_[0] &= ~(1u << 4);
            } else if (op2 >= 0x18 && op2 <= 0x1F) {  // NOP Ev (hint)
                (void)decodeModRM(opSize_);
            } else if (op2 >= 0x20 && op2 <= 0x23) {  // MOV CR/DR
                const Operand operand = decodeModRM(2);
                if (!operand.isRegister) {
                    illegalOpcode(op2, instrRip);
                } else if (op2 == 0x20) {  // MOV reg, CRn
                    if (modRmReg_ > 4 || modRmReg_ == 1) {
                        illegalOpcode(op2, instrRip);
                    } else {
                        setReg(operand.regIndex, 4, cr_[modRmReg_]);
                    }
                } else if (op2 == 0x22) {  // MOV CRn, reg
                    writeControlRegister(modRmReg_, getReg(operand.regIndex, 4), instrRip);
                } else if (op2 == 0x21) {  // MOV reg, DRn
                    if (modRmReg_ < 8) {
                        setReg(operand.regIndex, 4, dr_[modRmReg_]);
                    }
                } else {  // MOV DRn, reg
                    if (modRmReg_ < 8) {
                        dr_[modRmReg_] = getReg(operand.regIndex, 4);
                    }
                }
            } else if (op2 == 0x30) {  // WRMSR
                const u32 index = static_cast<u32>(regs_.reg(GpReg::RCX));
                const u64 value = (static_cast<u64>(regs_.reg(GpReg::RDX) & 0xFFFFFFFFull) << 32) |
                                  (regs_.reg(GpReg::RAX) & 0xFFFFFFFFull);
                writeMsr(index, value);
            } else if (op2 == 0x31) {  // RDTSC
                const u64 t = readMsr(0x10);
                setReg(static_cast<int>(GpReg::RAX), 4, static_cast<u32>(t));
                setReg(static_cast<int>(GpReg::RDX), 4, static_cast<u32>(t >> 32));
            } else if (op2 == 0x32) {  // RDMSR
                const u32 index = static_cast<u32>(regs_.reg(GpReg::RCX));
                const u64 value = readMsr(index);
                setReg(static_cast<int>(GpReg::RAX), 4, static_cast<u32>(value));
                setReg(static_cast<int>(GpReg::RDX), 4, static_cast<u32>(value >> 32));
            } else if (op2 == 0x34) {  // SYSENTER
                doSysenter(instrRip);
                isControl = true;
                controlSegment = -2;  // CS:RIP уже выставлены в doSysenter
            } else if (op2 == 0x35) {  // SYSEXIT
                doSysexit(instrRip);
                isControl = true;
                controlSegment = -2;
            } else if (op2 == 0xA2) {  // CPUID
                const u32 leaf = static_cast<u32>(regs_.reg(GpReg::RAX));
                u32 eax = 0, ebx = 0, ecx = 0, edx = 0;
                if (leaf == 0) {
                    eax = 0x80000004;
                    const char vendor[] = "SamPCx86-EMU";
                    std::memcpy(&ebx, vendor, 4);
                    std::memcpy(&edx, vendor + 4, 4);
                    std::memcpy(&ecx, vendor + 8, 4);
                } else if (leaf == 1) {
                    eax = 0x00000F29;  // family 15, model 2, stepping 9
                    ebx = 8u << 8;     // CLFLUSH: строка 64 байта
                    ecx = 0;
                    // FPU|VME|DE|PSE|TSC|MSR|PAE|MCE|CX8|APIC|SEP|MTRR|PGE|
                    // MCA|CMOV|PAT|PSE-36|CLFSH|SS. SSE пока не рекламируем:
                    // SSE-инструкций ещё нет, ядро выберет честные пути.
                    edx = (1u << 0) | (1u << 1) | (1u << 2) | (1u << 3) | (1u << 4) |
                          (1u << 5) | (1u << 6) | (1u << 7) | (1u << 8) | (1u << 9) |
                          (1u << 11) | (1u << 12) | (1u << 13) | (1u << 14) | (1u << 15) |
                          (1u << 16) | (1u << 17) | (1u << 19) | (1u << 27);
                } else if (leaf == 0x80000000) {
                    eax = 0x80000004;
                } else if (leaf >= 0x80000002 && leaf <= 0x80000004) {
                    char brand[49] = "SamPC x86 EMU Processor";
                    const char* src = brand + (leaf - 0x80000002) * 16u;
                    std::memcpy(&eax, src, 4);
                    std::memcpy(&ebx, src + 4, 4);
                    std::memcpy(&ecx, src + 8, 4);
                    std::memcpy(&edx, src + 12, 4);
                } else if (leaf == 0x80000008) {
                    eax = 36;  // 36 физических адресных линий (PAE)
                } else if (leaf == 2) {
                    eax = 1;  // лист 2: одна запись, деталей кэша не выдаём
                }
                setReg(static_cast<int>(GpReg::RAX), 4, eax);
                setReg(static_cast<int>(GpReg::RBX), 4, ebx);
                setReg(static_cast<int>(GpReg::RCX), 4, ecx);
                setReg(static_cast<int>(GpReg::RDX), 4, edx);
            } else if (op2 == 0xA3 || op2 == 0xAB || op2 == 0xB3 || op2 == 0xBB) {  // BT/BTS/BTR/BTC
                const Operand operand = decodeModRM(opSize_);
                const u32 bitIndex = getReg(modRmReg_, opSize_);
                if (operand.isRegister) {
                    const u32 idx = bitIndex % static_cast<u32>(opSize_ * 8);
                    u32 value = getReg(operand.regIndex, opSize_);
                    setFlag(flags::CF, ((value >> idx) & 1u) != 0);
                    if (op2 == 0xAB) value |= (1u << idx);
                    else if (op2 == 0xB3) value &= ~(1u << idx);
                    else if (op2 == 0xBB) value ^= (1u << idx);
                    if (op2 != 0xA3) setReg(operand.regIndex, opSize_, value);
                } else {
                    const u64 addr = operand.linear + (bitIndex >> 3);
                    const u32 bit = bitIndex & 7u;
                    u8 byte = memRead8(addr);
                    setFlag(flags::CF, ((byte >> bit) & 1u) != 0);
                    if (op2 == 0xAB) byte = static_cast<u8>(byte | (1u << bit));
                    else if (op2 == 0xB3) byte = static_cast<u8>(byte & ~(1u << bit));
                    else if (op2 == 0xBB) byte = static_cast<u8>(byte ^ (1u << bit));
                    if (op2 != 0xA3) memWrite8(addr, byte);
                }
            } else if (op2 == 0xA4 || op2 == 0xA5 || op2 == 0xAC || op2 == 0xAD) {  // SHLD/SHRD
                const Operand operand = decodeModRM(opSize_);
                const bool shld = (op2 == 0xA4 || op2 == 0xA5);
                u32 count = ((op2 == 0xA4 || op2 == 0xAC)
                                 ? static_cast<u32>(getReg8(static_cast<int>(GpReg::RCX)))
                                 : static_cast<u32>(fetch8())) & 31u;
                const int bits = opSize_ * 8;
                const u32 src = getReg(modRmReg_, opSize_);
                u32 value = readOperand(operand, opSize_);
                if (count > 0) {
                    const u32 original = value;
                    for (u32 i = 0; i < count; ++i) {
                        bool newCf = flag(flags::CF);
                        if (shld) {
                            newCf = signBit(value, opSize_);
                            value = ((value << 1) |
                                     ((src >> (bits - 1 - static_cast<int>(i))) & 1u)) &
                                    maskForSize(opSize_);
                        } else {
                            newCf = (value & 1u) != 0;
                            value = (value >> 1) | (((src >> i) & 1u) << (bits - 1));
                        }
                        setFlag(flags::CF, newCf);
                    }
                    setSZP(value, opSize_);
                    if (count == 1) {
                        if (shld) {
                            setFlag(flags::OF, signBit(value, opSize_) != flag(flags::CF));
                        } else {
                            setFlag(flags::OF, signBit(value, opSize_) != signBit(original, opSize_));
                        }
                    }
                }
                writeOperand(operand, opSize_, value);
            } else if (op2 == 0xAF) {  // IMUL reg, r/m
                const Operand operand = decodeModRM(opSize_);
                const u32 src = readOperand(operand, opSize_);
                const u32 dst = getReg(modRmReg_, opSize_);
                const std::int64_t product =
                    opSize_ == 2
                        ? static_cast<std::int64_t>(static_cast<std::int16_t>(dst)) *
                              static_cast<std::int16_t>(src)
                        : static_cast<std::int64_t>(static_cast<std::int32_t>(dst)) *
                              static_cast<std::int32_t>(src);
                const u32 result = static_cast<u32>(product) & maskForSize(opSize_);
                const bool fits = opSize_ == 2
                                      ? product == static_cast<std::int16_t>(result)
                                      : product == static_cast<std::int32_t>(result);
                setFlag(flags::CF, !fits);
                setFlag(flags::OF, !fits);
                setReg(modRmReg_, opSize_, result);
            } else if (op2 == 0xB0 || op2 == 0xB1) {  // CMPXCHG
                const int size = (op2 == 0xB0) ? 1 : opSize_;
                const Operand operand = decodeModRM(size);
                const u32 src = getReg(modRmReg_, size);
                const u32 acc = getReg(0, size);
                const u32 dst = readOperand(operand, size);
                alu(ALU_SUB, acc, dst, size);  // флаги как при CMP
                if (acc == dst) {
                    writeOperand(operand, size, src);
                } else {
                    setReg(0, size, dst);
                }
            } else if (op2 == 0xB2 || op2 == 0xB4 || op2 == 0xB5) {  // LSS/LFS/LGS
                const Operand operand = decodeModRM(opSize_);
                if (operand.isRegister) {
                    illegalOpcode(op2, instrRip);
                } else {
                    u32 off = 0;
                    u16 sel = 0;
                    if (opSize_ == 4) {
                        off = memRead32(operand.linear);
                        sel = static_cast<u16>(memRead16(operand.linear + 4));
                    } else {
                        off = memRead16(operand.linear);
                        sel = static_cast<u16>(memRead16(operand.linear + 2));
                    }
                    setReg(modRmReg_, opSize_, off);
                    const int segIdx = op2 == 0xB2 ? static_cast<int>(SegReg::SS)
                                       : op2 == 0xB4 ? static_cast<int>(SegReg::FS)
                                                     : static_cast<int>(SegReg::GS);
                    loadDataSegment(segIdx, sel);
                }
            } else if (op2 == 0xB6 || op2 == 0xB7) {  // MOVZX
                const int sourceSize = (op2 == 0xB6) ? 1 : 2;
                const Operand operand = decodeModRM(sourceSize);
                setReg(modRmReg_, opSize_, readOperand(operand, sourceSize));
            } else if (op2 == 0xBE || op2 == 0xBF) {  // MOVSX
                const int sourceSize = (op2 == 0xBE) ? 1 : 2;
                const Operand operand = decodeModRM(sourceSize);
                const u32 v = readOperand(operand, sourceSize);
                const u32 ext = sourceSize == 1
                                    ? static_cast<u32>(static_cast<std::int8_t>(v))
                                    : static_cast<u32>(static_cast<std::int16_t>(v));
                setReg(modRmReg_, opSize_, ext);
            } else if (op2 == 0xC0 || op2 == 0xC1) {  // XADD
                const int size = (op2 == 0xC0) ? 1 : opSize_;
                const Operand operand = decodeModRM(size);
                const u32 src = getReg(modRmReg_, size);
                const u32 dst = readOperand(operand, size);
                const u32 sum = alu(ALU_ADD, dst, src, size);
                writeOperand(operand, size, sum);
                setReg(modRmReg_, size, dst);
            } else if (op2 >= 0xC8 && op2 <= 0xCF) {  // BSWAP
                const int idx = op2 - 0xC8;
                const u32 v = getReg(idx, opSize_);
                if (opSize_ == 4) {
                    setReg(idx, 4, ((v & 0xFFu) << 24) | ((v & 0xFF00u) << 8) |
                                       ((v >> 8) & 0xFF00u) | ((v >> 24) & 0xFFu));
                } else {
                    setReg(idx, 2, ((v & 0xFFu) << 8) | ((v >> 8) & 0xFFu));
                }
            } else {
                illegalOpcode(op2, instrRip);
            }
        } else if (opcode >= 0xE0 && opcode <= 0xE3) {
            const auto rel = static_cast<std::int8_t>(fetch8());
            bool take = false;
            if (opcode == 0xE3) {
                take = getReg(static_cast<int>(GpReg::RCX), addrSize_) == 0;
            } else {
                const u32 counter = (getReg(static_cast<int>(GpReg::RCX), addrSize_) - 1) &
                                    static_cast<u32>(maskOffset(0xFFFFFFFFull));
                setReg(static_cast<int>(GpReg::RCX), addrSize_, counter);
                if (opcode == 0xE2) {
                    take = counter != 0;
                } else if (opcode == 0xE1) {
                    take = counter != 0 && flag(flags::ZF);
                } else {
                    take = counter != 0 && !flag(flags::ZF);
                }
            }
            if (take) {
                controlTarget = static_cast<u64>(static_cast<std::int64_t>(fetchPos_) + rel);
                isControl = true;
            }
        } else if (opcode == 0xCC) {
            lastInterrupt_ = 3;
            pendingInterrupt = true;
            pendingInterruptVector = 3;
        } else if (opcode == 0xCD) {
            lastInterrupt_ = fetch8();
            pendingInterrupt = true;
            pendingInterruptVector = lastInterrupt_;
        } else if (opcode == 0xCE) {
            if (flag(flags::OF)) {
                lastInterrupt_ = 4;
                pendingInterrupt = true;
                pendingInterruptVector = 4;
            }
        } else if (opcode == 0xF4) {
            state_ = State::Halted;
        } else if (opcode == 0x90) {
            // NOP
        } else if (opcode == 0x98) {
            if (opSize_ == 2) {
                const bool sign = getReg8(0) >= 0x80;
                setReg8(4, sign ? 0xFF : 0x00);
            } else {
                const auto value = static_cast<std::int16_t>(getReg(0, 2));
                setReg(0, 4, static_cast<u32>(static_cast<std::int32_t>(value)));
            }
        } else if (opcode == 0x99) {
            if (opSize_ == 2) {
                const bool sign = signBit(getReg(0, 2), 2);
                setReg(2, 2, sign ? 0xFFFFu : 0);
            } else {
                const bool sign = signBit(getReg(0, 4), 4);
                setReg(2, 4, sign ? 0xFFFFFFFFu : 0);
            }
        } else if (opcode == 0x9B) {
            // WAIT: FPU в машине пока нет, команда просто пропускается
        } else if (opcode == 0x9E) {  // LAHF
            setReg8(4, static_cast<u8>(regs_.rflags & 0xFFu));
        } else if (opcode == 0x9F) {  // SAHF
            regs_.rflags = (regs_.rflags & ~0xD5u) | (getReg8(4) & 0xD5u);
        } else if (opcode == 0x9C || opcode == 0x9D) {
            if (opcode == 0x9C) {
                pushValue(regs_.rflags, opSize_);  // PUSHF
            } else {
                const u32 value = popValue(opSize_);
                regs_.rflags = (regs_.rflags & ~0x0FD5u) | (value & 0x0FD5u);
            }
        } else if (opcode == 0xC8) {  // ENTER imm16, imm8
            const u32 frame = fetch16();
            const u32 nesting = fetch8();
            pushValue(static_cast<u32>(getReg(static_cast<int>(GpReg::RBP), addrSize_)), opSize_);
            setReg(static_cast<int>(GpReg::RBP), addrSize_,
                   getReg(static_cast<int>(GpReg::RSP), addrSize_));
            const u32 bp = getReg(static_cast<int>(GpReg::RBP), addrSize_);
            for (u32 i = 1; i < nesting; ++i) {
                pushValue(bp, opSize_);  // вложенные кадры (приблизительно)
            }
            const u32 sp = getReg(static_cast<int>(GpReg::RSP), addrSize_);
            setReg(static_cast<int>(GpReg::RSP), addrSize_,
                   (sp - frame) & static_cast<u32>(maskOffset(0xFFFFFFFFull)));
        } else if (opcode == 0xC9) {
            // LEAVE: SP := BP, затем POP BP.
            const u32 bp = getReg(static_cast<int>(GpReg::RBP), addrSize_);
            setReg(static_cast<int>(GpReg::RSP), addrSize_, bp);
            setReg(static_cast<int>(GpReg::RBP), opSize_, popValue(opSize_));
        } else if (opcode == 0xF5) {
            setFlag(flags::CF, !flag(flags::CF));
        } else if (opcode == 0xF8) {
            setFlag(flags::CF, false);
        } else if (opcode == 0xF9) {
            setFlag(flags::CF, true);
        } else if (opcode == 0xFA) {
            setFlag(flags::IF, false);
        } else if (opcode == 0xFB) {
            setFlag(flags::IF, true);
        } else if (opcode == 0xFC) {
            setFlag(flags::DF, false);
        } else if (opcode == 0xFD) {
            setFlag(flags::DF, true);
        } else if (opcode == 0x06 || opcode == 0x07 || opcode == 0x0E || opcode == 0x16 ||
                   opcode == 0x17 || opcode == 0x1E || opcode == 0x1F) {
            // PUSH/POP сегментных регистров: 06=ES, 0E=CS, 16=SS, 1E=DS.
            const int segIndex = (opcode == 0x06 || opcode == 0x07) ? static_cast<int>(SegReg::ES)
                               : (opcode == 0x0E)                    ? static_cast<int>(SegReg::CS)
                               : (opcode == 0x16 || opcode == 0x17) ? static_cast<int>(SegReg::SS)
                                                                    : static_cast<int>(SegReg::DS);
            if (opcode == 0x07 || opcode == 0x17 || opcode == 0x1F) {
                loadDataSegment(segIndex, static_cast<u16>(popValue(2)));
            } else {
                pushValue(static_cast<u32>(regs_.seg[static_cast<std::size_t>(segIndex)] & 0xFFFF), 2);
            }
        } else if (opcode == 0x6C || opcode == 0x6D || opcode == 0x6E || opcode == 0x6F ||
                   opcode == 0xA4 || opcode == 0xA5 || opcode == 0xA6 || opcode == 0xA7 ||
                   opcode == 0xAA || opcode == 0xAB || opcode == 0xAC || opcode == 0xAD ||
                   opcode == 0xAE || opcode == 0xAF) {
            // Строковые операции MOVS/CMPS/STOS/LODS/SCAS с REP/REPE/REPNE.
            const int size = (opcode & 0x01) ? opSize_ : 1;
            const int srcSegment = (segOverride_ >= 0) ? segOverride_ : static_cast<int>(SegReg::DS);
            auto readMem = [this, size](u64 addr) -> u32 {
                switch (size) {
                    case 1: return memRead8(addr);
                    case 2: return memRead16(addr);
                    default: return memRead32(addr);
                }
            };
            auto writeMem = [this, size](u64 addr, u32 value) {
                switch (size) {
                    case 1: memWrite8(addr, static_cast<u8>(value)); break;
                    case 2: memWrite16(addr, static_cast<u16>(value)); break;
                    default: memWrite32(addr, value); break;
                }
            };
            auto advance = [this, size](int regIndex) {
                const u32 current = getReg(regIndex, addrSize_);
                const u32 next = flag(flags::DF) ? (current - static_cast<u32>(size))
                                                 : (current + static_cast<u32>(size));
                setReg(regIndex, addrSize_, next);
            };
            const bool isCompare = (opcode == 0xA6 || opcode == 0xA7 || opcode == 0xAE || opcode == 0xAF);
            u32 repeat = 1;
            if (repPrefix_ != 0) {
                repeat = getReg(static_cast<int>(GpReg::RCX), addrSize_);
            }
            for (u32 iter = 0; iter < repeat; ++iter) {
                const PhysAddr src = linearAddress(srcSegment, getReg(static_cast<int>(GpReg::RSI), addrSize_));
                const PhysAddr dst = linearAddress(static_cast<int>(SegReg::ES),
                                                   getReg(static_cast<int>(GpReg::RDI), addrSize_));
                if (opcode == 0xA4 || opcode == 0xA5) {        // MOVS
                    writeMem(dst, readMem(src));
                    advance(static_cast<int>(GpReg::RSI));
                    advance(static_cast<int>(GpReg::RDI));
                } else if (opcode == 0xA6 || opcode == 0xA7) { // CMPS
                    alu(ALU_SUB, readMem(src), readMem(dst), size);
                    advance(static_cast<int>(GpReg::RSI));
                    advance(static_cast<int>(GpReg::RDI));
                } else if (opcode == 0xAA || opcode == 0xAB) { // STOS
                    writeMem(dst, getReg(0, size));
                    advance(static_cast<int>(GpReg::RDI));
                } else if (opcode == 0xAC || opcode == 0xAD) { // LODS
                    setReg(0, size, readMem(src));
                    advance(static_cast<int>(GpReg::RSI));
                } else if (opcode == 0x6C || opcode == 0x6D) {  // INS: порт DX -> ES:DI
                    const u16 port = static_cast<u16>(getReg(static_cast<int>(GpReg::RDX), 2));
                    writeMem(dst, readPort(port, size));
                    advance(static_cast<int>(GpReg::RDI));
                } else if (opcode == 0x6E || opcode == 0x6F) {  // OUTS: DS:SI -> порт DX
                    const u16 port = static_cast<u16>(getReg(static_cast<int>(GpReg::RDX), 2));
                    writePort(port, size, readMem(src));
                    advance(static_cast<int>(GpReg::RSI));
                } else {                                       // SCAS
                    alu(ALU_SUB, getReg(0, size), readMem(dst), size);
                    advance(static_cast<int>(GpReg::RDI));
                }
                if (repPrefix_ != 0) {
                    const u32 counter = getReg(static_cast<int>(GpReg::RCX), addrSize_) - 1;
                    setReg(static_cast<int>(GpReg::RCX), addrSize_, counter);
                    if (counter == 0) {
                        break;
                    }
                    if (isCompare) {
                        const bool zf = flag(flags::ZF);
                        if (repPrefix_ == 0xF3 && !zf) break;  // REPE
                        if (repPrefix_ == 0xF2 && zf) break;   // REPNE
                    }
                }
            }
        } else if (opcode == 0xCF) {  // IRET
            controlTarget = popValue(opSize_);
            controlSegment = static_cast<int>(popValue(2));
            const u32 restoredFlags = popValue(opSize_);
            regs_.rflags = (restoredFlags & 0x0FD5u) | 0x0002u;
            isControl = true;
            if (protectedMode() && (controlSegment & 3) > static_cast<int>(cpl_)) {
                // Возврат во внешнее кольцо: под кадром лежат ESP и SS.
                const u32 newEsp = popValue(opSize_);
                const u16 newSs = static_cast<u16>(popValue(opSize_));
                loadDataSegment(static_cast<int>(SegReg::SS), newSs);
                setReg(static_cast<int>(GpReg::RSP), addrSize_, newEsp);
            }
        } else if (opcode == 0xEA) {  // JMP far ptr16:16
            controlTarget = fetchImmediate(opSize_);
            controlSegment = fetch16();
            isControl = true;
        } else if (opcode == 0x9A) {  // CALL far ptr16:16
            const u32 targetOffset = fetchImmediate(opSize_);
            const u32 targetSegment = fetch16();
            pushValue(static_cast<u32>(regs_.segment(SegReg::CS) & 0xFFFF), 2);
            pushValue(static_cast<u32>(maskOffset(fetchPos_)), opSize_);
            controlTarget = targetOffset;
            controlSegment = static_cast<int>(targetSegment);
            isControl = true;
        } else if (opcode == 0xCB) {  // RETF
            controlTarget = popValue(opSize_);
            controlSegment = static_cast<int>(popValue(2));
            isControl = true;
            if (protectedMode() && (controlSegment & 3) > static_cast<int>(cpl_)) {
                const u32 newEsp = popValue(opSize_);
                const u16 newSs = static_cast<u16>(popValue(opSize_));
                loadDataSegment(static_cast<int>(SegReg::SS), newSs);
                setReg(static_cast<int>(GpReg::RSP), addrSize_, newEsp);
            }
        } else if (opcode == 0xCA) {  // RETF imm16
            controlTarget = popValue(opSize_);
            controlSegment = static_cast<int>(popValue(2));
            if (protectedMode() && (controlSegment & 3) > static_cast<int>(cpl_)) {
                const u32 newEsp = popValue(opSize_);
                const u16 newSs = static_cast<u16>(popValue(opSize_));
                loadDataSegment(static_cast<int>(SegReg::SS), newSs);
                setReg(static_cast<int>(GpReg::RSP), addrSize_, newEsp);
            }
            const u32 extra = fetch16();
            const u32 sp = getReg(static_cast<int>(GpReg::RSP), addrSize_);
            setReg(static_cast<int>(GpReg::RSP), addrSize_, sp + extra);
            isControl = true;
        } else if (opcode == 0xC4 || opcode == 0xC5) {  // LES/LDS reg, m16:32
            const Operand operand = decodeModRM(opSize_);
            if (operand.isRegister) {
                illegalOpcode(opcode, instrRip);
            } else {
                u32 off = 0;
                u16 sel = 0;
                if (opSize_ == 4) {
                    off = memRead32(operand.linear);
                    sel = static_cast<u16>(memRead16(operand.linear + 4));
                } else {
                    off = memRead16(operand.linear);
                    sel = static_cast<u16>(memRead16(operand.linear + 2));
                }
                setReg(modRmReg_, opSize_, off);
                loadDataSegment(opcode == 0xC4 ? static_cast<int>(SegReg::ES)
                                               : static_cast<int>(SegReg::DS),
                                sel);
            }
        } else if (opcode == 0x27 || opcode == 0x2F || opcode == 0x37 || opcode == 0x3F ||
                   opcode == 0x60 || opcode == 0x61 || opcode == 0x62 || opcode == 0x82 ||
                   opcode == 0xCF || opcode == 0xD4 ||
                   opcode == 0xD5 || opcode == 0xD6 || opcode == 0xF1) {
            // Известные опкоды следующих этапов; пока честно падаем.
            fault(opcode, instrRip);
        } else if (opcode == 0xE4 || opcode == 0xE5 || opcode == 0xE6 || opcode == 0xE7 ||
                   opcode == 0xEC || opcode == 0xED || opcode == 0xEE || opcode == 0xEF) {
            const bool isInput = (opcode == 0xE4 || opcode == 0xE5 || opcode == 0xEC || opcode == 0xED);
            const bool wordSized = (opcode & 0x01) != 0;            // нечётные — слово/двойное
            const int size = wordSized ? opSize_ : 1;
            u16 port = 0;
            if ((opcode & 0x02) == 0 && (opcode & 0x08) == 0) {
                port = fetch8();                                   // E4..E7: порт из imm8
            } else if (opcode >= 0xE4 && opcode <= 0xE7) {
                port = fetch8();
            } else {
                port = static_cast<u16>(getReg(static_cast<int>(GpReg::RDX), 2));  // EC..EF: порт в DX
            }
            if (isInput) {
                setReg(0, size, readPort(port, size));
            } else {
                writePort(port, size, getReg(0, size));
            }
        } else {
            fault(opcode, instrRip);
        }

        if (state_ == State::Faulted) {
            cycles_ += 1;
            spentTotal += 1;
            break;
        }

        bool skipCommit = false;
        if (pendingException_.active) {
            // Исключение от текущей инструкции: адрес возврата — её начало,
            // а выполнение инструкции дальше не идёт.
            PendingException ex = pendingException_;
            pendingException_.active = false;
            raiseException(ex.vector, ex.errorCode, ex.hasErrorCode);
            skipCommit = true;
            pendingInterrupt = false;
        }
        if (!skipCommit && isControl) {
            if (controlSegment >= 0) {
                if (protectedMode()) {
                    loadCodeSegment(static_cast<u16>(controlSegment));
                    if (pendingException_.active) {
                        PendingException ex = pendingException_;
                        pendingException_.active = false;
                        raiseException(ex.vector, ex.errorCode, ex.hasErrorCode);
                        skipCommit = true;
                    } else {
                        regs_.rip = maskOffset(controlTarget);
                    }
                } else {
                    regs_.segment(SegReg::CS) = static_cast<u64>(controlSegment);
                    regs_.rip = maskOffset(controlTarget);
                }
            } else if (controlSegment == -2) {
                // SYSENTER/SYSEXIT уже выставили CS:RIP сами
            } else {
                regs_.rip = maskOffset(controlTarget);
            }
        }
        if (!isControl && !skipCommit) {
            regs_.rip = maskOffset(fetchPos_);
        }
        if (pendingInterrupt && !skipCommit) {
            // INT доставляет вектор после коммита RIP: адрес возврата —
            // уже следующая инструкция, как у настоящего процессора.
            deliverInterrupt(pendingInterruptVector, true);
        }
        ++instructions_;
        const u32 length = std::max<u32>(1, static_cast<u32>(fetchPos_ - instrRip));
        cycles_ += length;
        spentTotal += length;
    }

    return spentTotal;
}

}  // namespace sampc
