#include "sampc/engine/logger.hpp"

#include <iostream>
#include <string>

namespace sampc {

std::ofstream Logger::s_logFile;

const char* Logger::name(LogLevel level) {
    switch (level) {
        case LogLevel::Debug: return "DEBUG";
        case LogLevel::Info: return "INFO";
        case LogLevel::Warn: return "WARN";
        case LogLevel::Error: return "ERROR";
    }
    return "?";
}

bool Logger::setLogFile(const std::string& path) {
    closeLogFile();
    if (path.empty()) {
        return true;
    }
    s_logFile.open(path, std::ios::out | std::ios::trunc);
    return s_logFile.good();
}

void Logger::closeLogFile() {
    if (s_logFile.is_open()) {
        s_logFile.close();
    }
}

void Logger::log(LogLevel level, std::string_view message) {
    if (level < s_minLevel) {
        return;
    }
    const std::string line = "[" + std::string(name(level)) + "] " + std::string(message) + "\n";
    std::ostream& out = (level == LogLevel::Error) ? std::cerr : std::cout;
    out << line;
    if (s_logFile.is_open()) {
        s_logFile << line;
        s_logFile.flush();
    }
}

}  // namespace sampc
