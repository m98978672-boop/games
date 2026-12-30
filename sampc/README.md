# SamPC — свой эмулятор ПК

Свой код и своё маленькое ядро под эмулятор ПК. Пишется с нуля,
по этапам (см. `../pc-emulator-plan.txt`). Готовый эмулятор
(QEMU/Bochs) не используется: своё CPU, шина, устройства, BIOS.

Принцип: **маленькое продуманное ядро + модульные устройства**.
Frontend (окно) отделён от машины: та же машина работает
в SDL-окне, в консоли и в тестах без изменений.

## Статус: Этап 5 ГОТОВ (Protected Mode, пейджинг, APIC/HPET/ACPI — каркас под загрузчик Windows 7)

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
  INT 19h и цепочка загрузки (Этап 4 — см. ниже), обработчики
  IRQ0 (тики в BDA 40:6C) и IRQ1 (эхо клавиш на экран + кольцевой буфер
  для INT 16h). Карта памяти: 640K RAM, VGA A0000h–BFFFFh, BIOS ROM
  F0000h–FFFFFh, extended RAM с 1 MiB.

Этап 4 — диски, PCI и загрузка:

- **PCI-шина** (CF8h/CFCh): 440FX host bridge (00.0), PIIX3 ISA (01.0)
  и PIIX3 IDE (01.1). Конфиг-пространство 256 байт/функция, BAR с масками
  и колбэками перемещения, отсутствующие функции читают 0xFF.
- **IDE-контроллер PIIX3** (PIO + bus-master DMA): primary/secondary,
  master/slave; LBA28 и LBA48, IDENTIFY / IDENTIFY PACKET, ATAPI PACKET
  с READ(10), PRD-списки DMA синхронно, IRQ14/15 с учётом nIEN.
- **Образы носителей** (`DiskImage`): файл стримом по секторам и образ
  в памяти; HDD сектор 512 байт, CD 2048. Подключение:
  `--disk файл.raw --cd образ.iso` или ключи конфига
  `disk_image`/`cd_image`/`disk_readonly`.
- **BIOS**: polling-драйвер IDE (ATA PIO + ATAPI), INT 13h полностью:
  AH=00/01 сброс, 02/03 CHS (геометрия 16/63), 08h параметры,
  15h тип носителя, 41h проверка расширений, 42h/43h пакеты
  DS:SI, 48h расширенные параметры. Загрузочная цепочка: MBR с диска
  (сигнатура 55AAh, far jump 0000:7C00, DL=80h) и El Torito с CD-ROM
  (volume descriptor 17, каталог, загрузочная запись 88h, загрузка
  через bounce-буфер).
- **CPU доработки**: MUL/IMUL/DIV/IDIV, INS/OUTS, POP [mem] (8Fh),
  группа FE (INC/DEC байт), исправлен ближний прыжок E9 rel16.

Этап 5 — режим загрузчика Windows 7 (BIOS-путь, 32 бита):

- **CPU Protected Mode**: сегментные кэши (база/лимит/D-B), GDT/LDT/TR,
  CPL и проверка привилегий, far JMP/CALL, гейты IDT с доставкой
  исключений (#GP/#NP/#PF/#UD/#DE), переключение стека по TSS ESP0,
  SYSENTER/SYSEXIT, MSR, полная группа 0F (включая CPUID: PAE+APIC,
  SSE честно не рекламируется).
- **Пейджинг**: 32-битный и PAE (2 MiB-страницы, A/D-биты, CR2, коды
  ошибок #PF, CR0.WP).
- **APIC-стек**: Local APIC (LVT, ICR shorthand self, таймер, EOI,
  ISR/IRR/APR/PPR, приоритет по классам и TPR), IOAPIC на 24 пина
  (RTE, edge/level, полярность), линии PIC параллельно маршрутизируются
  в IOAPIC; арбитраж PIC/LAPIC в хуке прерываний машины.
- **HPET** (3 таймера, периодика, импульсы в IOAPIC-пины 2/3/4 при
  пересечении компаратора).
- **ACPI**: таблицы в EBDA (RSDP rev2, RSDT/XSDT, FADT с PM-блоками
  400h/404h/408h/420h и сбросом через CF9, MADT с LAPIC/IOAPIC и
  ISO IRQ0/IRQ9, HPET-таблица, минимальный DSDT), PM-порты PIIX3
  (SCI_EN включён, SMI_CMD), порт сброса 0xCF9. SMBIOS 2.x в ROM
  + INT 15h (размер памяти по CMOS, указатель SMBIOS).
- **BIOS**: INT 15h AH=88h/E8h/C1h, BDA 40:13 (640K), размер памяти
  >1MiB в CMOS (INT 15h AH=88h/E801h их читает).
- **PCI IRQ routing (PIIX3)**: регистры PIRQ A-D (0x60..0x63) и ELCR
  (0x4D/0x4E) на ISA-бридже, свиззл (устройство+пин) mod 4; BIOS в POST
  программирует A=10, B=11, C=9, D=5, PCI-линии - level. IDE INTA идёт
  через PIRQB -> IRQ11 -> PIC (-> IOAPIC observer'ом), DSDT _PRT
  соответствует (01.1 INTA -> GSI 11).

Проверено: `make test` — юнит-тесты PIT/PIC/RTC/PS2/VGA/DMA, стенд
PCI+IDE по портам (BAR4, IDENTIFY, PIO LBA28, WRITE, LBA48, ATAPI,
DMA через PRD), интеграция: BIOS грузит MBR с HDD и El Torito с CD,
гость читает сектора через INT 13h (AH=42h/02h/08h); машина грузится
с нашего BIOS, печатает POST, тики растут от IRQ0, нажатие 'a' эхом
появляется на экране приглашения `> a`.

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
sampc --disk disk.raw --cd win7.iso   # с образами HDD и CD-ROM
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
src/devices/     RAM, ROM+BIOS, VGA, PIT, PIC, RTC, PS/2, DMA, DebugConsole,
                 PCI-шина, IDE-контроллер, DiskImage
bios/bios.S      исходник нашего BIOS
tools/           сборка BIOS в bios_image.hpp
src/frontend/    консоль и SDL-окно
tests/           smoke-тесты ядра, устройств и загрузки BIOS
```

## Следующий этап

Этап 5: совместность с загрузчиком Windows 7 32 бит (real mode → переход
в protected mode, V86, ACPI-заглушки по мере нужды) — по плану в
`../pc-emulator-plan.txt`.
