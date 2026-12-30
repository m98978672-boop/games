#pragma once

#include "sampc/frontend/frontend.hpp"

#include <cstdint>

namespace sampc {

// SDL-окно хоста. Заголовок намеренно не тянет <SDL.h>:
// заголовки SDL подключены только в .cpp, ядро от SDL не зависит.
// Компилируется только если при сборке найден SDL3 или SDL2.
class SdlFrontend final : public IFrontend {
public:
    SdlFrontend(std::uint32_t width, std::uint32_t height);
    ~SdlFrontend() override;

    SdlFrontend(const SdlFrontend&) = delete;
    SdlFrontend& operator=(const SdlFrontend&) = delete;

    bool init() override;
    bool poll() override;
    void present(const Machine& machine, std::uint64_t frame) override;
    void shutdown() override;
    std::string_view name() const noexcept override { return "sdl"; }

private:
    std::uint32_t width_;
    std::uint32_t height_;
    void* window_ = nullptr;    // SDL_Window*
    void* renderer_ = nullptr;  // SDL_Renderer*
    bool initialized_ = false;
    bool quitRequested_ = false;
};

}  // namespace sampc
