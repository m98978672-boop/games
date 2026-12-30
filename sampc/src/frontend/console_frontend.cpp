#include "sampc/frontend/frontend.hpp"

#include "sampc/cpu/cpu.hpp"
#include "sampc/engine/logger.hpp"
#include "sampc/machine/machine.hpp"

#include <string>

namespace sampc {

bool ConsoleFrontend::init() {
    Logger::info("console frontend ready");
    return true;
}

void ConsoleFrontend::present(const Machine& machine, std::uint64_t frame) {
    if (frame % reportEveryFrames_ == 0) {
        Logger::info("frame=" + std::to_string(frame) +
                     " cpu_instructions=" + std::to_string(machine.cpu().instructionsExecuted()) +
                     " cpu_cycles=" + std::to_string(machine.cpu().cyclesExecuted()));
    }
}

}  // namespace sampc
