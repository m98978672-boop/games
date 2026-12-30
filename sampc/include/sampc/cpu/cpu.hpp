#pragma once

#include "sampc/core/types.hpp"
#include "sampc/machine/bus.hpp"

#include <array>
#include <functional>
#include <unordered_map>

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

// Флаги EFLAGS, которыми пользуется интерпретатор.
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
inline constexpr u32 NT = 1u << 14;
inline constexpr u32 IOPL = 3u << 12;
}  // namespace flags

// Интерпретатор x86. Этап 2 дал real mode (16/32-битные операнды и
// адресацию), Этап 5 добавляет защищённый режим: дескрипторы GDT/LDT
// с кэшем баз и лимитов, IDT-гейты с доставкой исключений (#PF/#GP/
// #NP/#UD/#DE), CR0/CR3/CR4, пейджинг (32-бит и PAE), CPUID, MSR,
// SYSENTER/SYSEXIT. В real mode поведение прежнее, включая IVT.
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

    // --- Этап 5: состояние защищённого режима (для тестов/отладки) ---
    bool protectedMode() const { return (cr_[0] & 1u) != 0; }
    bool pagingActive() const { return (cr_[0] & 0x80000001u) == 0x80000001u; }
    u32 controlRegister(int index) const { return (index >= 0 && index <= 4) ? cr_[index] : 0; }
    u32 currentPrivilege() const { return cpl_; }

private:
    struct Operand {
        bool isRegister = false;
        int regIndex = 0;          // если isRegister
        u64 eaOffset = 0;          // смещение в сегменте, если память
        u64 linear = 0;            // линейный адрес (сегментная база + смещение)
        PhysAddr physical = 0;     // то же, что linear (совместимость); трансляция в paging при доступе
    };

    // Кэш дескриптора сегмента: в protected mode линейный адрес -
    // это base + offset, а не selector<<4 + offset.
    struct SegmentCache {
        u64 base = 0;
        u32 limit = 0xFFFF;   // эффективный байтовый лимит (после G)
        u8 access = 0x93;     // P|DPL|S|type упакованы как в байте 5 дескриптора
        bool db = false;      // бит D/B: размер операнда/адреса по умолчанию
        bool valid = true;    // false после загрузки null-селектора в DS/ES/FS/GS
    };

    struct Descriptor {
        u32 base = 0;
        u32 limit = 0;        // эффективный (с учётом G)
        u8 type = 0;
        bool system = false;  // S=0
        u8 dpl = 0;
        bool present = false;
        bool db = false;
        bool granularity = false;
    };

    struct PendingException {
        bool active = false;
        int vector = 0;
        u32 errorCode = 0;
        bool hasErrorCode = false;
    };

    // --- декодер ---
    u64 maskOffset(u64 offset) const;
    u32 maskForSize(int sizeBytes) const;
    u64 segmentBase(int segmentIndex) const;
    u64 linearAddress(int segmentIndex, u64 offset) const;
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

    void deliverInterrupt(int vector, bool isSoftwareInt);
    void deliverInterruptRealMode(int vector);
    void fault(u8 opcode, u64 atRip);

    // --- Этап 5: protected mode / paging ---
    bool pagingEnabled() const { return pagingActive(); }
    bool paeEnabled() const { return (cr_[4] & (1u << 5)) != 0; }
    // Трансляция линейного адреса в физический. При ошибке ставит
    // pendingException_ (#PF) и возвращает 0; больной доступ после
    // этого — no-op, а исключение доставляется после инструкции.
    PhysAddr translateLinear(u64 linear, bool isWrite, bool isFetch);
    u8 memRead8(u64 linear);
    u16 memRead16(u64 linear);
    u32 memRead32(u64 linear);
    void memWrite8(u64 linear, u8 value);
    void memWrite16(u64 linear, u16 value);
    void memWrite32(u64 linear, u32 value);

    // Чтение дескриптора по селектору из GDT/LDT (без пейджинга -
    // таблица дескрипторов гостем мэпится тождественно).
    // Возвращает false, если селектор за пределами таблицы.
    bool fetchDescriptor(u16 selector, Descriptor& out);
    // Загрузка сегментного регистра данных (MOV Sreg / POP Sreg).
    // В PM может поставить pendingException_ (#GP/#NP).
    void loadDataSegment(int segmentIndex, u16 selector);
    // Загрузка CS для far JMP/CALL/RETF/IRET. В PM ставит pendingException_.
    void loadCodeSegment(u16 selector);
    static u32 selectorErrorCode(u16 selector, bool fromIdt);

    void setPendingException(int vector, u32 errorCode, bool hasErrorCode);
    // Доставка исключения через IDT. false = доставить не удалось
    // (нет годного гейта) — вызывающий переводит CPU в Faulted.
    bool raiseException(int vector, u32 errorCode, bool hasErrorCode);
    // Общая доставка через IDT-гейт (исключения и IRQ).
    bool deliverThroughGate(int vector, u32 errorCode, bool hasErrorCode);
    // Неизвестный/неподдерживаемый опкод: в PM это #UD, в RM — Faulted.
    void illegalOpcode(u8 opcode, u64 atRip);

    void writeControlRegister(int index, u32 value, u64 instrRip);
    void syncSegmentCachesFromSelectors();  // переход RM -> PM
    u64 readMsr(u32 index);
    void writeMsr(u32 index, u64 value);
    void doSysenter(u64 instrRip);
    void doSysexit(u64 instrRip);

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

    // --- Этап 5: регистры управления и дескрипторных таблиц ---
    std::array<SegmentCache, 6> segCache_{};
    std::array<u32, 8> dr_{};        // debug-регистры (хранилище)
    u32 cr_[5] = {0, 0, 0, 0, 0};    // CR0..CR4 (CR1 не существует)
    u32 gdtrBase_ = 0;
    u16 gdtrLimit_ = 0;
    u32 idtrBase_ = 0;
    u16 idtrLimit_ = 0;
    u16 ldtr_ = 0;
    struct TableCache { u32 base = 0; u32 limit = 0; bool valid = false; };
    TableCache ldtCache_{};          // кэш дескриптора LDT из LDTR
    TableCache trCache_{};           // кэш дескриптора TSS из TR
    u16 tr_ = 0;
    u32 cpl_ = 0;
    u64 currentInstrRip_ = 0;        // RIP текущей инструкции (для исключений)
    PendingException pendingException_{};
    std::unordered_map<u32, u64> msrs_;
};

}  // namespace sampc
