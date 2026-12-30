#include "sampc/engine/config.hpp"
#include "sampc/engine/engine.hpp"
#include "sampc/engine/logger.hpp"
#include "sampc/frontend/frontend.hpp"
#include "sampc/machine/machine.hpp"

#ifdef SAMPC_WITH_SDL
#include "sampc/frontend/sdl_frontend.hpp"
#endif

#include <cstdint>
#include <iostream>
#include <memory>
#include <string>
#include <vector>

namespace {

struct CliOptions {
    bool headless = false;
    bool windowed = false;
    bool help = false;
    bool hasFrames = false;
    std::uint32_t frames = 0;
    bool hasDisk = false;
    bool hasCd = false;
    bool diskReadonly = false;
    std::string diskPath;
    std::string cdPath;
    bool hasLogFile = false;
    std::string configPath;
    std::string logFile;
};

void printUsage(const char* argv0) {
    std::cout
        << "SamPC - svoj emulyator PK\n"
        << "Usage: " << argv0 << " [options]\n"
        << "  --headless          console frontend, exit after --frames\n"
        << "  --frames N          stop after N frames (headless default: 60)\n"
        << "  --windowed          SDL window frontend (default without --headless)\n"
        << "  --config PATH       TOML config file ([machine]/[display]/[engine])\n"
        << "  --log-file PATH     also write the log to this file\n"
        << "  --disk PATH         RAW hard disk image (primary master)\n"
        << "  --disk-readonly     open the hard disk read-only\n"
        << "  --cd PATH           ISO9660 CD image (secondary master)\n"
        << "  --help              this text\n";
}

bool parseUintArg(const std::string& text, std::uint32_t& out) {
    try {
        std::size_t used = 0;
        const unsigned long value = std::stoul(text, &used);
        if (used != text.size()) {
            return false;
        }
        out = static_cast<std::uint32_t>(value);
        return true;
    } catch (...) {
        return false;
    }
}

}  // namespace

int main(int argc, char** argv) {
    CliOptions cli;
    const std::vector<std::string> args(argv + 1, argv + argc);

    for (std::size_t i = 0; i < args.size(); ++i) {
        const std::string& arg = args[i];
        auto takeValue = [&](const char* optName, std::string& value) -> bool {
            const std::string prefix = std::string(optName) + "=";
            if (arg.rfind(prefix, 0) == 0) {
                value = arg.substr(prefix.size());
                return true;
            }
            if (arg == optName && i + 1 < args.size()) {
                value = args[++i];
                return true;
            }
            return false;
        };

        std::string value;
        if (arg == "--help" || arg == "-h") {
            cli.help = true;
        } else if (arg == "--headless") {
            cli.headless = true;
        } else if (arg == "--windowed") {
            cli.windowed = true;
        } else if (takeValue("--frames", value)) {
            if (!parseUintArg(value, cli.frames)) {
                std::cerr << "bad --frames value: " << value << '\n';
                return 2;
            }
            cli.hasFrames = true;
        } else if (takeValue("--config", value)) {
            cli.configPath = value;
        } else if (arg == "--disk-readonly") {
            cli.diskReadonly = true;
        } else if (takeValue("--disk", value)) {
            cli.diskPath = value;
            cli.hasDisk = true;
        } else if (takeValue("--cd", value)) {
            cli.cdPath = value;
            cli.hasCd = true;
        } else if (takeValue("--log-file", value)) {
            cli.logFile = value;
            cli.hasLogFile = true;
        } else {
            std::cerr << "unknown option: " << arg << '\n';
            printUsage(argv[0]);
            return 2;
        }
    }

    if (cli.help) {
        printUsage(argv[0]);
        return 0;
    }

    sampc::Config config;
    if (!cli.configPath.empty()) {
        std::string error;
        if (!config.loadFromFile(cli.configPath, error)) {
            std::cerr << "config error: " << error << '\n';
            return 2;
        }
    }
    if (cli.hasFrames) {
        config.maxFrames = cli.frames;
    }
    if (cli.hasLogFile) {
        config.logFile = cli.logFile;
    }
    if (cli.hasDisk) {
        config.diskImage = cli.diskPath;
    }
    if (cli.hasCd) {
        config.cdImage = cli.cdPath;
    }
    if (cli.diskReadonly) {
        config.diskReadonly = true;
    }
    // Приоритет: явный --windowed > headless из конфига > --headless CLI.
    if (!cli.windowed && config.headless) {
        cli.headless = true;
    }
    if (cli.headless && config.maxFrames == 0) {
        config.maxFrames = 60;
    }

    if (!config.logFile.empty() && !sampc::Logger::setLogFile(config.logFile)) {
        std::cerr << "cannot open log file: " << config.logFile << '\n';
        return 2;
    }

    int result = 1;
    try {
        auto machine = std::make_unique<sampc::Machine>(config);

        std::unique_ptr<sampc::IFrontend> frontend;
#ifdef SAMPC_WITH_SDL
        if (cli.headless) {
            frontend = std::make_unique<sampc::ConsoleFrontend>();
        } else {
            frontend = std::make_unique<sampc::SdlFrontend>(config.windowWidth, config.windowHeight);
        }
#else
        if (!cli.headless) {
            sampc::Logger::warn("SDL frontend is not compiled in (build with CMake + SDL3); using console");
            if (config.maxFrames == 0) {
                config.maxFrames = 60;
            }
        }
        frontend = std::make_unique<sampc::ConsoleFrontend>();
#endif

        sampc::Engine engine(config, std::move(machine), std::move(frontend));
        result = engine.run();
    } catch (const std::exception& e) {
        sampc::Logger::error(std::string("fatal: ") + e.what());
        result = 1;
    }

    sampc::Logger::closeLogFile();
    return result;
}
