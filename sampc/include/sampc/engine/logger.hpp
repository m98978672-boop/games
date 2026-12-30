#pragma once

#include <fstream>
#include <string>
#include <string_view>

namespace sampc {

enum class LogLevel { Debug, Info, Warn, Error };

// Логгер ядра: синхронно пишет в консоль и, если задан файл, в файл.
// Формат строки: [LEVEL] сообщение. Ошибки идут в cerr, остальное в cout.
class Logger {
public:
    static void setMinLevel(LogLevel level) { s_minLevel = level; }
    static LogLevel minLevel() { return s_minLevel; }

    // Открывает файл лога (перезаписывает). Пустой путь — только консоль.
    // Возвращает false, если файл открыть не удалось.
    static bool setLogFile(const std::string& path);
    static void closeLogFile();

    static void log(LogLevel level, std::string_view message);
    static void debug(std::string_view message) { log(LogLevel::Debug, message); }
    static void info(std::string_view message) { log(LogLevel::Info, message); }
    static void warn(std::string_view message) { log(LogLevel::Warn, message); }
    static void error(std::string_view message) { log(LogLevel::Error, message); }

private:
    static const char* name(LogLevel level);
    static inline LogLevel s_minLevel = LogLevel::Debug;
    static std::ofstream s_logFile;
};

}  // namespace sampc
