# SamPC — свой эмулятор ПК

Свой код и своё маленькое ядро под эмулятор ПК. Пишется с нуля,
по этапам (см. `../pc-emulator-plan.txt`). Готовый эмулятор
(QEMU/Bochs) не используется: своё CPU, шина, устройства, BIOS.

Принцип: **маленькое продуманное ядро + модульные устройства**.
Frontend (окно) отделён от машины: та же машина работает
в SDL-окне, в консоли и в тестах без изменений.

## Статус: Этап 3 ГОТОВ (legacy-устройства + свой BIOS)

Этап 1 — хост-движок (без заглушек): главный цикл с пейсингом ~60 FPS,
SDL3/SDL2 окно и консоль, лог в консоль и файл, TOML-конфиг с валидацией.

Этап 2 — базовая машина: интерпретатор x86 (real mode, 16/32-битные
операнды и адресация, ModRM/SIB, флаги), шина памяти и портов, RAM.

Этап 3 — железо времен эпохи BIOS и сам BIOS:

- **PIT 8254** (порты 40h–43h): программные делители, latch/readback,
  IRQ0 по терминальному счёту; делитель 65536 оживает корректно.
- **PIC 8259 x2** (20h/21h, A0h/A1h): ICW1–4, маски, EOI, каскад
  slave на линию 2, фиксированный приоритет, fully nested.
- **RTC/CMOS MC146818** (70h/71h): BCD/binary, 12/24h, ход времени,
  периодическое IRQ8.
- **PS/2 i8042** (60h/64h): очередь сканкодов Set1 и пакетов мыши,
  IRQ1/IRQ12 по битам конфигурации, команды клавиатуры (RESET/ECHO/...).
- **VGA текстовый режим** (память A0000h–BFFFFh, текст B8000h; порты
  3B0h–3DFh): регистры CRTC/seq/graphics/attrs/DAC, курсор, статус-порт
  для опросов гостя; `renderText()` отдаёт экран 80x25 машине и тестам.
- **DMA 8237** главный (каналы 0–3): регистры адреса/счётчика, страница,
  flip-flop, маски, перемещение байтов через колбэки устройства.
- **Доставка прерываний в CPU**: между инструкциями по вектору из IVT,
  пробуждение из HLT по IRQ, IRET, far CALL/JMP/RETF, строковые
  инструкции с REP (MOVS/CMPS/STOS/LODS/SCAS), PUSH/POP сегментов,
  TEST аккумулятор (A8/A9).
- **Свой BIOS** (`bios/bios.S`, GNU as, собирается `tools/build_bios.py`):
  reset-вектор F000:FFF0, заполнение IVT, инициализация PIC/PIT/PS2/VGA,
  POST-вывод на экран, INT 10h (set mode/cursor, teletype со скроллом),
  INT 12h (640K), INT 16h (клавиша из буфера/порта), INT 1Ah (тики и RTC),
  INT 13h пока только сброс (чтение секторов — Этап 4), обработчики
  IRQ0 (тики в BDA 40:6C) и IRQ1 (эхо клавиш на экран + кольцевой буфер
  для INT 16h). Карта памяти: 640K RAM, VGA A0000h–BFFFFh, BIOS ROM
  F0000h–FFFFFh, extended RAM с 1 MiB.

Проверено: `make test` — юнит-тесты PIT/PIC/RTC/PS2/VGA/DMA и интеграционный
тест: машина грузится с нашего BIOS, печатает POST, тики растут от IRQ0,
нажатие 'a' эхом появляется на экране приглашения `> a`.

## Сборка

Через CMake (основной путь, нужен SDL3 или SDL2 для окна):

```sh
cmake -S . -B build
cmake --build build
./build/sampc --headless --frames 60
```

Без CMake (только консоль, g++/make):

```sh
make -C .        # или из корня репозитория: make -C sampc
make -C sampc test
./sampc/build/sampc --headless --frames 60
```

Пересборка BIOS после правок `bios/bios.S`:

```sh
python3 tools/build_bios.py   # нужен GNU binutils (as/ld/objcopy)
```

## Запуск

```sh
sampc --headless --frames 60          # консольный запуск на N кадров
sampc --config sampc.cfg.example      # TOML-конфиг из примера
sampc --log-file sampc.log            # + лог в файл
sampc                                 # окно SDL, Esc/Q — выход
```

## Структура

```text
include/sampc/   заголовки публичного API ядра (+ сгенерированный BIOS)
src/engine/      цикл, лог, конфиг
src/machine/     машина, шины, прерывания
src/cpu/         интерпретатор x86
src/devices/     RAM, ROM+BIOS, VGA, PIT, PIC, RTC, PS/2, DMA, DebugConsole
bios/bios.S      исходник нашего BIOS
tools/           сборка BIOS в bios_image.hpp
src/frontend/    консоль и SDL-окно
tests/           smoke-тесты ядра, устройств и загрузки BIOS
```

## Следующий этап

Этап 4: IDE-диск (PIIX3) + ATAPI CD-ROM, образы дисков, MBR-загрузка
и INT 13h чтение секторов в BIOS.
