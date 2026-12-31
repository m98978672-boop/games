/*
 * YouTube Studio — установщик (Setup.exe).
 *
 * Что делает при двойном клике (окна консоли нет вообще — подсистема GUI):
 *   1) достаёт из себя zip со студией (он дописан в конец файла, см. make_setup.py);
 *   2) распаковывает его в %LOCALAPPDATA%\Programs\YouTubeStudio (данные data/ не трогает);
 *   3) запускает start.ps1 — тот показывает окно, ставит Python при необходимости
 *      и открывает окно установки студии.
 *
 * Сборка (Linux, тулчейн zig из PyPI):
 *   python -m ziglang cc -target x86_64-windows-gnu -O2 -Wl,--subsystem,windows \
 *          -o youtube-studio/setup_stub.exe youtube-studio/setup_stub.c
 * затем: python youtube-studio/make_setup.py --stub youtube-studio/setup_stub.exe
 *
 * Формат файла: [exe][zip][ trailer: uint64 off, uint64 size, char magic[8] ]
 */

#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <shlobj.h>
#include <stdio.h>
#include <wchar.h>

#pragma pack(push, 1)
typedef struct {
    unsigned long long off;
    unsigned long long size;
    char magic[8];
} Trailer;
#pragma pack(pop)

static const char MAGIC[8] = {'Y', 'S', 'P', 'A', 'Y', '0', '0', '1'};

#define TITLE (const wchar_t *)u"YouTube Studio — установка"

static void error_box(const wchar_t *text) {
    MessageBoxW(NULL, text, TITLE, MB_OK | MB_ICONERROR);
}

static void log_line(const wchar_t *line) {
    wchar_t path[MAX_PATH];
    DWORD n = GetTempPathW(MAX_PATH, path);
    if (n == 0 || n >= MAX_PATH) return;
    wcscat(path, L"youtube-studio-setup.log");
    FILE *f = _wfopen(path, L"a, ccs=UTF-8");
    if (!f) return;
    fputws(line, f);
    fputws(L"\n", f);
    fclose(f);
}

/* Путь к самому exe */
static void exe_path(wchar_t *out, DWORD cap) {
    DWORD n = GetModuleFileNameW(NULL, out, cap);
    if (n == 0 || n >= cap) out[0] = 0;
}

/* Читает trailer в конце файла */
static int read_trailer(FILE *f, Trailer *t) {
    if (fseek(f, 0, SEEK_END) != 0) return 0;
    long size = ftell(f);
    if (size < (long)sizeof(Trailer)) return 0;
    if (fseek(f, size - (long)sizeof(Trailer), SEEK_SET) != 0) return 0;
    if (fread(t, 1, sizeof(Trailer), f) != sizeof(Trailer)) return 0;
    if (memcmp(t->magic, MAGIC, 8) != 0) return 0;
    if (t->off == 0 || t->size == 0) return 0;
    if (t->off + t->size + (unsigned long long)sizeof(Trailer) != (unsigned long long)size) return 0;
    return 1;
}

/* Достаёт вложенный zip во временный файл */
static int write_payload(const wchar_t *zip_path, unsigned long long off, unsigned long long size) {
    wchar_t self[MAX_PATH];
    exe_path(self, MAX_PATH);
    if (!self[0]) return 0;
    FILE *in = _wfopen(self, L"rb");
    if (!in) return 0;
    if (fseek(in, (long)off, SEEK_SET) != 0) { fclose(in); return 0; }
    FILE *out = _wfopen(zip_path, L"wb");
    if (!out) { fclose(in); return 0; }
    unsigned char buf[65536];
    unsigned long long left = size;
    int ok = 1;
    while (left > 0) {
        size_t want = (left > sizeof(buf)) ? sizeof(buf) : (size_t)left;
        if (fread(buf, 1, want, in) != want) { ok = 0; break; }
        if (fwrite(buf, 1, want, out) != want) { ok = 0; break; }
        left -= want;
    }
    fclose(out);
    fclose(in);
    if (!ok) DeleteFileW(zip_path);
    return ok;
}

/* Запускает процесс без окна и ждёт его. cmd — изменяемый буфер. */
static int run_hidden(wchar_t *cmd, DWORD timeout_ms) {
    STARTUPINFOW si;
    PROCESS_INFORMATION pi;
    ZeroMemory(&si, sizeof(si));
    si.cb = sizeof(si);
    ZeroMemory(&pi, sizeof(pi));
    if (!CreateProcessW(NULL, cmd, NULL, NULL, FALSE, CREATE_NO_WINDOW, NULL, NULL, &si, &pi)) return -1;
    DWORD wr = WaitForSingleObject(pi.hProcess, timeout_ms ? timeout_ms : INFINITE);
    DWORD code = 1;
    if (wr == WAIT_OBJECT_0) GetExitCodeProcess(pi.hProcess, &code);
    CloseHandle(pi.hProcess);
    CloseHandle(pi.hThread);
    return (wr == WAIT_OBJECT_0) ? (int)code : 0;
}

/* Распаковка zip: сначала tar.exe (есть в Windows 10 1803+), иначе PowerShell Expand-Archive */
static int extract_zip(const wchar_t *zip_path, const wchar_t *dir) {
    wchar_t tar[MAX_PATH];
    wchar_t cmd[2048];
    int rc;
    if (SearchPathW(NULL, L"tar.exe", NULL, MAX_PATH, tar, NULL) > 0) {
        _snwprintf(cmd, 2047, L"\"%s\" -xf \"%s\" -C \"%s\"", tar, zip_path, dir);
        cmd[2047] = 0;
        log_line(cmd);
        rc = run_hidden(cmd, 120000);
    } else {
        _snwprintf(cmd, 2047, L"powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -Command "
                            L"Expand-Archive -LiteralPath \"%s\" -DestinationPath \"%s\" -Force",
                   zip_path, dir);
        cmd[2047] = 0;
        log_line(cmd);
        rc = run_hidden(cmd, 300000);
    }
    wchar_t msg[256];
    _snwprintf(msg, 255, L"распаковщик вернул код %d", rc);
    msg[255] = 0;
    log_line(msg);
    return rc;
}

static int file_exists(const wchar_t *path) {
    DWORD a = GetFileAttributesW(path);
    return a != INVALID_FILE_ATTRIBUTES && !(a & FILE_ATTRIBUTE_DIRECTORY);
}

/* Ищет start.ps1 рядом с папкой установки: в её корне, в папке YouTube-Studio/
   или в любой подпапке верхнего уровня (на случай другого имени папки). */
static int find_start_ps1(wchar_t *out, size_t cap, const wchar_t *dir) {
    wchar_t cand[MAX_PATH];
    _snwprintf(cand, MAX_PATH - 1, L"%s\\start.ps1", dir);
    cand[MAX_PATH - 1] = 0;
    if (file_exists(cand)) { wcsncpy(out, cand, cap - 1); out[cap - 1] = 0; return 1; }

    _snwprintf(cand, MAX_PATH - 1, L"%s\\YouTube-Studio\\start.ps1", dir);
    cand[MAX_PATH - 1] = 0;
    if (file_exists(cand)) { wcsncpy(out, cand, cap - 1); out[cap - 1] = 0; return 1; }

    wchar_t pattern[MAX_PATH];
    _snwprintf(pattern, MAX_PATH - 1, L"%s\\*\\start.ps1", dir);
    pattern[MAX_PATH - 1] = 0;
    WIN32_FIND_DATAW fd;
    HANDLE h = FindFirstFileW(pattern, &fd);
    if (h != INVALID_HANDLE_VALUE) {
        _snwprintf(cand, MAX_PATH - 1, L"%s\\%s\\start.ps1", dir, fd.cFileName);
        cand[MAX_PATH - 1] = 0;
        FindClose(h);
        if (file_exists(cand)) { wcsncpy(out, cand, cap - 1); out[cap - 1] = 0; return 1; }
    }
    out[0] = 0;
    return 0;
}

int WINAPI WinMain(HINSTANCE h, HINSTANCE p, LPSTR cmdline, int show) {
    (void)h; (void)p; (void)cmdline; (void)show;
    wchar_t self[MAX_PATH];
    wchar_t dir[MAX_PATH];
    wchar_t zip_path[MAX_PATH];
    wchar_t start_ps1[MAX_PATH];
    wchar_t cmd[2048];

    exe_path(self, MAX_PATH);
    if (!self[0]) { error_box((const wchar_t *)u"Не удалось определить путь к установщику."); return 1; }

    FILE *f = _wfopen(self, L"rb");
    if (!f) { error_box((const wchar_t *)u"Не удалось открыть файл установщика."); return 1; }
    Trailer t;
    int ok_trailer = read_trailer(f, &t);
    fclose(f);
    if (!ok_trailer) {
        error_box((const wchar_t *)u"Файл повреждён: внутри нет данных программы. Скачайте установщик заново.");
        return 1;
    }

    /* %LOCALAPPDATA%\Programs\YouTubeStudio */
    if (SHGetFolderPathW(NULL, CSIDL_LOCAL_APPDATA, NULL, 0, dir) != S_OK) {
        error_box((const wchar_t *)u"Не удалось найти папку LOCALAPPDATA.");
        return 1;
    }
    wcscat(dir, L"\\Programs\\YouTubeStudio");
    SHCreateDirectoryExW(NULL, dir, NULL);

    wchar_t temp[MAX_PATH];
    if (GetTempPathW(MAX_PATH, temp) == 0) { error_box((const wchar_t *)u"Нет временной папки."); return 1; }
    _snwprintf(zip_path, MAX_PATH - 1, L"%syoutube-studio-payload.zip", temp);
    zip_path[MAX_PATH - 1] = 0;

    if (!write_payload(zip_path, t.off, t.size)) {
        error_box((const wchar_t *)u"Не удалось достать данные программы из установщика.");
        return 1;
    }

    int rc = extract_zip(zip_path, dir);
    DeleteFileW(zip_path);

    /* start.ps1 может лежать и в корне папки установки, и в подпапке YouTube-Studio/
       (если внутрь установщика попал архив с верхней папкой) — ищем оба варианта */
    int found = find_start_ps1(start_ps1, MAX_PATH, dir);
    if (!found || rc != 0) {
        wchar_t msg[1024];
        _snwprintf(msg, 1023, L"распаковка не удалась: код %d, папка %s, start.ps1 найден: %s (%s)",
                   rc, dir, found ? L"да" : L"нет", found ? start_ps1 : L"—");
        msg[1023] = 0;
        log_line(msg);
        if (!found) {
            error_box((const wchar_t *)u"Не удалось распаковать студию. Подробности — в файле youtube-studio-setup.log (папка TEMP). "
                                     u"Попробуйте архив YouTube-Studio-*.zip: распакуйте и запустите «Запуск ПО.bat».");
            return 1;
        }
    }

    /* запускаем start.ps1: он показывает окно, ставит Python и открывает окно установки */
    _snwprintf(cmd, 2047, L"powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File \"%s\"", start_ps1);
    cmd[2047] = 0;
    int ps = run_hidden(cmd, 15000);
    if (ps != 0) {
        log_line((const wchar_t *)u"start.ps1 завершился с ошибкой");
        /* 8 секунд — если PowerShell ещё работает (качает Python), просто выходим: окно уже открыто */
        error_box((const wchar_t *)u"Установщик не смог открыть окно. Запустите вручную: "
                                 u"%LOCALAPPDATA%\\Programs\\YouTubeStudio\\start.bat");
        return 1;
    }
    return 0;
}