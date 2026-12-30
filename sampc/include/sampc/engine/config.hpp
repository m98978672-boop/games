#pragma once

#include <cstdint>
#include <string>

namespace sampc {

// Конфигурация виртуальной машины и хоста. Файл — TOML-подмножество:
// секции [machine] [display] [engine], ключи key = value,
// значения: целые, true/false, строки в двойных кавычках, комментарии #.
//
// [machine]
// ram_mb = 16
// headless = false
// disk_image = "disk.raw"     # RAW-образ жёсткого диска (primary master)
// cd_image = "install.iso"    # ISO CD-ROM (secondary master)
// disk_readonly = false
// [display]
// window_width = 960
// window_height = 540
// [engine]
// cycles_per_frame = 1000000
// max_frames = 0            # 0 = без ограничения
// log_file = "sampc.log"    # "" = только консоль
struct Config {
    std::uint32_t ramSizeMb = 16;
    bool headless = false;
    std::uint32_t windowWidth = 960;
    std::uint32_t windowHeight = 540;
    std::uint32_t cyclesPerFrame = 1000000;
    std::uint32_t maxFrames = 0;  // 0 = без ограничения (до закрытия окна)
    std::string logFile;
    std::string diskImage;   // путь к RAW-образу HDD, пусто = диск не подключён
    std::string cdImage;     // путь к ISO-образу CD, пусто = CD не подключён
    bool diskReadonly = false;

    // Читает конфиг в эту структуру. Возвращает false и заполняет error
    // (с номером строки) при ошибке формата или недопустимых значениях.
    // Неизвестные ключи не ошибка: пишется предупреждение в лог.
    bool loadFromFile(const std::string& path, std::string& error);
};

}  // namespace sampc
