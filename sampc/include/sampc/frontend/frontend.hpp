#pragma once

#include <cstdint>
#include <string_view>

namespace sampc {

class Machine;

// Хостовая сторона: окно/консоль, ввод пользователя, вывод кадра.
// Frontend ничего не знает про эмуляцию, машина — ничего про окно.
class IFrontend {
public:
    virtual ~IFrontend() = default;

    virtual bool init() = 0;
    // Обрабатывает хостовые события. false = пользователь попросил выход.
    virtual bool poll() = 0;
    // Показывает состояние машины после тика. frame начинается с 1.
    virtual void present(const Machine& machine, std::uint64_t frame) = 0;
    virtual void shutdown() = 0;
    virtual std::string_view name() const noexcept = 0;
};

// Консольный frontend: работает везде, включая headless-тесты и CI.
class ConsoleFrontend final : public IFrontend {
public:
    explicit ConsoleFrontend(std::uint64_t reportEveryFrames = 60)
        : reportEveryFrames_(reportEveryFrames == 0 ? 1 : reportEveryFrames) {}

    bool init() override;
    bool poll() override { return true; }
    void present(const Machine& machine, std::uint64_t frame) override;
    void shutdown() override {}
    std::string_view name() const noexcept override { return "console"; }

private:
    std::uint64_t reportEveryFrames_;
};

}  // namespace sampc
