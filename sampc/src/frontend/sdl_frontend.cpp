#include "sampc/frontend/sdl_frontend.hpp"

#include "sampc/cpu/cpu.hpp"
#include "sampc/devices/debug_console.hpp"
#include "sampc/engine/logger.hpp"
#include "sampc/machine/machine.hpp"

#if defined(SAMPC_SDL3)
#include <SDL3/SDL.h>
using RenderRect = SDL_FRect;
#elif defined(SAMPC_SDL2)
#include <SDL2/SDL.h>
using RenderRect = SDL_Rect;
#else
#error "sdl_frontend.cpp must be compiled with SAMPC_SDL3 or SAMPC_SDL2 (see CMakeLists.txt)"
#endif

#include <algorithm>
#include <cctype>
#include <string>
#include <vector>

namespace sampc {
namespace {

// Мини-шрифт 3x5 своего изготовления: чтобы окно Этапа 1 показывало
// настоящий текст (вывод гостя в 0xE9 и статистику CPU), а не цветной фон.
// Буквы строчные рисуются как заглавные — для отладочного экрана норм.
struct Glyph {
    char ch;
    const char* rows[5];
};

const Glyph kGlyphs[] = {
    {'A', {"010", "101", "111", "101", "101"}},
    {'B', {"110", "101", "110", "101", "110"}},
    {'C', {"011", "100", "100", "100", "011"}},
    {'D', {"110", "101", "101", "101", "110"}},
    {'E', {"111", "100", "110", "100", "111"}},
    {'F', {"111", "100", "110", "100", "100"}},
    {'G', {"011", "100", "101", "101", "011"}},
    {'H', {"101", "101", "111", "101", "101"}},
    {'I', {"111", "010", "010", "010", "111"}},
    {'J', {"001", "001", "001", "101", "010"}},
    {'K', {"101", "101", "110", "101", "101"}},
    {'L', {"100", "100", "100", "100", "111"}},
    {'M', {"101", "111", "101", "101", "101"}},
    {'N', {"101", "111", "111", "111", "101"}},
    {'O', {"010", "101", "101", "101", "010"}},
    {'P', {"110", "101", "110", "100", "100"}},
    {'Q', {"010", "101", "101", "010", "001"}},
    {'R', {"110", "101", "110", "101", "101"}},
    {'S', {"011", "100", "010", "001", "110"}},
    {'T', {"111", "010", "010", "010", "010"}},
    {'U', {"101", "101", "101", "101", "111"}},
    {'V', {"101", "101", "101", "101", "010"}},
    {'W', {"101", "101", "101", "111", "111"}},
    {'X', {"101", "101", "010", "101", "101"}},
    {'Y', {"101", "101", "010", "010", "010"}},
    {'Z', {"111", "001", "010", "100", "111"}},
    {'0', {"011", "101", "101", "101", "110"}},
    {'1', {"010", "110", "010", "010", "111"}},
    {'2', {"110", "001", "010", "100", "111"}},
    {'3', {"110", "001", "010", "001", "110"}},
    {'4', {"101", "101", "111", "001", "001"}},
    {'5', {"111", "100", "110", "001", "110"}},
    {'6', {"011", "100", "110", "101", "010"}},
    {'7', {"111", "001", "010", "010", "010"}},
    {'8', {"010", "101", "010", "101", "010"}},
    {'9', {"010", "101", "011", "001", "110"}},
    {' ', {"000", "000", "000", "000", "000"}},
    {'.', {"000", "000", "000", "000", "010"}},
    {',', {"000", "000", "000", "010", "100"}},
    {':', {"000", "010", "000", "010", "000"}},
    {';', {"000", "010", "000", "010", "100"}},
    {'-', {"000", "000", "111", "000", "000"}},
    {'_', {"000", "000", "000", "000", "111"}},
    {'/', {"001", "001", "010", "100", "100"}},
    {'\\', {"100", "100", "010", "001", "001"}},
    {'(', {"001", "010", "010", "010", "001"}},
    {')', {"100", "010", "010", "010", "100"}},
    {'[', {"011", "010", "010", "010", "011"}},
    {']', {"110", "010", "010", "010", "110"}},
    {'+', {"000", "010", "111", "010", "000"}},
    {'=', {"000", "111", "000", "111", "000"}},
    {'*', {"101", "010", "101", "000", "000"}},
    {'%', {"101", "001", "010", "100", "101"}},
    {'#', {"101", "111", "101", "111", "101"}},
    {'@', {"010", "101", "101", "100", "011"}},
    {'!', {"010", "010", "010", "000", "010"}},
    {'?', {"110", "001", "010", "000", "010"}},
    {'\'', {"010", "010", "000", "000", "000"}},
    {'"', {"101", "101", "000", "000", "000"}},
    {'<', {"001", "010", "100", "010", "001"}},
    {'>', {"100", "010", "001", "010", "100"}},
};

const Glyph* glyphFor(char ch) {
    const char upper = static_cast<char>(std::toupper(static_cast<unsigned char>(ch)));
    for (const Glyph& glyph : kGlyphs) {
        if (glyph.ch == upper) {
            return &glyph;
        }
    }
    return nullptr;  // неизвестный символ — пробел
}

void drawText(SDL_Renderer* renderer, const std::string& text, int x, int y, int scale) {
    int cursorX = x;
    for (char ch : text) {
        const Glyph* glyph = glyphFor(ch);
        if (glyph != nullptr) {
            for (int row = 0; row < 5; ++row) {
                for (int col = 0; col < 3; ++col) {
                    if (glyph->rows[row][col] == '1') {
                        RenderRect rect;
                        rect.x = cursorX + col * scale;
                        rect.y = y + row * scale;
                        rect.w = scale;
                        rect.h = scale;
                        SDL_RenderFillRect(renderer, &rect);
                    }
                }
            }
        }
        cursorX += 4 * scale;
    }
}

std::vector<std::string> splitLines(const std::string& text) {
    std::vector<std::string> lines;
    std::string current;
    for (char ch : text) {
        if (ch == '\n') {
            lines.push_back(current);
            current.clear();
        } else if (ch != '\r') {
            current.push_back(ch);
        }
    }
    if (!current.empty()) {
        lines.push_back(current);
    }
    return lines;
}

const char* stateName(Cpu::State state) {
    switch (state) {
        case Cpu::State::Running: return "RUNNING";
        case Cpu::State::Halted: return "HALTED";
        case Cpu::State::Faulted: return "FAULTED";
    }
    return "?";
}

}  // namespace

SdlFrontend::SdlFrontend(std::uint32_t width, std::uint32_t height)
    : width_(width), height_(height) {}

SdlFrontend::~SdlFrontend() {
    shutdown();
}

bool SdlFrontend::init() {
#if defined(SAMPC_SDL3)
    if (!SDL_Init(SDL_INIT_VIDEO)) {
        Logger::error(std::string("SDL_Init failed: ") + SDL_GetError());
        return false;
    }
    window_ = SDL_CreateWindow("SamPC - svoj emulyator PK", static_cast<int>(width_),
                               static_cast<int>(height_), SDL_WINDOW_RESIZABLE);
#else
    if (SDL_Init(SDL_INIT_VIDEO) != 0) {
        Logger::error(std::string("SDL_Init failed: ") + SDL_GetError());
        return false;
    }
    window_ = SDL_CreateWindow("SamPC - svoj emulyator PK", SDL_WINDOWPOS_CENTERED,
                               SDL_WINDOWPOS_CENTERED, static_cast<int>(width_),
                               static_cast<int>(height_), SDL_WINDOW_RESIZABLE);
#endif
    if (window_ == nullptr) {
        Logger::error(std::string("SDL_CreateWindow failed: ") + SDL_GetError());
        SDL_Quit();
        return false;
    }

#if defined(SAMPC_SDL3)
    renderer_ = SDL_CreateRenderer(static_cast<SDL_Window*>(window_), nullptr);
#else
    renderer_ = SDL_CreateRenderer(static_cast<SDL_Window*>(window_), -1, 0);
#endif
    if (renderer_ == nullptr) {
        Logger::error(std::string("SDL_CreateRenderer failed: ") + SDL_GetError());
        shutdown();
        return false;
    }

    initialized_ = true;
    Logger::info("SDL window ready (" + std::to_string(width_) + "x" + std::to_string(height_) +
                 "), Esc/Q or close window to exit");
    return true;
}

bool SdlFrontend::poll() {
    SDL_Event event;
    while (SDL_PollEvent(&event)) {
#if defined(SAMPC_SDL3)
        if (event.type == SDL_EVENT_QUIT) {
            quitRequested_ = true;
        } else if (event.type == SDL_EVENT_KEY_DOWN &&
                   (event.key.key == SDLK_ESCAPE || event.key.key == SDLK_Q)) {
            quitRequested_ = true;
        } else if (event.type == SDL_EVENT_WINDOW_RESIZED) {
            width_ = static_cast<std::uint32_t>(event.window.data1);
            height_ = static_cast<std::uint32_t>(event.window.data2);
        }
#else
        if (event.type == SDL_QUIT) {
            quitRequested_ = true;
        } else if (event.type == SDL_KEYDOWN &&
                   (event.key.keysym.sym == SDLK_ESCAPE || event.key.keysym.sym == SDLK_q)) {
            quitRequested_ = true;
        } else if (event.type == SDL_WINDOWEVENT &&
                   event.window.event == SDL_WINDOWEVENT_RESIZED) {
            width_ = static_cast<std::uint32_t>(event.window.data1);
            height_ = static_cast<std::uint32_t>(event.window.data2);
        }
#endif
    }
    return !quitRequested_;
}

void SdlFrontend::present(const Machine& machine, std::uint64_t frame) {
    if (renderer_ == nullptr || width_ == 0 || height_ == 0) {
        return;
    }
    auto* renderer = static_cast<SDL_Renderer*>(renderer_);
    const Cpu& cpu = machine.cpu();

    std::vector<std::string> lines;
    lines.push_back("SAMPC ENGINE - STAGE1 HOST");
    lines.push_back("FRAME " + std::to_string(frame) +
                    " INSTR " + std::to_string(cpu.instructionsExecuted()) +
                    " CYCLES " + std::to_string(cpu.cyclesExecuted()));
    lines.push_back(std::string("CPU ") + stateName(cpu.state()) +
                    " RAM " + std::to_string(machine.config().ramSizeMb) + " MB");
    lines.push_back("GUEST DEBUG PORT 0XE9:");
    std::vector<std::string> guestLines = splitLines(machine.debugConsole().output());
    const std::size_t firstShown = guestLines.size() > 22 ? guestLines.size() - 22 : 0;
    for (std::size_t i = firstShown; i < guestLines.size(); ++i) {
        lines.push_back(guestLines[i]);
    }

    std::size_t maxLen = 32;
    for (const std::string& line : lines) {
        maxLen = std::max(maxLen, line.size());
    }
    int scale = 1;
    if (width_ > 0) {
        scale = std::max(scale, static_cast<int>(width_) / static_cast<int>((maxLen + 1) * 4));
    }
    if (height_ > 0) {
        scale = std::max(scale, static_cast<int>(height_) / static_cast<int>((lines.size() + 1) * 6));
    }
    scale = std::min(scale, 4);

    SDL_SetRenderDrawColor(renderer, 18, 20, 24, 255);
    SDL_RenderClear(renderer);
    SDL_SetRenderDrawColor(renderer, 225, 230, 235, 255);
    int y = 10;
    for (const std::string& line : lines) {
        drawText(renderer, line, 10, y, scale);
        y += 6 * scale;
    }
    SDL_RenderPresent(renderer);
}

void SdlFrontend::shutdown() {
    if (renderer_ != nullptr) {
        SDL_DestroyRenderer(static_cast<SDL_Renderer*>(renderer_));
        renderer_ = nullptr;
    }
    if (window_ != nullptr) {
        SDL_DestroyWindow(static_cast<SDL_Window*>(window_));
        window_ = nullptr;
    }
    if (initialized_) {
        SDL_Quit();
        initialized_ = false;
    }
}

}  // namespace sampc
