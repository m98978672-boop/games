#include "sampc/engine/config.hpp"

#include "sampc/engine/logger.hpp"

#include <fstream>
#include <string>
#include <vector>

namespace sampc {
namespace {

std::string trim(const std::string& s) {
    const auto first = s.find_first_not_of(" \t\r\n");
    if (first == std::string::npos) {
        return {};
    }
    const auto last = s.find_last_not_of(" \t\r\n");
    return s.substr(first, last - first + 1);
}

// Отрезает комментарий # вне строки в кавычках.
std::string stripComment(const std::string& line) {
    bool inQuotes = false;
    for (std::size_t i = 0; i < line.size(); ++i) {
        const char c = line[i];
        if (c == '\\' && inQuotes && i + 1 < line.size()) {
            ++i;
            continue;
        }
        if (c == '"') {
            inQuotes = !inQuotes;
        } else if (c == '#' && !inQuotes) {
            return line.substr(0, i);
        }
    }
    return line;
}

enum class ValueKind { Integer, Boolean, String, Bare };

struct Value {
    ValueKind kind = ValueKind::Bare;
    long long integer = 0;
    bool boolean = false;
    std::string text;
};

bool parseIntegerToken(const std::string& raw, long long& out) {
    std::string digits;
    digits.reserve(raw.size());
    for (char c : raw) {
        if (c != '_') {
            digits.push_back(c);
        }
    }
    if (digits.empty()) {
        return false;
    }
    try {
        std::size_t used = 0;
        out = std::stoll(digits, &used);
        return used == digits.size();
    } catch (...) {
        return false;
    }
}

bool parseValue(const std::string& rawIn, Value& out, std::string& error) {
    const std::string raw = trim(rawIn);
    if (raw.empty()) {
        error = "empty value";
        return false;
    }
    if (raw.front() == '"') {
        if (raw.size() < 2 || raw.back() != '"') {
            error = "unterminated string";
            return false;
        }
        std::string text;
        for (std::size_t i = 1; i + 1 < raw.size(); ++i) {
            const char c = raw[i];
            if (c == '\\' && i + 1 < raw.size() - 1 + 1 && i + 1 < raw.size()) {
                const char next = raw[i + 1];
                if (next == 'n') text.push_back('\n');
                else if (next == 't') text.push_back('\t');
                else text.push_back(next);  // \" \\ и остальные — как есть
                ++i;
            } else {
                text.push_back(c);
            }
        }
        out.kind = ValueKind::String;
        out.text = text;
        return true;
    }
    if (raw == "true" || raw == "false") {
        out.kind = ValueKind::Boolean;
        out.boolean = (raw == "true");
        return true;
    }
    long long number = 0;
    if (parseIntegerToken(raw, number)) {
        out.kind = ValueKind::Integer;
        out.integer = number;
        return true;
    }
    out.kind = ValueKind::Bare;
    out.text = raw;
    return true;
}

bool assignUint(std::uint32_t& target, const Value& value, const std::string& key,
                int lineNo, std::string& error) {
    if (value.kind != ValueKind::Integer) {
        error = "line " + std::to_string(lineNo) + ": '" + key + "' must be an integer";
        return false;
    }
    if (value.integer < 0 || value.integer > 0xFFFFFFFFLL) {
        error = "line " + std::to_string(lineNo) + ": '" + key + "' out of range";
        return false;
    }
    target = static_cast<std::uint32_t>(value.integer);
    return true;
}

}  // namespace

bool Config::loadFromFile(const std::string& path, std::string& error) {
    std::ifstream in(path);
    if (!in) {
        error = "cannot open config file: " + path;
        return false;
    }

    std::string section;
    std::string line;
    int lineNo = 0;
    while (std::getline(in, line)) {
        ++lineNo;
        const std::string text = trim(stripComment(line));
        if (text.empty()) {
            continue;
        }
        if (text.front() == '[') {
            if (text.size() < 3 || text.back() != ']') {
                error = "line " + std::to_string(lineNo) + ": bad section header";
                return false;
            }
            section = trim(text.substr(1, text.size() - 2));
            continue;
        }
        const auto eq = text.find('=');
        if (eq == std::string::npos) {
            error = "line " + std::to_string(lineNo) + ": expected key = value";
            return false;
        }
        const std::string key = trim(text.substr(0, eq));
        Value value;
        if (!parseValue(text.substr(eq + 1), value, error)) {
            error = "line " + std::to_string(lineNo) + ": " + error;
            return false;
        }

        const std::string where = section.empty() ? key : section + "." + key;
        bool known = true;
        if (key == "ram_mb") {
            if (!assignUint(ramSizeMb, value, key, lineNo, error)) return false;
        } else if (key == "window_width") {
            if (!assignUint(windowWidth, value, key, lineNo, error)) return false;
        } else if (key == "window_height") {
            if (!assignUint(windowHeight, value, key, lineNo, error)) return false;
        } else if (key == "cycles_per_frame") {
            if (!assignUint(cyclesPerFrame, value, key, lineNo, error)) return false;
        } else if (key == "max_frames") {
            if (!assignUint(maxFrames, value, key, lineNo, error)) return false;
        } else if (key == "headless") {
            if (value.kind != ValueKind::Boolean) {
                error = "line " + std::to_string(lineNo) + ": 'headless' must be true or false";
                return false;
            }
            headless = value.boolean;
        } else if (key == "disk_image" || key == "cd_image") {
            if (value.kind != ValueKind::String && value.kind != ValueKind::Bare) {
                error = "line " + std::to_string(lineNo) + ": '" + key + "' must be a string";
                return false;
            }
            if (key == "disk_image") diskImage = value.text;
            else cdImage = value.text;
        } else if (key == "disk_readonly") {
            if (value.kind != ValueKind::Boolean) {
                error = "line " + std::to_string(lineNo) + ": 'disk_readonly' must be true or false";
                return false;
            }
            diskReadonly = value.boolean;
        } else if (key == "log_file") {
            if (value.kind != ValueKind::String && value.kind != ValueKind::Bare) {
                error = "line " + std::to_string(lineNo) + ": 'log_file' must be a string";
                return false;
            }
            logFile = value.text;
        } else {
            known = false;
        }
        if (!known) {
            Logger::warn("config line " + std::to_string(lineNo) + ": unknown key '" + where + "' ignored");
        }
    }

    const auto invalid = [&](const char* message) {
        error = std::string("invalid config: ") + message;
        return false;
    };
    if (ramSizeMb == 0 || ramSizeMb > 65536) return invalid("ram_mb must be in 1..65536");
    if (windowWidth == 0 || windowWidth > 16384) return invalid("window_width must be in 1..16384");
    if (windowHeight == 0 || windowHeight > 16384) return invalid("window_height must be in 1..16384");
    if (cyclesPerFrame == 0) return invalid("cycles_per_frame must be > 0");
    return true;
}

}  // namespace sampc
