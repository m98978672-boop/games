#include "sampc/devices/pic8259.hpp"

namespace sampc {
namespace {
bool bitSet(u8 byte, int bit) {
    return (byte & static_cast<u8>(1u << bit)) != 0;
}
}  // namespace

u8 Pic8259::packBits(const std::array<bool, 8>& bits) {
    u8 value = 0;
    for (int i = 0; i < 8; ++i) {
        if (bits[static_cast<std::size_t>(i)]) {
            value |= static_cast<u8>(1u << i);
        }
    }
    return value;
}

int Pic8259::highestSetBit(u8 value) {
    for (int i = 0; i < 8; ++i) {
        if (bitSet(value, i)) {
            return i;
        }
    }
    return -1;
}

void Pic8259::reset() {
    for (Chip* chip : {&master_, &slave_}) {
        chip->irr.reset();
        chip->isr.fill(false);
        chip->mask = 0xFF;
        chip->vectorBase = 0;
        chip->icw3 = 0;
        chip->icw4 = 0;
        chip->initStage = 0;
        chip->needIcw4 = false;
        chip->singleMode = false;
        chip->readIsr = false;
    }
    inputs_.fill(false);
}

void Pic8259::raiseIrq(int line) {
    if (line < 0 || line >= 16 || line == 2) {
        return;
    }
    inputs_[static_cast<std::size_t>(line)] = true;
    if (line < 8) {
        master_.irr.raise(line);
    } else {
        slave_.irr.raise(line - 8);
    }
    syncCascade();
    if (observer_) {
        observer_(line, true);
    }
}

void Pic8259::lowerIrq(int line) {
    if (line < 0 || line >= 16 || line == 2) {
        return;
    }
    inputs_[static_cast<std::size_t>(line)] = false;
    // Edge-triggered вход: опускание линии не сбрасывает уже захваченное IRR.
    syncCascade();
    if (observer_) {
        observer_(line, false);
    }
}

bool Pic8259::pending(int line) const {
    if (line < 0 || line >= 16) {
        return false;
    }
    if (line < 8) {
        return master_.irr.isPending(line) && !bitSet(master_.mask, line);
    }
    const int slaveLine = line - 8;
    return slave_.irr.isPending(slaveLine) && !bitSet(slave_.mask, slaveLine);
}

bool Pic8259::slaveHasPendingUnmasked() const {
    for (int i = 0; i < 8; ++i) {
        if (slave_.irr.isPending(i) && !bitSet(slave_.mask, i)) {
            return true;
        }
    }
    return false;
}

void Pic8259::syncCascade() {
    if (slaveHasPendingUnmasked()) {
        master_.irr.raise(2);
    } else {
        master_.irr.lower(2);
    }
}

int Pic8259::selectLine() const {
    const bool cascadePending = slaveHasPendingUnmasked();
    for (int line = 0; line < 8; ++line) {
        const bool linePending = (line == 2) ? cascadePending
                                             : master_.irr.isPending(line);
        if (!linePending || bitSet(master_.mask, line)) {
            continue;
        }
        // Полностью вложенный режим: IRQ не прерывает обработчик с меньшим
        // или равным приоритетом (для каскада равный — это сама линия 2,
        // вложенность внутри решает slave по своим номерам).
        const int blockingLimit = (line == 2) ? line : line + 1;
        for (int inService = 0; inService < blockingLimit; ++inService) {
            if (master_.isr[static_cast<std::size_t>(inService)]) {
                return -1;
            }
        }
        if (line == 2) {
            for (int slaveLine = 0; slaveLine < 8; ++slaveLine) {
                if (!slave_.irr.isPending(slaveLine) || bitSet(slave_.mask, slaveLine)) {
                    continue;
                }
                for (int inService = 0; inService <= slaveLine; ++inService) {
                    if (slave_.isr[static_cast<std::size_t>(inService)]) {
                        return -1;
                    }
                }
                return 8 + slaveLine;
            }
            return -1;
        }
        return line;
    }
    return -1;
}

int Pic8259::peekInterrupt() const {
    const int line = selectLine();
    if (line < 0) {
        return -1;
    }
    return line < 8 ? master_.vectorBase + line : slave_.vectorBase + (line - 8);
}

int Pic8259::pollInterrupt() {
    syncCascade();
    const int line = selectLine();
    if (line < 0) {
        return -1;
    }
    if (line < 8) {
        master_.irr.lower(line);
        master_.isr[static_cast<std::size_t>(line)] = true;
        return master_.vectorBase + line;
    }
    const int slaveLine = line - 8;
    slave_.irr.lower(slaveLine);
    slave_.isr[static_cast<std::size_t>(slaveLine)] = true;
    master_.irr.lower(2);
    master_.isr[2] = true;
    syncCascade();
    return slave_.vectorBase + slaveLine;
}

void Pic8259::sendEoi(Chip& chip, u8 value) {
    const int command = (value >> 5) & 7;
    if (command == 1) {
        // Неопределенный EOI: снять самый приоритетный установленный ISR.
        const int line = highestSetBit(packBits(chip.isr));
        if (line >= 0) {
            chip.isr[static_cast<std::size_t>(line)] = false;
        }
    } else if (command == 3) {
        // Специфический EOI: снять ISR линии из младших битов.
        chip.isr[value & 7] = false;
    }
    // Остальные команды OCW2 (ротация приоритетов) на фиксированном приоритете не нужны.
}

u8 Pic8259::readCommand(bool slave) {
    Chip& chip = slave ? slave_ : master_;
    return chip.readIsr ? packBits(chip.isr) : chip.irr.snapshot();
}

u8 Pic8259::readData(bool slave) {
    return slave ? slave_.mask : master_.mask;
}

void Pic8259::writeCommand(bool slave, u8 value) {
    Chip& chip = slave ? slave_ : master_;
    if ((value & 0x10) != 0) {
        // ICW1: начало инициализации.
        chip.needIcw4 = (value & 0x01) != 0;
        chip.singleMode = (value & 0x02) != 0;
        chip.initStage = 1;
        chip.irr.reset();
        chip.isr.fill(false);
        chip.mask = 0xFF;
        chip.readIsr = false;
        if (slave) syncCascade();
        return;
    }
    if ((value & 0x08) != 0) {
        // OCW3: выбор, что отдаст чтение командного порта.
        chip.readIsr = (value & 0x02) != 0;
        return;
    }
    // OCW2.
    sendEoi(chip, value);
    if (slave) syncCascade();
}

void Pic8259::writeData(bool slave, u8 value) {
    Chip& chip = slave ? slave_ : master_;
    switch (chip.initStage) {
        case 1:  // ICW2
            chip.vectorBase = static_cast<u8>(value & 0xF8);
            chip.initStage = chip.singleMode ? (chip.needIcw4 ? 3 : 0) : 2;
            break;
        case 2:  // ICW3
            chip.icw3 = value;
            chip.initStage = chip.needIcw4 ? 3 : 0;
            break;
        case 3:  // ICW4
            chip.icw4 = value;
            chip.initStage = 0;
            break;
        default:  // OCW1: регистр маски
            chip.mask = value;
            break;
    }
    if (slave) {
        syncCascade();
    }
}

}  // namespace sampc
