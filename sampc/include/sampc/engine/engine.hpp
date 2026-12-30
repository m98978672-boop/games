#pragma once

#include "sampc/engine/config.hpp"
#include "sampc/machine/machine.hpp"
#include "sampc/frontend/frontend.hpp"

#include <memory>

namespace sampc {

// Главный цикл хоста: frontend.poll -> machine.tick -> frontend.present.
// Движок тонкий специально: вся эмуляция живёт в Machine и CPU.
class Engine {
public:
    Engine(Config config,
           std::unique_ptr<Machine> machine,
           std::unique_ptr<IFrontend> frontend);

    // Возвращает 0 при штатном завершении, 1 при ошибке инициализации.
    int run();

private:
    Config config_;
    std::unique_ptr<Machine> machine_;
    std::unique_ptr<IFrontend> frontend_;
};

}  // namespace sampc
