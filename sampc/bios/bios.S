# SamPC BIOS - код фазы 4: POST, PIC/PIT/PS2/PCI/IDE init, INT 10h/12h/13h/
# 16h/1Ah, IRQ0 timer, IRQ1 keyboard echo, IRQ14/15 IDE, загрузка MBR и
# El Torito с CD. Сегмент F000h, org 0 (смещение = адрес в сегменте).
# Собирается tools/build_bios.py (GNU as + ld + objcopy) в bios_image.hpp.

    .code16
    .intel_syntax noprefix
    .text
    .globl _start

_start:
    jmp reset_entry

# ---------------------------------------------------------------------------
# reset_entry: инициализация машины и POST
# ---------------------------------------------------------------------------
reset_entry:
    cli
    xor ax, ax
    mov ds, ax
    mov ss, ax
    mov sp, 0x9C00
    cld

    # --- таблица прерываний (IVT в сегменте 0) ---
    mov word ptr [0x08*4],   offset timer_handler
    mov word ptr [0x08*4+2], 0xF000
    mov word ptr [0x09*4],   offset irq1_handler
    mov word ptr [0x09*4+2], 0xF000
    mov word ptr [0x10*4],   offset video_int10
    mov word ptr [0x10*4+2], 0xF000
    mov word ptr [0x11*4],   offset equipment_handler
    mov word ptr [0x11*4+2], 0xF000
    mov word ptr [0x12*4],   offset memory_handler
    mov word ptr [0x12*4+2], 0xF000
    mov word ptr [0x15*4],   offset int15_handler
    mov word ptr [0x15*4+2], 0xF000
    mov word ptr [0x13*4],   offset disk_int13
    mov word ptr [0x13*4+2], 0xF000
    mov word ptr [0x16*4],   offset keyboard_int16
    mov word ptr [0x16*4+2], 0xF000
    mov word ptr [0x19*4],   offset bootstrap_handler
    mov word ptr [0x19*4+2], 0xF000
    mov word ptr [0x1A*4],   offset time_int1a
    mov word ptr [0x1A*4+2], 0xF000
    mov word ptr [0x76*4],   offset ide_irq14
    mov word ptr [0x76*4+2], 0xF000
    mov word ptr [0x77*4],   offset ide_irq15
    mov word ptr [0x77*4+2], 0xF000

    # --- BDA: размер обычной памяти 40:13 = 640 КБ ---
    mov ax, 0x0040
    mov ds, ax
    mov word ptr [0x13], 640
    xor ax, ax
    mov ds, ax

    # --- PIC master: ICW1, векторы 08h-0Fh, каскад на линию 2, ICW4, маска ---
    mov al, 0x11
    out 0x20, al
    mov al, 0x08
    out 0x21, al
    mov al, 0x04
    out 0x21, al
    mov al, 0x01
    out 0x21, al
    mov al, 0xF8          # разрешены IRQ0, IRQ1 и каскад IRQ2
    out 0x21, al

    # --- PIC slave: ICW1, векторы 70h-77h, id каскада 2, ICW4, все замаскированы ---
    mov al, 0x11
    out 0xA0, al
    mov al, 0x70
    out 0xA1, al
    mov al, 0x02
    out 0xA1, al
    mov al, 0x01
    out 0xA1, al
    mov al, 0x3F          # slave: разрешены IRQ14/15 (IDE), остальные в маске
    out 0xA1, al

    # --- PCI IRQ routing: PIIX3 ISA bridge (dev 1, func 0) ---
    # PIRQA..D (0x60..0x63) = 10, 11, 9, 5; ELCR1 (0x4D): IRQ5 уровень;
    # ELCR2 (0x4E): IRQ9/10/11 уровень. IDE (01.1 INTA) свиззлится в
    # PIRQB -> IRQ11, его Interrupt Line (01.1:0x3C) тоже 11.
    mov dx, 0xCF8
    mov eax, 0x80000860
    out dx, eax
    mov eax, 0x05090B0A
    mov dx, 0xCFC
    out dx, eax
    mov eax, 0x8000084C
    mov dx, 0xCF8
    out dx, eax
    mov eax, 0x000E2000
    mov dx, 0xCFC
    out dx, eax
    mov eax, 0x8000093C
    mov dx, 0xCF8
    out dx, eax
    mov eax, 11
    mov dx, 0xCFC
    out dx, eax

    # --- PIT канал 0: режим 2 (rate generator), делитель 65536 ---
    mov al, 0x34
    out 0x43, al
    xor al, al
    out 0x40, al
    xor al, al
    out 0x40, al

    # --- PS/2: включить клавиатуру, байт конфигурации 0x47 ---
    mov al, 0xAE
    out 0x64, al
    mov al, 0x60
    out 0x64, al
    mov al, 0x47          # IRQ1+IRQ12 разрешены, трансляция Set1, системный флаг
    out 0x60, al

    # --- видео режим 3 ---
    mov ah, 0x00
    mov al, 0x03
    int 0x10

    # --- POST-сообщения ---
    mov si, offset msg_post1
    call print_str
    mov si, offset msg_post2
    call print_str
    call try_boot_devices
    mov si, offset msg_prompt
    call print_str

    sti
wait_loop:
    hlt
    jmp wait_loop

# ---------------------------------------------------------------------------
# INT 10h: AH=00 set mode, 02h set cursor, 03h get cursor, 0Eh teletype
# ---------------------------------------------------------------------------
video_int10:
    cmp ah, 0x0E
    je 1f
    cmp ah, 0x00
    je video_setmode
    cmp ah, 0x02
    je video_setcursor
    cmp ah, 0x03
    je video_getcursor
    iret
1:
    call video_teletype
    iret

video_setmode:
    push ax
    push cx
    push di
    push es
    mov ax, 0xB800
    mov es, ax
    xor di, di
    mov ax, 0x0720
    mov cx, 2000
    cld
    rep stosw
    mov ax, 0x0040
    mov ds, ax
    mov byte ptr [0x0050], 0
    mov byte ptr [0x0051], 0
    call update_cursor_hw
    pop es
    pop di
    pop cx
    pop ax
    iret

video_setcursor:
    push ax
    push ds
    mov ax, 0x0040
    mov ds, ax
    mov [0x0050], dl
    mov [0x0051], dh
    call update_cursor_hw
    pop ds
    pop ax
    iret

video_getcursor:
    push ds
    mov ax, 0x0040
    mov ds, ax
    mov dl, [0x0050]
    mov dh, [0x0051]
    mov cx, 0x0607
    pop ds
    iret

# AL = символ. Сохраняет все регистры, с которыми работает.
video_teletype:
    push ax
    push bx
    push cx
    push dx
    push di
    push si
    push ds
    push es
    mov dl, al
    mov ax, 0x0040
    mov ds, ax
    mov ax, 0xB800
    mov es, ax
    cld
    cmp dl, 0x0D
    je tt_cr
    cmp dl, 0x0A
    je tt_lf
    cmp dl, 0x08
    je tt_bs
    cmp dl, 0x07
    je tt_done
    cmp dl, 0x20
    jb tt_done
    # DI = (row*80+col)*2
    call calc_cursor_cell
    mov di, bx
    shl di, 1
    mov al, dl
    mov ah, 0x07
    stosw
    add byte ptr [0x0050], 1
    cmp byte ptr [0x0050], 80
    jb tt_cursor
    mov byte ptr [0x0050], 0
    add byte ptr [0x0051], 1
    call scroll_if_needed
    jmp tt_cursor
tt_cr:
    mov byte ptr [0x0050], 0
    jmp tt_cursor
tt_lf:
    add byte ptr [0x0051], 1
    call scroll_if_needed
    jmp tt_cursor
tt_bs:
    cmp byte ptr [0x0050], 0
    je tt_cursor
    sub byte ptr [0x0050], 1
tt_cursor:
    call update_cursor_hw
tt_done:
    pop es
    pop ds
    pop si
    pop di
    pop dx
    pop cx
    pop bx
    pop ax
    ret

# DS=0040h на входе. BX = row*80+col.
calc_cursor_cell:
    xor bx, bx
    xor cx, cx
    mov cl, [0x0051]
    jcxz calc_done
    mov ax, 80
calc_mul:
    add bx, ax
    loop calc_mul
calc_done:
    mov al, [0x0050]
    xor ah, ah
    add bx, ax
    ret

# DS=0040h на входе. Если курсор ниже экрана — сдвинуть текст вверх.
scroll_if_needed:
    cmp byte ptr [0x0051], 25
    jb scr_done
    push ds
    mov ax, 0xB800
    mov ds, ax
    mov es, ax
    cld
    mov si, 160
    xor di, di
    mov cx, 1920
    rep movsw
    mov di, 3840
    mov ax, 0x0720
    mov cx, 80
    rep stosw
    pop ds
    mov byte ptr [0x0051], 24
scr_done:
    ret

# DS=0040h на входе. Обновляет регистры курсора CRTC 0Eh/0Fh. Портит AX,BX,CX,DX.
update_cursor_hw:
    call calc_cursor_cell
    mov dx, 0x03D4
    mov al, 0x0E
    out dx, al
    mov dx, 0x03D5
    mov al, bh
    out dx, al
    mov dx, 0x03D4
    mov al, 0x0F
    out dx, al
    mov dx, 0x03D5
    mov al, bl
    out dx, al
    ret

# SI = смещение строки в сегменте F000h, строка завершается нулём.
# DS на входе любой, на выходе тот же.
print_str:
    push ax
    push ds
    mov ax, 0xF000
    mov ds, ax
print_loop:
    lodsb
    test al, al
    jz print_done
    mov ah, 0x0E
    int 0x10
    jmp print_loop
print_done:
    pop ds
    pop ax
    ret

# ---------------------------------------------------------------------------
# INT 1Ah: AH=00 тики, AH=02 время RTC, AH=04 дата RTC (BCD как в CMOS)
# ---------------------------------------------------------------------------
time_int1a:
    cmp ah, 0x00
    je t_ticks
    cmp ah, 0x02
    je t_rtctime
    cmp ah, 0x04
    je t_rtcdate
    iret
t_ticks:
    push ds
    mov ax, 0x0040
    mov ds, ax
    mov cx, [0x006E]
    mov dx, [0x006C]
    mov al, 0
    pop ds
    iret
t_rtctime:
    mov al, 0x00
    out 0x70, al
    in al, 0x71
    mov cl, al
    mov al, 0x02
    out 0x70, al
    in al, 0x71
    mov ch, al
    mov al, 0x04
    out 0x70, al
    in al, 0x71
    mov dh, al
    clc
    iret
t_rtcdate:
    mov al, 0x08
    out 0x70, al
    in al, 0x71
    mov ch, al
    mov al, 0x07
    out 0x70, al
    in al, 0x71
    mov cl, al
    mov al, 0x06
    out 0x70, al
    in al, 0x71
    mov dh, al
    mov al, 0x09
    out 0x70, al
    in al, 0x71
    mov dl, al
    clc
    iret

# ---------------------------------------------------------------------------
# INT 11h / 12h: оборудование и размер обычной памяти
# ---------------------------------------------------------------------------
equipment_handler:
    mov ax, 0x0021
    iret

memory_handler:
    mov al, 0x30
    out 0x70, al
    in al, 0x71
    mov ah, al
    mov al, 0x31
    out 0x70, al
    in al, 0x71
    xchg ah, al
    iret

# ---------------------------------------------------------------------------
# INT 15h: AH=88h - объём памяти свыше 1 МБ (КБ, из CMOS 0x34/0x35);
# AH=E8h/AL=01h - та же величина; AH=C1h - указатель SMBIOS-таблиц
# (0xF000:0xE000 + сдвиг 0x20 к сигнатуре $SMB$).
# ---------------------------------------------------------------------------
int15_handler:
    cmp ah, 0x88
    je i15_mem88
    cmp ah, 0xE8
    je i15_memE8
    cmp ah, 0xC1
    je i15_c1
    mov ah, 0x86
    push bp
    mov bp, sp
    or word ptr [bp+6], 1
    pop bp
    iret
i15_mem88:
    clc
    mov al, 0x34
    out 0x70, al
    in al, 0x71
    mov ah, al
    mov al, 0x35
    out 0x70, al
    in al, 0x71
    xchg ah, al
    iret
i15_memE8:
    cmp al, 1
    jne i15_mem88
    mov al, 0x34
    out 0x70, al
    in al, 0x71
    mov cl, al
    mov al, 0x35
    out 0x70, al
    in al, 0x71
    mov ch, al
    mov dx, cx
    xor ax, ax
    mov bx, ax
    clc
    iret
i15_c1:
    mov bx, 0xF000
    mov es, bx
    mov di, 0xE000
    mov ax, 0x0000
    clc
    iret

# ---------------------------------------------------------------------------
# INT 13h (диск): reset, CHS read/write, параметры, расширения 41h/42h/43h/48h.
# Внутри - PIO-драйвер IDE: primary/secondary, ATA LBA28 и ATAPI READ(10).
# Соглашение: внутри драйвера DS=0000h (переменные - в RAM сегмента 0,
# ROM сегмента F000h писать нельзя!); публичные ide_* сохраняют все
# регистры вызывающего (кроме флагов) и возвращают его DS обратно.
# ---------------------------------------------------------------------------
disk_int13:
    cmp ah, 0x00
    je d13_reset
    cmp ah, 0x01
    je d13_status
    cmp ah, 0x02
    je d13_read_chs
    cmp ah, 0x03
    je d13_write_chs
    cmp ah, 0x08
    je d13_params
    cmp ah, 0x15
    je d13_type
    cmp ah, 0x41
    je d13_extcheck
    cmp ah, 0x42
    je d13_read_ext
    cmp ah, 0x43
    je d13_write_ext
    cmp ah, 0x48
    je d13_params_ext
    jmp d13_badpacket

# Неверная команда/пакет: AH=1, CF выставляем в стэковом образе флагов
# (DS здесь ещё принадлежит вызывающему).
d13_badpacket:
    mov ah, 0x01
    push bp
    mov bp, sp
    or word ptr [bp+6], 0x0001
    pop bp
    iret

# Общий финиш обработчиков INT13: DS=0000h, AH=код, AL=результат.
d13_finish:
    push word ptr [saved_ds]
    pop ds
    cmp ah, 0
    je d13_finish_ok
    push bp
    mov bp, sp
    or word ptr [bp+6], 0x0001
    pop bp
    iret
d13_finish_ok:
    push bp
    mov bp, sp
    and word ptr [bp+6], 0xFFFE
    pop bp
    iret

d13_status:
    xor ah, ah
    push bp
    mov bp, sp
    and word ptr [bp+6], 0xFFFE
    pop bp
    iret

# AH=00: reset диска.
d13_reset:
    push ds
    xor ax, ax
    mov ds, ax
    pop word ptr [saved_ds]
    push bx
    push cx
    push dx
    push si
    push di
    push es
    mov byte ptr [d13_al], 0
    call ide_map_drive
    jc d13r_fail
    call ide_detect
    jc d13r_fail
    call ide_reset_drive
    jc d13r_fail
    mov byte ptr [d13_err], 0
    jmp d13r_done
d13r_fail:
    mov byte ptr [d13_err], 0x01
d13r_done:
    pop es
    pop di
    pop si
    pop dx
    pop cx
    pop bx
    mov ah, [d13_err]
    mov al, [d13_al]
    jmp d13_finish

# AH=02/03: CHS чтение/запись. Геометрия: 16 головок, 63 сектора.
d13_read_chs:
    mov bl, 0
    jmp d13_chs_common
d13_write_chs:
    mov bl, 1
d13_chs_common:
    push ax
    push ds
    xor ax, ax
    mov ds, ax
    pop word ptr [saved_ds]
    pop ax
    mov [d13_write_flag], bl
    push bx
    push cx
    push dx
    push si
    push di
    push es
    mov [d13_drive], dl
    xor ah, ah
    mov [ide_count], ax
    mov [d13_al], al
    mov ax, es
    mov [ide_buf_seg], ax
    mov [ide_buf_off], bx
    cmp word ptr [ide_count], 0
    je chs_fail01
    mov [d13_head], dh
    mov al, cl
    and al, 0x3F
    jz chs_fail01
    dec al
    mov [d13_sector_m1], al
    xor bx, bx
    mov bl, ch
    mov al, cl
    and al, 0xC0
    mov ah, al
    shr ax, 1
    shr ax, 1
    shr ax, 1
    shr ax, 1
    shr ax, 1
    shr ax, 1
    and ax, 0x0300
    or bx, ax
    mov ax, bx
    mov cl, 4
    shl ax, cl
    mov bl, [d13_head]
    xor bh, bh
    add ax, bx
    mov cx, 63
    mul cx
    mov [ide_lba], ax
    mov [ide_lba+2], dx
    mov al, [d13_sector_m1]
    xor ah, ah
    add [ide_lba], ax
    adc word ptr [ide_lba+2], 0
    mov dl, [d13_drive]
    call ide_map_drive
    jc chs_fail01
    call ide_detect
    jc chs_fail01
    cmp byte ptr [ide_is_atapi], 0
    jne chs_fail01
    cmp byte ptr [d13_write_flag], 0
    jne chs_dowrite
    call ide_read_sectors
    jc chs_fail04
    jmp chs_ok
chs_dowrite:
    call ide_write_sectors
    jc chs_fail04
chs_ok:
    mov byte ptr [d13_err], 0
    jmp chs_done
chs_fail01:
    mov byte ptr [d13_err], 0x01
    mov byte ptr [d13_al], 0
    jmp chs_done
chs_fail04:
    mov byte ptr [d13_err], 0x04
    mov byte ptr [d13_al], 0
chs_done:
    pop es
    pop di
    pop si
    pop dx
    pop cx
    pop bx
    mov ah, [d13_err]
    mov al, [d13_al]
    jmp d13_finish

# AH=42h/43h: расширенное чтение/запись, DS:SI - пакет.
d13_read_ext:
    mov bl, 0
    jmp d13_ext_common
d13_write_ext:
    mov bl, 1
d13_ext_common:
    cmp byte ptr [si], 0x10
    jb d13_badpacket
    push ds
    mov ax, [si+2]
    push ax
    mov ax, [si+4]
    push ax
    mov ax, [si+6]
    push ax
    mov ax, [si+8]
    push ax
    mov ax, [si+10]
    push ax
    xor ax, ax
    mov ds, ax
    pop word ptr [ide_lba+2]
    pop word ptr [ide_lba]
    pop word ptr [ide_buf_seg]
    pop word ptr [ide_buf_off]
    pop word ptr [ide_count]
    pop word ptr [saved_ds]
    mov [d13_write_flag], bl
    push bx
    push cx
    push dx
    push si
    push di
    push es
    mov [d13_drive], dl
    mov byte ptr [d13_al], 0
    cmp word ptr [ide_count], 0
    je ext_fail01
    mov dl, [d13_drive]
    call ide_map_drive
    jc ext_fail01
    call ide_detect
    jc ext_fail01
    cmp byte ptr [d13_write_flag], 0
    jne ext_dowrite
    call ide_read_sectors
    jc ext_fail04
    jmp ext_ok
ext_dowrite:
    cmp byte ptr [ide_is_atapi], 0
    jne ext_fail01
    call ide_write_sectors
    jc ext_fail04
ext_ok:
    mov byte ptr [d13_err], 0
    jmp ext_done
ext_fail01:
    mov byte ptr [d13_err], 0x01
    jmp ext_done
ext_fail04:
    mov byte ptr [d13_err], 0x04
ext_done:
    pop es
    pop di
    pop si
    pop dx
    pop cx
    pop bx
    mov ah, [d13_err]
    mov al, [d13_al]
    jmp d13_finish

# AH=08h: параметры диска (DL = диск).
d13_params:
    push ds
    xor ax, ax
    mov ds, ax
    pop word ptr [saved_ds]
    push bx
    push cx
    push dx
    push si
    push di
    push es
    mov [d13_drive], dl
    mov dl, [d13_drive]
    call ide_map_drive
    jc prm_fail
    call ide_detect
    jc prm_fail
    cmp byte ptr [ide_is_atapi], 0
    jne prm_fail
    call ide_identify
    jc prm_fail
    push ds
    xor ax, ax
    mov ds, ax
    mov ax, [0x7E02]
    mov bx, [0x7E06]
    mov cx, [0x7E0C]
    pop ds
    mov [d13_cyl], ax
    mov [d13_heads], bx
    mov [d13_spt], cx
    cmp word ptr [d13_cyl], 1023
    jbe prm_nocap
    mov word ptr [d13_cyl], 1023
prm_nocap:
    mov ax, [d13_heads]
    dec ax
    mov [d13_dh], al
    mov ax, [d13_cyl]
    mov bx, ax
    and bx, 0x0300
    shr bx, 1
    shr bx, 1
    mov ax, [d13_spt]
    or ax, bx
    mov [d13_cl], al
    mov al, byte ptr [d13_cyl]
    mov [d13_ch], al
    mov byte ptr [d13_dl], 1
    mov byte ptr [d13_err], 0
    jmp prm_done
prm_fail:
    mov byte ptr [d13_err], 0x01
    mov byte ptr [d13_dh], 0
    mov byte ptr [d13_ch], 0
    mov byte ptr [d13_cl], 0
    mov byte ptr [d13_dl], 0
prm_done:
    pop es
    pop di
    pop si
    pop dx
    pop cx
    pop bx
    mov ah, [d13_err]
    mov al, 0
    mov dh, [d13_dh]
    mov ch, [d13_ch]
    mov cl, [d13_cl]
    mov dl, [d13_dl]
    jmp d13_finish

# AH=15h: тип диска в AH (0=нет, 3=HDD, 5=CD).
d13_type:
    push ds
    xor ax, ax
    mov ds, ax
    pop word ptr [saved_ds]
    push bx
    push cx
    push dx
    push si
    push di
    push es
    mov [d13_drive], dl
    mov byte ptr [d13_al], 0
    mov dl, [d13_drive]
    call ide_map_drive
    jc typ_done
    call ide_detect
    jc typ_done
    cmp byte ptr [ide_is_atapi], 0
    jne typ_cd
    mov byte ptr [d13_al], 3
    jmp typ_done
typ_cd:
    mov byte ptr [d13_al], 5
typ_done:
    pop es
    pop di
    pop si
    pop dx
    pop cx
    pop bx
    mov ah, [d13_al]
    push word ptr [saved_ds]
    pop ds
    push bp
    mov bp, sp
    and word ptr [bp+6], 0xFFFE
    pop bp
    iret

# AH=41h: есть ли расширения? BX на входе = 55AAh.
d13_extcheck:
    cmp bx, 0x55AA
    jne d13_badpacket
    push ds
    xor ax, ax
    mov ds, ax
    pop word ptr [saved_ds]
    push bx
    push cx
    push dx
    push si
    push di
    push es
    call ide_map_drive
    jc chk_fail
    call ide_detect
    jc chk_fail
    mov byte ptr [d13_err], 0
    jmp chk_done
chk_fail:
    mov byte ptr [d13_err], 0x01
chk_done:
    pop es
    pop di
    pop si
    pop dx
    pop cx
    pop bx
    mov ah, [d13_err]
    cmp ah, 0
    jne chk_err
    mov bx, 0x55AA
    mov cx, 0x0001
    mov ah, 0x30
    mov al, 0
    push word ptr [saved_ds]
    pop ds
    push bp
    mov bp, sp
    and word ptr [bp+6], 0xFFFE
    pop bp
    iret
chk_err:
    jmp d13_finish

# AH=48h: расширенные параметры, DS:SI - буфер вызывающего.
d13_params_ext:
    cmp byte ptr [si], 0x1A
    jb d13_badpacket
    push ds
    xor ax, ax
    mov ds, ax
    pop word ptr [saved_ds]
    push bx
    push cx
    push dx
    push si
    push di
    push es
    push bp
    mov [d13_drive], dl
    mov byte ptr [d13_al], 0
    mov dl, [d13_drive]
    call ide_map_drive
    jc p48_fail
    call ide_detect
    jc p48_fail
    call ide_identify
    jc p48_fail
    mov ax, 0x0000
    mov es, ax
    mov ax, es:[0x7E02]
    mov [d13_cyl], ax
    mov ax, es:[0x7E06]
    mov [d13_heads], ax
    mov ax, es:[0x7E0C]
    mov [d13_spt], ax
    mov ax, es:[0x7EC8]
    mov [d13_total0], ax
    mov ax, es:[0x7ECA]
    mov [d13_total1], ax
    mov ax, es:[0x7ECC]
    mov [d13_total2], ax
    mov ax, es:[0x7ECE]
    mov [d13_total3], ax
    mov ax, [saved_ds]
    mov es, ax
    mov word ptr es:[si], 0x001E
    mov word ptr es:[si+2], 0x0001
    mov ax, [d13_cyl]
    mov es:[si+4], ax
    mov word ptr es:[si+6], 0
    mov ax, [d13_heads]
    mov es:[si+8], ax
    mov word ptr es:[si+10], 0
    mov ax, [d13_spt]
    mov es:[si+12], ax
    mov word ptr es:[si+14], 0
    mov ax, [d13_total0]
    mov es:[si+16], ax
    mov ax, [d13_total1]
    mov es:[si+18], ax
    mov ax, [d13_total2]
    mov es:[si+20], ax
    mov ax, [d13_total3]
    mov es:[si+22], ax
    mov word ptr es:[si+24], 512
    mov word ptr es:[si+26], 0xBEDD
    mov word ptr es:[si+28], 0
    mov byte ptr [d13_err], 0
    jmp p48_done
p48_fail:
    mov byte ptr [d13_err], 0x01
p48_done:
    pop bp
    pop es
    pop di
    pop si
    pop dx
    pop cx
    pop bx
    mov ah, [d13_err]
    mov al, [d13_al]
    jmp d13_finish

# INT 19h: загрузка с диска. Устаяло - вернулись через iret.
bootstrap_handler:
    push ax
    push bx
    push cx
    push dx
    push si
    push di
    push ds
    push es
    call try_boot_devices
    pop es
    pop ds
    pop di
    pop si
    pop dx
    pop cx
    pop bx
    pop ax
    iret

# Попытка загрузки: сначала HDD (MBR), потом CD (El Torito).
# На входе DS любой, на неудаче AL=1 и DS восстановлен; при успехе -
# far-возврат прямо в загруженный загрузчик (обратно не возвращаемся).
try_boot_devices:
    push ds
    xor ax, ax
    mov ds, ax
    mov dl, 0x80
    call ide_map_drive
    jc boot_try_cd
    call ide_detect
    jc boot_try_cd
    cmp byte ptr [ide_is_atapi], 0
    jne boot_try_cd
    mov word ptr [ide_lba], 0
    mov word ptr [ide_lba+2], 0
    mov word ptr [ide_buf_seg], 0
    mov word ptr [ide_buf_off], 0x7C00
    mov word ptr [ide_count], 1
    call ide_read_sectors
    jc boot_try_cd
    mov ax, 0x0000
    mov ds, ax
    cmp word ptr [0x7DFE], 0xAA55
    jne boot_hdd_sig_fail
    mov dl, 0x80
    mov si, 0x7C00
    .byte 0xEA
    .word 0x7C00
    .word 0x0000
boot_hdd_sig_fail:
    xor ax, ax
    mov ds, ax
boot_try_cd:
    mov dl, 0xE0
    call ide_map_drive
    jc boot_fail
    call ide_detect
    jc boot_fail
    cmp byte ptr [ide_is_atapi], 0
    je boot_fail
    mov word ptr [ide_lba], 17
    mov word ptr [ide_lba+2], 0
    mov word ptr [ide_buf_seg], 0
    mov word ptr [ide_buf_off], 0x7C00
    mov word ptr [ide_count], 1
    call ide_read_sectors
    jc boot_fail
    mov ax, 0x0000
    mov ds, ax
    cmp byte ptr [0x7C00], 0
    jne bootcd_fail_ds0
    cmp byte ptr [0x7C01], 0x43
    jne bootcd_fail_ds0
    mov bx, [0x7C47]
    mov dx, [0x7C49]
    push ds
    xor ax, ax
    mov ds, ax
    mov [ide_lba], bx
    mov [ide_lba+2], dx
    pop ds
    mov word ptr [ide_buf_seg], 0
    mov word ptr [ide_buf_off], 0x7E00
    mov word ptr [ide_count], 1
    call ide_read_sectors
    jc boot_fail
    mov ax, 0x0000
    mov ds, ax
    mov di, 0x7E20
    mov cx, 63
cd_scan:
    cmp byte ptr [di], 0x88
    je cd_found
    add di, 32
    loop cd_scan
    jmp bootcd_fail_ds0
cd_found:
    push ds
    mov ax, [di+6]
    push ax
    mov ax, [di+2]
    push ax
    mov ax, [di+8]
    push ax
    mov ax, [di+10]
    push ax
    mov al, [di+1]
    xor ah, ah
    push ax
    xor ax, ax
    mov ds, ax
    pop word ptr [boot_media]
    pop word ptr [ide_lba+2]
    pop word ptr [ide_lba]
    pop word ptr [boot_loadseg]
    pop word ptr [boot_sectors]
    pop word ptr [saved_ds]
    cmp word ptr [boot_loadseg], 0
    jne cd_seg_ok
    mov word ptr [boot_loadseg], 0x07C0
cd_seg_ok:
    cmp byte ptr [boot_media], 0
    jne cd_dst_emu
    mov ax, [boot_loadseg]
    mov [boot_dst_seg], ax
    mov word ptr [boot_dst_off], 0
    jmp cd_load_loop
cd_dst_emu:
    mov word ptr [boot_dst_seg], 0
    mov word ptr [boot_dst_off], 0x7C00
cd_load_loop:
    cmp word ptr [boot_sectors], 0
    je cd_jump
    mov word ptr [ide_buf_seg], 0
    mov word ptr [ide_buf_off], 0x6000
    mov word ptr [ide_count], 1
    call ide_read_sectors
    jc boot_fail
    mov word ptr [boot_sub], 0
cd_copy_loop:
    cmp word ptr [boot_sectors], 0
    je cd_next_sector
    cmp word ptr [boot_sub], 4
    je cd_next_sector
    mov ax, [boot_sub]
    mov cl, 9
    shl ax, cl
    add ax, 0x6000
    mov [boot_src_off], ax
    mov si, [boot_src_off]
    mov ax, [boot_dst_seg]
    mov es, ax
    mov di, [boot_dst_off]
    push ds
    xor ax, ax
    mov ds, ax
    mov cx, 256
    cld
    rep movsw
    pop ds
    mov ax, 512
    add [boot_dst_off], ax
    jnc cd_adv_done
    add word ptr [boot_dst_seg], 0x1000
cd_adv_done:
    dec word ptr [boot_sectors]
    inc word ptr [boot_sub]
    jmp cd_copy_loop
cd_next_sector:
    add word ptr [ide_lba], 1
    adc word ptr [ide_lba+2], 0
    jmp cd_load_loop
cd_jump:
    cmp byte ptr [boot_media], 0
    jne cd_jump_emu
    push word ptr [boot_loadseg]
    push word ptr 0
    .byte 0xCB
cd_jump_emu:
    cmp byte ptr [boot_media], 4
    je cd_dl_hdd
    mov dl, 0x00
    jmp cd_jump_go
cd_dl_hdd:
    mov dl, 0x80
cd_jump_go:
    push word ptr 0
    push word ptr 0x7C00
    .byte 0xCB
bootcd_fail_ds0:
    xor ax, ax
    mov ds, ax
boot_fail:
    pop ds
    mov al, 1
    ret

# IRQ14/IRQ15: IDE. Специфический EOI slave + каскад master, IRET.
ide_irq14:
    push ax
    mov al, 0x66
    out 0xA0, al
    mov al, 0x62
    out 0x20, al
    pop ax
    iret

ide_irq15:
    push ax
    mov al, 0x67
    out 0xA0, al
    mov al, 0x62
    out 0x20, al
    pop ax
    iret

# ---------------------------------------------------------------------------
# Публичные обёртки драйвера: сохраняют все регистры и DS вызывающего.
# ---------------------------------------------------------------------------
ide_map_drive:
    push ax
    push bx
    push cx
    push dx
    push si
    push di
    push ds
    push es
    xor ax, ax
    mov ds, ax
    cmp dl, 0x80
    je map_pm
    cmp dl, 0x81
    je map_ps
    cmp dl, 0x82
    je map_sm
    cmp dl, 0x83
    je map_ss
    cmp dl, 0xE0
    je map_sm
    cmp dl, 0xE1
    je map_ss
    stc
    jmp map_done
map_pm:
    mov byte ptr [ide_channel], 0
    mov byte ptr [ide_drive], 0
    jmp map_set
map_ps:
    mov byte ptr [ide_channel], 0
    mov byte ptr [ide_drive], 1
    jmp map_set
map_sm:
    mov byte ptr [ide_channel], 1
    mov byte ptr [ide_drive], 0
    jmp map_set
map_ss:
    mov byte ptr [ide_channel], 1
    mov byte ptr [ide_drive], 1
map_set:
    mov ax, 0x1F0
    cmp byte ptr [ide_channel], 0
    je map_base_ok
    sub ax, 0x80
map_base_ok:
    mov [ide_base], ax
    mov ax, 0x3F6
    cmp byte ptr [ide_channel], 0
    je map_ctrl_ok
    sub ax, 0x80
map_ctrl_ok:
    mov [ide_ctrl], ax
    mov byte ptr [ide_is_atapi], 0
    clc
map_done:
    pop es
    pop ds
    pop di
    pop si
    pop dx
    pop cx
    pop bx
    pop ax
    ret

ide_detect:
    push ax
    push bx
    push cx
    push dx
    push si
    push di
    push ds
    push es
    xor ax, ax
    mov ds, ax
    call idetect_
    pop es
    pop ds
    pop di
    pop si
    pop dx
    pop cx
    pop bx
    pop ax
    ret

ide_identify:
    push ax
    push bx
    push cx
    push dx
    push si
    push di
    push ds
    push es
    xor ax, ax
    mov ds, ax
    call iidentify_
    pop es
    pop ds
    pop di
    pop si
    pop dx
    pop cx
    pop bx
    pop ax
    ret

ide_read_sectors:
    push ax
    push bx
    push cx
    push dx
    push si
    push di
    push ds
    push es
    xor ax, ax
    mov ds, ax
    call ireadsec_
    pop es
    pop ds
    pop di
    pop si
    pop dx
    pop cx
    pop bx
    pop ax
    ret

ide_write_sectors:
    push ax
    push bx
    push cx
    push dx
    push si
    push di
    push ds
    push es
    xor ax, ax
    mov ds, ax
    call iwritesec_
    pop es
    pop ds
    pop di
    pop si
    pop dx
    pop cx
    pop bx
    pop ax
    ret

ide_reset_drive:
    push ax
    push bx
    push cx
    push dx
    push si
    push di
    push ds
    push es
    xor ax, ax
    mov ds, ax
    call ireset_
    pop es
    pop ds
    pop di
    pop si
    pop dx
    pop cx
    pop bx
    pop ax
    ret

# ---------------------------------------------------------------------------
# Внутренние помощники драйвера. DS=0000h на входе, регистры вольны.
# ---------------------------------------------------------------------------
idelay_:
    mov dx, [ide_ctrl]
    mov cx, 4
idelay_loop:
    in al, dx
    loop idelay_loop
    ret

iwaitnb_:
    mov dx, [ide_ctrl]
    mov cx, 0x4000
waitnb_loop:
    in al, dx
    test al, 0x80
    jz waitnb_ok
    loop waitnb_loop
    stc
    ret
waitnb_ok:
    clc
    ret

iwaitrdy_:
    mov dx, [ide_ctrl]
    mov cx, 0x4000
waitrdy_loop:
    in al, dx
    test al, 0x80
    jne waitrdy_retry
    test al, 0x40
    jne waitrdy_ok
waitrdy_retry:
    loop waitrdy_loop
    stc
    ret
waitrdy_ok:
    clc
    ret

iwaitdrq_:
    mov dx, [ide_ctrl]
    mov cx, 0x4000
waitdrq_loop:
    in al, dx
    test al, 0x80
    jne waitdrq_retry
    test al, 0x20
    jne waitdrq_err
    test al, 0x01
    jne waitdrq_err
    test al, 0x08
    jne waitdrq_ok
waitdrq_retry:
    loop waitdrq_loop
waitdrq_err:
    stc
    ret
waitdrq_ok:
    clc
    ret

iselplain_:
    mov al, [ide_drive]
    mov cl, 4
    shl al, cl
    cmp byte ptr [ide_is_atapi], 0
    je iselplain_ata
    or al, 0xA0
    jmp iselplain_out
iselplain_ata:
    or al, 0xE0
iselplain_out:
    mov dx, [ide_base]
    add dx, 6
    out dx, al
    ret

isellba_:
    mov al, [ide_lba+3]
    and al, 0x0F
    mov ah, [ide_drive]
    mov cl, 4
    shl ah, cl
    or al, ah
    or al, 0xE0
    mov dx, [ide_base]
    add dx, 6
    out dx, al
    ret

idetect_:
    call iselplain_
    call idelay_
    mov dx, [ide_ctrl]
    in al, dx
    cmp al, 0xFF
    je det_absent
    mov dx, [ide_base]
    add dx, 2
    in al, dx
    mov [sig_count], al
    inc dx
    in al, dx
    mov [sig_lo], al
    inc dx
    in al, dx
    mov [sig_mid], al
    inc dx
    in al, dx
    mov [sig_hi], al
    cmp byte ptr [sig_count], 0x14
    jne det_try_ata
    cmp byte ptr [sig_lo], 0xEB
    jne det_try_ata
    cmp byte ptr [sig_mid], 0x14
    jne det_try_ata
    cmp byte ptr [sig_hi], 0xEB
    jne det_try_ata
    mov byte ptr [ide_is_atapi], 1
    clc
    ret
det_try_ata:
    cmp byte ptr [sig_count], 0x01
    jne det_absent
    cmp byte ptr [sig_lo], 0
    jne det_absent
    cmp byte ptr [sig_mid], 0
    jne det_absent
    cmp byte ptr [sig_hi], 0
    jne det_absent
    mov byte ptr [ide_is_atapi], 0
    clc
    ret
det_absent:
    stc
    ret

iidentify_:
    mov word ptr [ide_lba], 0
    mov word ptr [ide_lba+2], 0
    call isellba_
    call idelay_
    call iwaitrdy_
    jc id_fail
    mov dx, [ide_base]
    add dx, 7
    mov al, 0xEC
    cmp byte ptr [ide_is_atapi], 0
    je id_cmd
    mov al, 0xA1
id_cmd:
    out dx, al
    call iwaitdrq_
    jc id_fail
    mov ax, 0x0000
    mov es, ax
    mov di, 0x7E00
    mov dx, [ide_base]
    mov cx, 256
id_read:
    in ax, dx
    stosw
    loop id_read
    clc
    ret
id_fail:
    stc
    ret

iadv512_:
    mov ax, 512
    add [ide_buf_off], ax
    jnc iadv512_done
    add word ptr [ide_buf_seg], 0x1000
iadv512_done:
    ret

iadv2048_:
    mov ax, 2048
    add [ide_buf_off], ax
    jnc iadv2048_done
    add word ptr [ide_buf_seg], 0x1000
iadv2048_done:
    ret

iread1ata_:
    call isellba_
    call idelay_
    call iwaitrdy_
    jc rio_fail
    mov dx, [ide_base]
    inc dx
    xor al, al
    out dx, al
    inc dx
    mov al, 1
    out dx, al
    mov al, [ide_lba]
    inc dx
    out dx, al
    mov al, [ide_lba+1]
    inc dx
    out dx, al
    mov al, [ide_lba+2]
    inc dx
    out dx, al
    inc dx
    inc dx
    mov al, 0x20
    out dx, al
    call iwaitdrq_
    jc rio_fail
    mov ax, [ide_buf_seg]
    mov es, ax
    mov di, [ide_buf_off]
    mov dx, [ide_base]
    mov cx, 256
rio_loop:
    in ax, dx
    stosw
    loop rio_loop
    call iadv512_
    mov dx, [ide_base]
    add dx, 7
    in al, dx
    test al, 0x01
    jnz rio_fail
    clc
    ret
rio_fail:
    stc
    ret

iwrite1ata_:
    call isellba_
    call idelay_
    call iwaitrdy_
    jc wio_fail
    mov dx, [ide_base]
    inc dx
    xor al, al
    out dx, al
    inc dx
    mov al, 1
    out dx, al
    mov al, [ide_lba]
    inc dx
    out dx, al
    mov al, [ide_lba+1]
    inc dx
    out dx, al
    mov al, [ide_lba+2]
    inc dx
    out dx, al
    inc dx
    inc dx
    mov al, 0x30
    out dx, al
    call iwaitdrq_
    jc wio_fail
    push ds
    mov ds, [ide_buf_seg]
    mov si, [ide_buf_off]
    mov dx, [ide_base]
    mov cx, 256
wio_loop:
    lodsw
    out dx, ax
    loop wio_loop
    pop ds
    call iadv512_
    mov dx, [ide_base]
    add dx, 7
    in al, dx
    test al, 0x01
    jnz wio_fail
    clc
    ret
wio_fail:
    stc
    ret

iread1atapi_:
    call iselplain_
    call idelay_
    call iwaitrdy_
    jc raio_fail
    mov dx, [ide_base]
    inc dx
    xor al, al
    out dx, al
    inc dx
    mov al, 8
    out dx, al
    xor ax, ax
    mov es, ax
    mov di, offset atapi_packet
    xor ax, ax
    mov cx, 12
    cld
    rep stosb
    mov si, offset atapi_packet
    mov byte ptr [si], 0x28
    mov al, [ide_lba+3]
    mov [si+2], al
    mov al, [ide_lba+2]
    mov [si+3], al
    mov al, [ide_lba+1]
    mov [si+4], al
    mov al, [ide_lba]
    mov [si+5], al
    mov byte ptr [si+8], 1
    mov dx, [ide_base]
    add dx, 7
    mov al, 0xA0
    out dx, al
    call iwaitdrq_
    jc raio_fail
    mov dx, [ide_base]
    mov si, offset atapi_packet
    mov cx, 6
raio_pktloop:
    lodsw
    out dx, ax
    loop raio_pktloop
    call iwaitdrq_
    jc raio_fail
    mov ax, [ide_buf_seg]
    mov es, ax
    mov di, [ide_buf_off]
    mov dx, [ide_base]
    mov cx, 1024
raio_loop:
    in ax, dx
    stosw
    loop raio_loop
    call iadv2048_
    mov dx, [ide_base]
    add dx, 7
    in al, dx
    test al, 0x01
    jnz raio_fail
    clc
    ret
raio_fail:
    stc
    ret

ireadsec_:
    mov ax, [ide_count]
    mov [ide_left], ax
    cmp word ptr [ide_left], 0
    je rsl_fail
rsl_loop:
    cmp byte ptr [ide_is_atapi], 0
    je rsl_ata
    call iread1atapi_
    jmp rsl_next
rsl_ata:
    call iread1ata_
rsl_next:
    jc rsl_fail
    add word ptr [ide_lba], 1
    adc word ptr [ide_lba+2], 0
    dec word ptr [ide_left]
    jnz rsl_loop
    clc
    ret
rsl_fail:
    stc
    ret

iwritesec_:
    cmp byte ptr [ide_is_atapi], 0
    jne wsl_fail
    mov ax, [ide_count]
    mov [ide_left], ax
    cmp word ptr [ide_left], 0
    je wsl_fail
wsl_loop:
    call iwrite1ata_
    jc wsl_fail
    add word ptr [ide_lba], 1
    adc word ptr [ide_lba+2], 0
    dec word ptr [ide_left]
    jnz wsl_loop
    clc
    ret
wsl_fail:
    stc
    ret

ireset_:
    mov dx, [ide_ctrl]
    mov al, 4
    out dx, al
    call idelay_
    call iwaitnb_
    mov dx, [ide_ctrl]
    mov al, 0
    out dx, al
    call idelay_
    call iwaitnb_
    ret

# Данные драйвера и INT13: лежат в RAM сегмента 0 по смещениям меток.
ide_channel: .byte 0
ide_drive: .byte 0
ide_is_atapi: .byte 0
sig_count: .byte 0
sig_lo: .byte 0
sig_mid: .byte 0
sig_hi: .byte 0
ide_base: .word 0
ide_ctrl: .word 0
ide_lba: .word 0
    .word 0
ide_count: .word 0
ide_left: .word 0
ide_buf_seg: .word 0
ide_buf_off: .word 0
saved_ds: .word 0
d13_err: .byte 0
d13_al: .byte 0
d13_drive: .byte 0
d13_head: .byte 0
d13_sector_m1: .byte 0
d13_write_flag: .byte 0
d13_dh: .byte 0
d13_ch: .byte 0
d13_cl: .byte 0
d13_dl: .byte 0
d13_cyl: .word 0
d13_heads: .word 0
d13_spt: .word 0
d13_total0: .word 0
d13_total1: .word 0
d13_total2: .word 0
d13_total3: .word 0
boot_media: .byte 0
boot_loadseg: .word 0
boot_sectors: .word 0
boot_sub: .word 0
boot_dst_seg: .word 0
boot_dst_off: .word 0
boot_src_off: .word 0
atapi_packet: .space 12


# ---------------------------------------------------------------------------
# IRQ0: таймер. Инкремент счётчика тиков BIOS в 40:6C, EOI.
# ---------------------------------------------------------------------------
timer_handler:
    push ax
    push ds
    mov ax, 0x0040
    mov ds, ax
    add word ptr [0x006C], 1
    jnz timer_eoi
    add word ptr [0x006E], 1
timer_eoi:
    mov al, 0x20
    out 0x20, al
    pop ds
    pop ax
    iret

# ---------------------------------------------------------------------------
# IRQ1: клавиатура. Читает сканкод, ведёт Shift, конвертирует, эхо на экран
# и кладёт пару (сканкод, ASCII) в кольцевой буфер 0x0520 (шаг 4, размер 64).
# ---------------------------------------------------------------------------
irq1_handler:
    push ax
    push bx
    push cx
    push dx
    push ds
    push es
    xor ax, ax
    mov ds, ax
    cld
    in al, 0x60
    mov bl, al
    cmp al, 0xE0
    je irq1_eoi
    cmp al, 0x2A
    je irq1_shift_set
    cmp al, 0x36
    je irq1_shift_set
    cmp al, 0xAA
    je irq1_shift_clr
    cmp al, 0xB6
    je irq1_shift_clr
    test al, 0x80
    jne irq1_eoi
    mov al, bl
    call convert_scancode
    test al, al
    jz irq1_eoi
    mov ah, 0x0E
    call video_teletype
    # AL вернула video_teletype как была (ASCII), BL — сканкод.
    mov bh, al
    mov si, [0x0500]
    add si, 0x0520
    mov [si], bl
    mov byte ptr [si+1], bh
    add word ptr [0x0500], 4
    cmp word ptr [0x0500], 64
    jb irq1_eoi
    mov word ptr [0x0500], 0
    jmp irq1_eoi
irq1_shift_set:
    mov byte ptr [0x0504], 1
    jmp irq1_eoi
irq1_shift_clr:
    mov byte ptr [0x0504], 0
irq1_eoi:
    mov al, 0x20
    out 0x20, al
    pop es
    pop ds
    pop dx
    pop cx
    pop bx
    pop ax
    iret

# AL = сканкод Set1 (make). Результат AL = ASCII или 0. DS=0 (флаг Shift).
# Сохраняет BX и DX.
convert_scancode:
    push bx
    push dx
    cmp al, 0x1C
    je cv_enter
    cmp al, 0x39
    je cv_space
    cmp al, 0x0E
    je cv_backspace
    cmp al, 0x01
    je cv_escape
    cmp al, 0x0B
    je cv_digit0
    cmp al, 0x02
    jb cv_letters
    cmp al, 0x0B
    ja cv_letters
    sub al, 2
    add al, 0x31
    jmp cv_done
cv_digit0:
    mov al, 0x30
    jmp cv_done
cv_enter:
    mov al, 0x0D
    jmp cv_done
cv_space:
    mov al, 0x20
    jmp cv_done
cv_backspace:
    mov al, 0x08
    jmp cv_done
cv_escape:
    mov al, 0x1B
    jmp cv_done
cv_letters:
    cmp al, 0x10
    je cv_q
    cmp al, 0x11
    je cv_w
    cmp al, 0x12
    je cv_e
    cmp al, 0x13
    je cv_r
    cmp al, 0x14
    je cv_t
    cmp al, 0x15
    je cv_y
    cmp al, 0x16
    je cv_u
    cmp al, 0x17
    je cv_i
    cmp al, 0x18
    je cv_o
    cmp al, 0x19
    je cv_p
    cmp al, 0x1E
    je cv_a
    cmp al, 0x1F
    je cv_s
    cmp al, 0x20
    je cv_d
    cmp al, 0x21
    je cv_f
    cmp al, 0x22
    je cv_g
    cmp al, 0x23
    je cv_h
    cmp al, 0x24
    je cv_j
    cmp al, 0x25
    je cv_k
    cmp al, 0x26
    je cv_l
    cmp al, 0x2C
    je cv_z
    cmp al, 0x2D
    je cv_x
    cmp al, 0x2E
    je cv_c
    cmp al, 0x2F
    je cv_v
    cmp al, 0x30
    je cv_b
    cmp al, 0x31
    je cv_n
    cmp al, 0x32
    je cv_m
    xor al, al
    jmp cv_done
cv_q: mov al, 0x71
    jmp cv_shift
cv_w: mov al, 0x77
    jmp cv_shift
cv_e: mov al, 0x65
    jmp cv_shift
cv_r: mov al, 0x72
    jmp cv_shift
cv_t: mov al, 0x74
    jmp cv_shift
cv_y: mov al, 0x79
    jmp cv_shift
cv_u: mov al, 0x75
    jmp cv_shift
cv_i: mov al, 0x69
    jmp cv_shift
cv_o: mov al, 0x6F
    jmp cv_shift
cv_p: mov al, 0x70
    jmp cv_shift
cv_a: mov al, 0x61
    jmp cv_shift
cv_s: mov al, 0x73
    jmp cv_shift
cv_d: mov al, 0x64
    jmp cv_shift
cv_f: mov al, 0x66
    jmp cv_shift
cv_g: mov al, 0x67
    jmp cv_shift
cv_h: mov al, 0x68
    jmp cv_shift
cv_j: mov al, 0x6A
    jmp cv_shift
cv_k: mov al, 0x6B
    jmp cv_shift
cv_l: mov al, 0x6C
    jmp cv_shift
cv_z: mov al, 0x7A
    jmp cv_shift
cv_x: mov al, 0x78
    jmp cv_shift
cv_c: mov al, 0x63
    jmp cv_shift
cv_v: mov al, 0x76
    jmp cv_shift
cv_b: mov al, 0x62
    jmp cv_shift
cv_n: mov al, 0x6E
    jmp cv_shift
cv_m: mov al, 0x6D
    jmp cv_shift
cv_shift:
    cmp byte ptr [0x0504], 0
    je cv_done
    cmp al, 0x61
    jb cv_done
    cmp al, 0x7A
    ja cv_done
    sub al, 0x20
cv_done:
    pop dx
    pop bx
    ret

# ---------------------------------------------------------------------------
# INT 16h: AH=00 ждать клавишу -> AX = сканкод<<8 | ASCII
# ---------------------------------------------------------------------------
keyboard_int16:
    cmp ah, 0x00
    je k_wait
    iret
k_wait:
    push bx
    push cx
    push dx
    push ds
    xor ax, ax
    mov ds, ax
k_poll:
    mov ax, [0x0500]
    cmp ax, [0x0502]
    jne k_pop
    in al, 0x64
    test al, 0x01
    jz k_poll
    in al, 0x60
    mov bl, al
    call convert_scancode
    mov ah, bl
    jmp k_out
k_pop:
    mov bx, [0x0502]
    add bx, 0x0520
    mov ah, [bx]
    mov al, [bx+1]
    add word ptr [0x0502], 4
    cmp word ptr [0x0502], 64
    jb k_out
    mov word ptr [0x0502], 0
k_out:
    pop ds
    pop dx
    pop cx
    pop bx
    iret

# ---------------------------------------------------------------------------
msg_post1:
    .ascii "SamPC BIOS stage5\r\n"
    .byte 0
msg_post2:
    .ascii "POST OK: PIT+PIC+PS2+VGA+PCI+IDE INIT\r\n"
    .byte 0
msg_prompt:
    .ascii "> "
    .byte 0
msg_noboot:
    .ascii "NO BOOTABLE DEVICE\r\n"
    .byte 0

    .org 0xFFF0
_reset_vector:
    .byte 0xEA
    .word _start
    .word 0xF000
