#pragma once

#include "sampc/core/types.hpp"
#include "sampc/machine/bus.hpp"

#include <array>
#include <functional>

namespace sampc {

// Индексы регистров общего назначения в массиве gp[].
// Порядок как в кодировании x86: RAX=0, RCX=1, RDX=2, RBX=3,
// RSP=4, RBP=5, RSI=6, RDI=7, R8..R15=8..15.
enum class GpReg : std::size_t {
    RAX = 0, RCX, RDX, RBX, RSP, RBP, RSI, RDI,
    R8, R9, R10, R11, R12, R13, R14, R15,
};

// Сегменты в порядке кодирования: ES=0, CS=1, SS=2, DS=3, FS=4, GS=5.
enum class SegReg : std::size_t { ES = 0, CS, SS, DS, FS, GS };

struct CpuRegisters {
    std::array<u64, 16> gp{};
    std::array<u64, 6> seg{};
    u64 rip = 0;     // смещение в текущем сегменте кода (IP/EIP)
    u32 rflags = 0;

    u64& reg(GpReg r) { return gp[static_cast<std::size_t>(r)]; }
    u64 reg(GpReg r) const { return gp[static_cast<std::size_t>(r)]; }
    u64& segment(SegReg s) { return seg[static_cast<std::size_t>(s)]; }
    u64 segment(SegReg s) const { return seg[static_cast<std::size_t>(s)]; }
};

// Флаги EFLAGS, которыми пользуется Этап 2.
namespace flags {
inline constexpr u32 CF = 1u << 0;
inline constexpr u32 PF = 1u << 2;
inline constexpr u32 AF = 1u << 4;
inline constexpr u32 ZF = 1u << 6;
inline constexpr u32 SF = 1u << 7;
inline constexpr u32 TF = 1u << 8;
inline constexpr u32 IF = 1u << 9;
inline constexpr u32 DF = 1u << 10;
inline constexpr u32 OF = 1u << 11;
}  // namespace flags

// Интерпретатор x86. Этап 2: real mode, размер операнда 16/32 бит
// (префикс 66h), адресация 16/32 бит (префикс 67h), базовый набор
// инструкций для загрузчиков и тестов. Пейджинг/защищённый режим — Этап 5.
class Cpu {
public:
    enum class State { Running, Halted, Faulted };

    using TraceHook = std::function<void(const Cpu&)>;

    // Источник прерываний: возвращает вектор для доставки или -1.
    // Вызывается перед каждой инструкцией и при пробуждении из HLT.
    using InterruptHook = std::function<int()>;

    explicit Cpu(MemoryBus& bus, PortBus& portBus) : bus_(bus), portBus_(portBus) {}

    void reset();
    // Исполняет инструкции, пока не кончится бюджет циклов (1 инструкция
    // стоит столько циклов, сколько у неё байтов) или CPU не остановится.
    // Возвращает фактически потраченные циклы.
    u32 execute(u32 cycleBudget);

    State state() const { return state_; }
    bool halted() const { return state_ == State::Halted; }
    bool faulted() const { return state_ == State::Faulted; }
    u8 faultOpcode() const { return faultOpcode_; }
    u64 faultAddress() const { return faultRip_; }
    // Номер последнего INT, который выполнила программа (-1 = не было).
    // Исполнение векторов прерываний — Этап 3 (BIOS), пока только фиксируем.
    int lastInterrupt() const { return lastInterrupt_; }
    void clearLastInterrupt() { lastInterrupt_ = -1; }

    void setTraceHook(TraceHook hook) { traceHook_ = std::move(hook); }
    void setInterruptHook(InterruptHook hook) { interruptHook_ = std::move(hook); }

    const CpuRegisters& registers() const { return regs_; }
    CpuRegisters& registers() { return regs_; }
    u64 instructionsExecuted() const { return instructions_; }
    u64 cyclesExecuted() const { return cycles_; }
    MemoryBus& bus() { return bus_; }
    PortBus& portBus() { return portBus_; }

private:
    struct Operand {
        bool isRegister = false;
        int regIndex = 0;          // если isRegister
        u64 eaOffset = 0;          // смещение в сегменте, если память
        PhysAddr physical = 0;     // полный физический адрес
    };

    // --- декодер ---
    u64 maskOffset(u64 offset) const;
    u32 maskForSize(int sizeBytes) const;
    PhysAddr linearAddress(int segmentIndex, u64 offset) const;
    u8 fetch8();
    u16 fetch16();
    u32 fetch32();
    u32 fetchImmediate(int sizeBytes);
    Operand decodeModRM(int sizeBytes);

    // --- регистры/память операндов ---
    u8 getReg8(int index) const;
    void setReg8(int index, u8 value);
    u32 getReg(int index, int sizeBytes) const;
    void setReg(int index, int sizeBytes, u32 value);
    u32 readOperand(const Operand& operand, int sizeBytes);
    void writeOperand(const Operand& operand, int sizeBytes, u32 value);
    u32 readPort(u16 port, int sizeBytes);
    void writePort(u16 port, int sizeBytes, u32 value);

    // --- стек ---
    void pushValue(u32 value, int sizeBytes);
    u32 popValue(int sizeBytes);

    // --- ALU и флаги ---
    u32 alu(int operation, u32 a, u32 b, int sizeBytes);
    void setFlag(u32 mask, bool on);
    bool flag(u32 mask) const { return (regs_.rflags & mask) != 0; }
    void setSZP(u32 result, int sizeBytes);
    bool conditionMet(u8 condition) const;

    void deliverInterrupt(int vector);
    void fault(u8 opcode, u64 atRip);

    MemoryBus& bus_;
    PortBus& portBus_;
    CpuRegisters regs_{};
    State state_ = State::Running;
    u64 instructions_ = 0;
    u64 cycles_ = 0;
    u8 faultOpcode_ = 0;
    u64 faultRip_ = 0;
    int lastInterrupt_ = -1;
    TraceHook traceHook_;
    InterruptHook interruptHook_;

    // Транзиентное состояние декодера на одну инструкцию.
    u64 fetchPos_ = 0;
    int opSize_ = 2;
    int addrSize_ = 2;
    int segOverride_ = -1;
    int modRmReg_ = 0;
    int repPrefix_ = 0;  // 0 нет, 0xF2 или 0xF3
};

}  // namespace sampc
