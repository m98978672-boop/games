# SamPC BIOS - код фазы 3: POST, PIC/PIT/PS2 init, INT 10h/12h/16h/1Ah,
# IRQ0 timer, IRQ1 keyboard echo. Сегмент F000h, org 0 (смещение = адрес в сегменте).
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
    mov word ptr [0x13*4],   offset disk_int13
    mov word ptr [0x13*4+2], 0xF000
    mov word ptr [0x16*4],   offset keyboard_int16
    mov word ptr [0x16*4+2], 0xF000
    mov word ptr [0x19*4],   offset bootstrap_handler
    mov word ptr [0x19*4+2], 0xF000
    mov word ptr [0x1A*4],   offset time_int1a
    mov word ptr [0x1A*4+2], 0xF000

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
    mov al, 0xFF
    out 0xA1, al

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
    mov ax, 640
    iret

# INT 13h: сброс диска работает, чтение секторов — Этап 4 (IDE).
disk_int13:
    cmp ah, 0x00
    je d_reset
    mov ah, 0x01
    stc
    iret
d_reset:
    xor ah, ah
    clc
    iret

# INT 19h: загрузка с диска появится на Этапе 4, пока честное сообщение.
bootstrap_handler:
    mov si, offset msg_noboot
    call print_str
boot_hang:
    hlt
    jmp boot_hang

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
    .ascii "SamPC BIOS stage3\r\n"
    .byte 0
msg_post2:
    .ascii "POST OK: PIT+PIC+PS2+VGA INIT\r\n"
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
