#pragma once

#include "sampc/machine/device.hpp"

#include <string>

namespace sampc {

// Отладочная консоль гостя на порте 0xE9 (как у QEMU/Bochs):
// гость пишет байты в порт — мы собираем строки и пишем в хостовый лог.
// Главный инструмент отладки загрузчиков до появления экрана.
class DebugConsoleDevice final : public IPortDevice {
public:
    void reset() override;
    void tick(u64 /*cycles*/) override {}
    std::string_view name() const noexcept override { return "DebugConsole(0xE9)"; }

    u16 basePort() const noexcept override { return 0xE9; }
    u16 portCount() const noexcept override { return 1; }
    u8 portRead8(u16 /*offset*/) override { return 0xFF; }
    void portWrite8(u16 offset, u8 value) override;

    // Полный вывод гостя с последнего reset (для тестов и отладчика).
    const std::string& output() const { return output_; }
    const std::string& currentLine() const { return currentLine_; }

private:
    std::string output_;
    std::string currentLine_;
};

}  // namespace sampc
