#include "sampc/cpu/cpu.hpp"

#include "sampc/engine/logger.hpp"

#include <algorithm>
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
}

u64 Cpu::linearAddress(int segmentIndex, u64 offset) const {
    return (regs_.seg[static_cast<std::size_t>(segmentIndex)] << 4) + offset;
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
    const u8 value = bus_.read8(linearAddress(static_cast<int>(SegReg::CS), fetchPos_));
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
        case 1: return bus_.read8(operand.physical);
        case 2: return bus_.read16(operand.physical);
        default: return bus_.read32(operand.physical);
    }
}

void Cpu::writeOperand(const Operand& operand, int sizeBytes, u32 value) {
    if (operand.isRegister) {
        setReg(operand.regIndex, sizeBytes, value);
        return;
    }
    switch (sizeBytes) {
        case 1: bus_.write8(operand.physical, static_cast<u8>(value)); break;
        case 2: bus_.write16(operand.physical, static_cast<u16>(value)); break;
        default: bus_.write32(operand.physical, value); break;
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
    const PhysAddr addr = linearAddress(static_cast<int>(SegReg::SS), offset);
    switch (sizeBytes) {
        case 1: bus_.write8(addr, static_cast<u8>(value)); break;
        case 2: bus_.write16(addr, static_cast<u16>(value)); break;
        default: bus_.write32(addr, value); break;
    }
}

u32 Cpu::popValue(int sizeBytes) {
    u32 offset = getReg(static_cast<int>(GpReg::RSP), addrSize_);
    const PhysAddr addr = linearAddress(static_cast<int>(SegReg::SS), offset);
    u32 value = 0;
    switch (sizeBytes) {
        case 1: value = bus_.read8(addr); break;
        case 2: value = bus_.read16(addr); break;
        default: value = bus_.read32(addr); break;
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
                ea = static_cast<std::int64_t>(static_cast<std::int32_t>(fetch32()));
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
    operand.physical = linearAddress(segment, ea);
    return operand;
}

void Cpu::fault(u8 opcode, u64 atRip) {
    state_ = State::Faulted;
    faultOpcode_ = opcode;
    faultRip_ = atRip;
    Logger::error("CPU fault: unimplemented opcode " + hexU64(opcode) + " at CS:IP=" + hexU64(atRip));
}

void Cpu::deliverInterrupt(int vector) {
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
            deliverInterrupt(haltVector);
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
                deliverInterrupt(vector);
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
        opSize_ = 2;
        addrSize_ = 2;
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
                regs_.seg[static_cast<std::size_t>(modRmReg_)] = readOperand(operand, 2);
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
        } else if (opcode == 0x80 || opcode == 0x81 || opcode == 0x83) {
            const int size = (opcode == 0x80) ? 1 : opSize_;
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
                        // Настоящее железо подняло бы #DE (вектор 0); у нас
                        // пейджинга/исключений ещё нет - честный Faulted.
                        fault(opcode, instrRip);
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
                setReg(0, size, size == 1 ? bus_.read8(addr) : (size == 2 ? bus_.read16(addr) : bus_.read32(addr)));
            } else if (size == 1) {
                bus_.write8(addr, static_cast<u8>(getReg(0, 1)));
            } else if (size == 2) {
                bus_.write16(addr, static_cast<u16>(getReg(0, 2)));
            } else {
                bus_.write32(addr, getReg(0, 4));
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
            if (op2 >= 0x80 && op2 <= 0x8F) {
                const std::int64_t rel = fetchRel();
                if (conditionMet(static_cast<u8>(op2 & 0xF))) {
                    controlTarget = static_cast<u64>(static_cast<std::int64_t>(fetchPos_) + rel);
                    isControl = true;
                }
            } else if (op2 == 0xB6 || op2 == 0xB7) {
                const int sourceSize = (op2 == 0xB6) ? 1 : 2;
                const Operand operand = decodeModRM(sourceSize);
                setReg(modRmReg_, opSize_, readOperand(operand, sourceSize));
            } else {
                fault(op2, instrRip);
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
        } else if (opcode == 0x9C || opcode == 0x9D) {
            if (opcode == 0x9C) {
                pushValue(regs_.rflags, opSize_);  // PUSHF
            } else {
                const u32 value = popValue(opSize_);
                regs_.rflags = (regs_.rflags & ~0x0FD5u) | (value & 0x0FD5u);
            }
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
                regs_.seg[static_cast<std::size_t>(segIndex)] = popValue(2);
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
            auto readMem = [this, size](PhysAddr addr) -> u32 {
                switch (size) {
                    case 1: return bus_.read8(addr);
                    case 2: return bus_.read16(addr);
                    default: return bus_.read32(addr);
                }
            };
            auto writeMem = [this, size](PhysAddr addr, u32 value) {
                switch (size) {
                    case 1: bus_.write8(addr, static_cast<u8>(value)); break;
                    case 2: bus_.write16(addr, static_cast<u16>(value)); break;
                    default: bus_.write32(addr, value); break;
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
        } else if (opcode == 0xCA) {  // RETF imm16
            controlTarget = popValue(opSize_);
            controlSegment = static_cast<int>(popValue(2));
            const u32 extra = fetch16();
            const u32 sp = getReg(static_cast<int>(GpReg::RSP), addrSize_);
            setReg(static_cast<int>(GpReg::RSP), addrSize_, sp + extra);
            isControl = true;
        } else if (opcode == 0x27 || opcode == 0x2F || opcode == 0x37 || opcode == 0x3F ||
                   opcode == 0x60 || opcode == 0x61 || opcode == 0x62 || opcode == 0x82 ||
                   opcode == 0xC4 || opcode == 0xC5 || opcode == 0xCF || opcode == 0xD4 ||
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

        if (isControl) {
            regs_.rip = maskOffset(controlTarget);
            if (controlSegment >= 0) {
                regs_.segment(SegReg::CS) = static_cast<u64>(controlSegment);
            }
        } else {
            regs_.rip = maskOffset(fetchPos_);
        }
        if (pendingInterrupt) {
            // INT доставляет вектор после коммита RIP: адрес возврата —
            // уже следующая инструкция, как у настоящего процессора.
            deliverInterrupt(pendingInterruptVector);
        }
        ++instructions_;
        const u32 length = std::max<u32>(1, static_cast<u32>(fetchPos_ - instrRip));
        cycles_ += length;
        spentTotal += length;
    }

    return spentTotal;
}

}  // namespace sampc
