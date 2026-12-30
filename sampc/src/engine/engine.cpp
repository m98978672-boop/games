#include "sampc/engine/engine.hpp"

#include "sampc/engine/logger.hpp"

#include <chrono>
#include <string>
#include <thread>

namespace sampc {

Engine::Engine(Config config,
               std::unique_ptr<Machine> machine,
               std::unique_ptr<IFrontend> frontend)
    : config_(config),
      machine_(std::move(machine)),
      frontend_(std::move(frontend)) {}

int Engine::run() {
    if (!frontend_->init()) {
        Logger::error(std::string("frontend '") + std::string(frontend_->name()) + "' failed to init");
        return 1;
    }

    machine_->reset();
    Logger::info("SamPC engine started (frontend: " + std::string(frontend_->name()) +
                 ", ram_mb=" + std::to_string(config_.ramSizeMb) +
                 ", cycles_per_frame=" + std::to_string(config_.cyclesPerFrame) + ")");

    // В бесконечном режиме держим примерно 60 кадров в секунду, чтобы
    // хост не крутил цикл вхолостую. В конечном (headless) — без задержек.
    constexpr auto kFrameBudget = std::chrono::milliseconds(16);

    std::uint64_t frame = 0;
    while (true) {
        const auto frameStart = std::chrono::steady_clock::now();

        if (!frontend_->poll()) {
            Logger::debug("frontend requested exit");
            break;
        }
        machine_->tick(config_.cyclesPerFrame);
        ++frame;
        frontend_->present(*machine_, frame);

        if (config_.maxFrames != 0) {
            if (frame >= config_.maxFrames) {
                break;
            }
        } else {
            const auto elapsed = std::chrono::steady_clock::now() - frameStart;
            if (elapsed < kFrameBudget) {
                std::this_thread::sleep_for(kFrameBudget - elapsed);
            }
        }
    }

    frontend_->shutdown();
    Logger::info("SamPC engine finished: frames=" + std::to_string(frame) +
                 " cpu_instructions=" + std::to_string(machine_->cpu().instructionsExecuted()) +
                 " cpu_cycles=" + std::to_string(machine_->cpu().cyclesExecuted()));
    return 0;
}

}  // namespace sampc
