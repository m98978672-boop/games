#include "sampc/machine/interrupt_controller.hpp"

namespace sampc {
namespace {
bool validLine(int line) {
    return line >= 0 && line < InterruptController::kLineCount;
}
}  // namespace

void InterruptController::reset() {
    lines_.fill(false);
}

void InterruptController::raise(int line) {
    if (validLine(line)) {
        lines_[static_cast<std::size_t>(line)] = true;
    }
}

void InterruptController::lower(int line) {
    if (validLine(line)) {
        lines_[static_cast<std::size_t>(line)] = false;
    }
}

bool InterruptController::isPending(int line) const {
    return validLine(line) && lines_[static_cast<std::size_t>(line)];
}

int InterruptController::pendingCount() const {
    int count = 0;
    for (bool pending : lines_) {
        if (pending) {
            ++count;
        }
    }
    return count;
}

int InterruptController::takeNext() {
    for (int line = 0; line < kLineCount; ++line) {
        if (lines_[static_cast<std::size_t>(line)]) {
            lines_[static_cast<std::size_t>(line)] = false;
            return line;
        }
    }
    return -1;
}

}  // namespace sampc
