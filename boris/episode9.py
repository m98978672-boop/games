#!/usr/bin/env python3
# «Борис · Эпизод 9: Комочек и Тень» — ПРЕДФИНАЛ, ТРИ ЧАСТИ, голос строго 1x.
# Весна: находка котёнка → коробка-дом принимает его → гроза и крюк финала.
# Запуск: episode9.py 1|2|3 [shorts|preview]
import os, sys
import prologue as P
import build as B
from PIL import Image

P.AUD = os.path.join(P.BASE, "audio_ep9")
P.SHORTS_DROP = set()
P.SHORTS_REPLACE = {}
P.RATE_SHORTS = 1.0

P.TEXTS = {
    "p9n1": "Весна пришла тихо: сначала капель, потом лужи, потом запах мокрой земли. Борис вышел на утренний обход — и услышал: под скамейкой кто-то очень маленький и очень голодный.",
    "p9c1": "Так. Комочек. Серый, мокрый, сердитый. Шипит на меня, как чайник. Чайник я уважаю: он хоть и шипит, но греет. Пойдём, что ли, комочек.",
    "p9n2": "Домой комочек шёл сам — гордо, через лужу, по своим делам. Борис шёл сзади и делал вид, что просто гуляет. Дверь человек оставил приоткрытой. Везение? Нет: примета.",
    "p9n3": "Коробку малышу показали торжественно, как документ. Комочек обошёл дом кругом, проверил клапаны и сел внутрь с лицом «я тут всегда жил». Знакомое лицо, кстати.",
    "p9c2": "Гроза пришла ночью. Комочек улетел из коробки раньше грома — молнией, под стол. Я лёг рядом: охрана. Гром громом, а охрана по расписанию.",
    "p9n4": "Ветер распахнул дверь в самую чёрную грозу. Когда Борис досчитал до двух, комочка уже не было: только мокрый след через порог — и ночь за дверью.",
    "p9n5": "Ночь встретила дождём по спине. След комочка вёл через лужи, мимо скамейки, к старому сараю — туда, где во дворе не любят чужих.",
    "p9c3": "Нашёл я его на сарае: мокрый, тощий, держится за крышу когтями и за жизнь — усами. Прыгай, говорю. Прыгнул. Держу. Теперь держу.",
    "p9n6": "До дома было десять шагов и один поворот. Между ними встал тот, кого во дворе звали просто Тень.",
    "p9c4": "Комочек за спиной. Окно горит. Тень не рычит — ждёт. Ну что ж, Тень. Подожди.",
}

P.CLIPS = list(P.TEXTS.keys())

P.ANIM = {57: 16.0, 58: 16.0, 59: 16.0, 60: 16.0, 61: 16.0, 62: 16.0, 63: 16.0, 64: 16.0, 65: 16.0}

P.PREV_T = {57: 6.0, 58: 6.0, 59: 6.0, 60: 6.0, 61: 6.0, 62: 6.0, 63: 6.0, 64: 6.0, 65: 6.0}


def _flash_plates():
    for m in ("shorts", "wide"):
        d = os.path.join(B.TMP, P.TMPNAME + "_" + m)
        os.makedirs(d, exist_ok=True)
        for name, a in (("flash", 130), ("flash2", 80)):
            p = os.path.join(d, name + ".png")
            if os.path.exists(p):
                continue
            w, h = (1080, 1920) if m == "shorts" else (1920, 1080)
            im = Image.new("RGBA", (w, h), (235, 240, 250, a))
            im.save(p)


def setup(part):
    if part == 1:
        P.TMPNAME = "ep9p1"
        P.OUTNAMES = {"wide": "boris_ep09_part1.mp4", "shorts": "boris_ep09_part1_shorts.mp4"}
        P.TITLE = ("БОРИС", "ЭПИЗОД 9 · КОМОЧЕК И ТЕНЬ · ЧАСТЬ 1")
        P.STAMP_T = "КОМОЧЕК НАЙДЕН"
        P.END_T = ("ПРОДОЛЖЕНИЕ — В ЧАСТИ 2", "дверь уже приоткрыта")
        P.CLIPS = ["p9n1", "p9c1", "p9n2"]
        P.DEFS = [
            dict(k=57, lines=[("n", "p9n1")], pad_s=3.0,
                 ov=[("title", 0.25, 4.4, "out"), ("stamp", 5.0, 8.0, "anim")],
                 sfx=[("music", 0.0, .24, "loop"), ("street", 0.0, .14, "loop"), ("birds", 1.2, .30, None),
                      ("clink", 2.2, .30, None), ("clink", 3.1, .30, None), ("clink", 4.0, .30, None),
                      ("steps", 4.6, .40, None), ("steps", 5.8, .40, None), ("mew", 10.3, .38, None),
                      ("mew_q", 11.1, .34, None)]),
            dict(k=58, lines=[("c", "p9c1")], pad_s=3.5, ov=[],
                 sfx=[("mew_q", 0.8, .34, None), ("frr", 1.6, .35, None), ("mew_q", 2.6, .34, None),
                      ("frr", 3.4, .35, None), ("mew", 9.6, .40, None), ("purr_soft", 10.8, .40, None),
                      ("mew_q", 12.2, .34, None)]),
            dict(k=59, lines=[("n", "p9n2")], pad_s=3.5,
                 ov=[("end", -3.0, 99, "out")],
                 sfx=[("steps", 0.8, .38, None), ("steps", 1.6, .38, None), ("steps", 2.4, .38, None),
                      ("mew_q", 3.2, .34, None), ("steps", 4.4, .38, None), ("mew", 7.4, .40, None),
                      ("sting_up", 9.6, .50, None)]),
        ]
    elif part == 2:
        P.TMPNAME = "ep9p2"
        P.OUTNAMES = {"wide": "boris_ep09_part2.mp4", "shorts": "boris_ep09_part2_shorts.mp4"}
        P.TITLE = ("БОРИС", "ЭПИЗОД 9 · КОМОЧЕК И ТЕНЬ · ЧАСТЬ 2")
        P.STAMP_T = "КОРОБКА НА ТРОИХ"
        P.END_T = ("ПРОДОЛЖЕНИЕ — В ЧАСТИ 3", "гроза уже у дверей")
        P.CLIPS = ["p9n3", "p9c2", "p9n4"]
        P.DEFS = [
            dict(k=60, lines=[("n", "p9n3")], pad_s=4.0,
                 ov=[("title", 0.25, 4.4, "out"), ("stamp", 5.0, 8.0, "anim")],
                 sfx=[("music", 0.0, .24, "loop"), ("steps", 1.0, .36, None), ("steps", 1.8, .36, None),
                      ("rustle", 3.0, .45, None), ("pop", 6.55, .40, None), ("mew_q", 7.6, .34, None),
                      ("meow_happy", 8.6, .45, None), ("purr_soft", 10.4, .40, None)]),
            dict(k=61, lines=[("c", "p9c2")], pad_s=4.0,
                 ov=[("flash", 3.95, 4.12, "fx"), ("flash2", 9.0, 9.12, "fx")],
                 sfx=[("music", 0.0, .20, "loop"), ("night", 0.0, .16, "loop"), ("wind", 3.9, .50, None),
                      ("knock", 4.0, .50, None), ("pop", 4.15, .40, None), ("steps", 5.6, .36, None),
                      ("steps", 6.4, .36, None), ("purr", 8.0, .50, None), ("purr_soft", 10.6, .45, None)]),
            dict(k=62, lines=[("n", "p9n4")], pad_s=4.0,
                 ov=[("flash", 4.9, 5.08, "fx"), ("end", -3.0, 99, "out")],
                 sfx=[("wind", 0.0, .20, "loop"), ("rain", 0.0, .16, "loop"), ("creak", 2.1, .60, None),
                      ("wind", 3.0, .55, None), ("knock", 4.95, .50, None), ("mew_q", 5.1, .34, None),
                      ("steps", 5.4, .34, None), ("steps", 5.8, .34, None), ("steps", 6.6, .34, None),
                      ("steps", 7.0, .34, None), ("meow", 7.6, .45, None), ("sting_sad", 10.0, .50, None)]),
        ]
    else:
        P.TMPNAME = "ep9p3"
        P.OUTNAMES = {"wide": "boris_ep09_part3.mp4", "shorts": "boris_ep09_part3_shorts.mp4"}
        P.TITLE = ("БОРИС", "ЭПИЗОД 9 · КОМОЧЕК И ТЕНЬ · ЧАСТЬ 3")
        P.STAMP_T = "ТЕПЕРЬ ДЕРЖУ"
        P.END_T = ("ПРОДОЛЖЕНИЕ — В ФИНАЛЕ", "Тень ждёт у ворот, окно горит")
        P.CLIPS = ["p9n5", "p9c3", "p9n6", "p9c4"]
        P.DEFS = [
            dict(k=63, lines=[("n", "p9n5")], pad_s=3.5,
                 ov=[("title", 0.25, 4.4, "out")],
                 sfx=[("music", 0.0, .20, "loop"), ("rain", 0.0, .18, "loop"), ("wind", 0.0, .12, "loop"),
                      ("steps", 1.0, .36, None), ("steps", 1.7, .36, None), ("steps", 2.4, .36, None),
                      ("mew_q", 6.0, .34, None), ("mew_q", 8.4, .34, None), ("meow", 11.2, .45, None)]),
            dict(k=64, lines=[("c", "p9c3")], pad_s=3.5, ov=[],
                 sfx=[("rain", 0.0, .16, "loop"), ("steps", 0.8, .36, None), ("pop", 2.05, .40, None),
                      ("mew_q", 3.0, .34, None), ("mew_q", 4.4, .34, None), ("rustle", 5.5, .40, None),
                      ("knock", 6.25, .40, None), ("purr", 7.4, .50, None), ("sting_up", 9.0, .50, None)]),
            dict(k=65, lines=[("n", "p9n6"), ("c", "p9c4")], pad_s=3.0,
                 ov=[("flash", 7.9, 8.10, "fx"), ("end", -3.0, 99, "out")],
                 sfx=[("rain", 0.0, .18, "loop"), ("wind", 0.0, .14, "loop"), ("steps", 1.0, .36, None),
                      ("steps", 1.8, .36, None), ("wind", 7.9, .60, None), ("knock", 8.0, .55, None),
                      ("steps", 8.6, .40, None), ("steps", 9.2, .40, None), ("frr", 9.8, .40, None),
                      ("sting_sad", 11.5, .55, None)]),
        ]
    _flash_plates()


if __name__ == "__main__":
    part = int(sys.argv[1]) if len(sys.argv) > 1 else 1
    setup(part)
    arg = sys.argv[2] if len(sys.argv) > 2 else "shorts"
    if arg == "preview":
        P.preview("shorts")
    else:
        P.build(arg)
