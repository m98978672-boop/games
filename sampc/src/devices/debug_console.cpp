#include "sampc/devices/debug_console.hpp"

#include "sampc/engine/logger.hpp"

namespace sampc {

void DebugConsoleDevice::reset() {
    output_.clear();
    currentLine_.clear();
}

void DebugConsoleDevice::portWrite8(u16 /*offset*/, u8 value) {
    if (value == '\r') {
        return;
    }
    output_.push_back(static_cast<char>(value));
    if (value == '\n') {
        std::string line = currentLine_;
        if (!line.empty() && line.back() == '\n') {
            line.pop_back();
        }
        Logger::debug("guest[0xE9]: " + line);
        currentLine_.clear();
    } else {
        currentLine_.push_back(static_cast<char>(value));
    }
}

}  // namespace sampc
