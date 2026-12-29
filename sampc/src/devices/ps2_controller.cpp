#include "sampc/devices/ps2_controller.hpp"

#include "sampc/devices/pic8259.hpp"

#include <algorithm>

namespace sampc {
namespace {
constexpr u8 kAck = 0xFA;
}  // namespace

void Ps2Controller::reset() {
    output_.clear();
    commandByte_ = 0;
    expectCommandByte_ = false;
    expectMouseByte_ = false;
    keyboardScanning_ = true;
    lastWasCommand_ = false;
}

void Ps2Controller::enqueue(u8 byte, int irqLine) {
    output_.push_back(byte);
    if (irqLine == 1 && (commandByte_ & 0x01) != 0) {
        pic_.raiseIrq(1);
    } else if (irqLine == 12 && (commandByte_ & 0x02) != 0) {
        pic_.raiseIrq(12);
    }
}

void Ps2Controller::injectKeyboardByte(u8 scancodeSet1) {
    if (!keyboardScanning_) {
        return;
    }
    enqueue(scancodeSet1, 1);
}

void Ps2Controller::injectMousePacket(int dx, int dy, bool left, bool right, bool middle) {
    dx = std::clamp(dx, -255, 255);
    dy = std::clamp(dy, -255, 255);
    u8 byte0 = 0x08;  // бит 3 всегда 1 в первом байте пакета
    if (dx < 0) byte0 |= 0x20;
    if (dy < 0) byte0 |= 0x10;
    if (middle) byte0 |= 0x04;
    if (right) byte0 |= 0x02;
    if (left) byte0 |= 0x01;
    enqueue(byte0, 12);
    enqueue(static_cast<u8>(dx & 0xFF), 12);
    enqueue(static_cast<u8>(dy & 0xFF), 12);
}

void Ps2Controller::keyboardCommand(u8 value) {
    switch (value) {
        case 0xFF:  // RESET: ACK, затем BAT 0xAA
            keyboardScanning_ = true;
            enqueue(kAck, 1);
            enqueue(0xAA, 1);
            break;
        case 0xEE:  // ECHO
            enqueue(0xEE, 1);
            break;
        case 0xF2:  // IDENTIFY
            enqueue(kAck, 1);
            enqueue(0xAB, 1);
            enqueue(0x83, 1);
            break;
        case 0xF4:  // ENABLE scanning
            keyboardScanning_ = true;
            enqueue(kAck, 1);
            break;
        case 0xF5:  // DISABLE scanning
            keyboardScanning_ = false;
            enqueue(kAck, 1);
            break;
        case 0xED:  // SET/RESET LEDs — следом придёт параметр
        case 0xF3:  // SET TYPEMATIC — следом придёт параметр
            enqueue(kAck, 1);
            keyboardParamPending_ = true;
            break;
        default:
            enqueue(kAck, 1);
            break;
    }
}

void Ps2Controller::writeCommand(u8 value) {
    lastWasCommand_ = true;
    switch (value) {
        case 0x20:  // прочитать байт конфигурации
            enqueue(commandByte_, -1);
            break;
        case 0x60:  // записать байт конфигурации следующим байтом данных
            expectCommandByte_ = true;
            break;
        case 0xAA:  // тест контроллера
            enqueue(0x55, 1);
            break;
        case 0xAB:  // тест порта 1
            enqueue(0x00, 1);
            break;
        case 0xAD:  // отключить клавиатуру
            keyboardScanning_ = false;
            break;
        case 0xAE:  // включить клавиатуру
            keyboardScanning_ = true;
            break;
        case 0xD4:  // следующий байт данных — команде мыши
            expectMouseByte_ = true;
            break;
        case 0xD0:  // прочитать выходной порт
            enqueue(0xFF, -1);
            break;
        default:
            break;
    }
}

void Ps2Controller::writeData(u8 value) {
    lastWasCommand_ = false;
    if (keyboardParamPending_) {
        // Параметр после команд 0xED/0xF3: просто подтверждаем.
        keyboardParamPending_ = false;
        enqueue(kAck, 1);
        return;
    }
    if (expectCommandByte_) {
        // Байт конфигурации после команды 0x60.
        expectCommandByte_ = false;
        commandByte_ = value;
        return;
    }
    if (expectMouseByte_) {
        expectMouseByte_ = false;
        // Команды мыши: RESET/ENABLE отвечают ACK (+BAT на reset).
        if (value == 0xFF) {
            enqueue(kAck, 12);
            enqueue(0xAA, 12);
        } else {
            enqueue(kAck, 12);
        }
        return;
    }
    keyboardCommand(value);
}

u8 Ps2Controller::portRead8(u16 offset) {
    if (offset == 4) {
        u8 status = 0;
        if (!output_.empty()) status |= 0x01;          // выходной буфер полон
        if (commandByte_ & 0x04) status |= 0x04;       // системный флаг
        if (lastWasCommand_) status |= 0x08;           // последний байт — команда
        status |= 0x30;                                 // порты клавиатуры/мыши присутствуют
        return status;
    }
    if (offset == 0) {
        if (output_.empty()) {
            return 0xFF;
        }
        const u8 value = output_.front();
        output_.pop_front();
        lastWasCommand_ = false;
        return value;
    }
    return 0xFF;
}

void Ps2Controller::portWrite8(u16 offset, u8 value) {
    if (offset == 0) {
        writeData(value);
    } else if (offset == 4) {
        writeCommand(value);
    }
}

}  // namespace sampc
