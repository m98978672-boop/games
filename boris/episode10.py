#!/usr/bin/env python3
# «Борис · Эпизод 10: Тень и сосиска» — ФИНАЛ сезона, три части, голос строго 1x.
# Ночь-стойка → общая сосиска → три силуэта на рассвете; все крюки сезона закрыты.
# Запуск: episode10.py 1|2|3 [shorts|preview]
import os, sys
import prologue as P

P.AUD = os.path.join(P.BASE, "audio_ep10")
P.SHORTS_DROP = set()
P.SHORTS_REPLACE = {}
P.RATE_SHORTS = 1.0

P.TEXTS = {
    "p10n1": "Дождь кончился к утру. Тень не кусала и не лаяла — она села у ворот и стала смотреть в темноту за ними. И Борис понял: это не охота. Это ожидание.",
    "p10c1": "У ворот — миска. Пустая, старая, чья-то. Тень легла рядом, как на посту. Я посмотрел на миску, потом на неё: понятно. Тут все кого-то ждут.",
    "p10n2": "Утром Борис вышел по делу. На столе — сосиска, в двери — щель. Он не крал: он брал по-катовски, с достоинством и без сожалений.",
    "p10n3": "Сосиску Борис положил ровно посередине между «моё» и «твоё» — и отошёл. Тень подходила долго, как подходят к доверию. А потом хвост качнулся. Один раз. Зато честно.",
    "p10c2": "Комочек сидел на скамейке с видом царя. Тень легла рядом и лизнула его в макушку — один раз, для знакомства. Я сел рядом: вот так, без слов, мы и стали семьёй.",
    "p10n4": "Человек заглянул в коробку и сказал: пусть будет Грей. Борис с крыши возразил: пусть будет Комочек. Малыш отзывается на оба — но бежит только на голос Бориса.",
    "p10n5": "Вечером у забора стояла вторая миска — полная до краёв. Тень спала у ступеней крыльца, уткнув нос в лапы. Дом сам выбирает, кому в нём жить. Иногда — лапами.",
    "p10c3": "Эта улица раньше была моим маршрутом. Теперь она дом. Комочек, Тень и я — три силуэта на рассвете. Пусть видит весь двор: мы дома.",
    "p10n6": "Ночью коробка светила тёплым квадратом: комочек спал дома. Борис свернулся рядом, а Тень — на крыльце. Так закончилась история о том, как кот вышел на обход — и вернулся с семьёй.",
}

P.CLIPS = list(P.TEXTS.keys())

P.ANIM = {k: 16.0 for k in range(66, 75)}
P.PREV_T = {k: 6.0 for k in range(66, 75)}


def setup(part):
    if part == 1:
        P.TMPNAME = "ep10p1"
        P.OUTNAMES = {"wide": "boris_ep10_part1.mp4", "shorts": "boris_ep10_part1_shorts.mp4"}
        P.TITLE = ("БОРИС", "ЭПИЗОД 10 · ТЕНЬ И СОСИСКА · ЧАСТЬ 1")
        P.STAMP_T = "ЭТО ОЖИДАНИЕ"
        P.END_T = ("ПРОДОЛЖЕНИЕ — В ЧАСТИ 2", "утро уже заняло сосиску")
        P.CLIPS = ["p10n1", "p10c1", "p10n2"]
        P.DEFS = [
            dict(k=66, lines=[("n", "p10n1")], pad_s=3.5,
                 ov=[("title", 0.25, 4.4, "out"), ("stamp", 5.0, 8.0, "anim")],
                 sfx=[("music", 0.0, .20, "loop"), ("night", 0.0, .16, "loop"),
                      ("wind", 2.0, .40, None), ("frr", 1.2, .30, None),
                      ("mew_q", 8.2, .34, None), ("sting_sad", 10.5, .45, None)]),
            dict(k=67, lines=[("c", "p10c1")], pad_s=3.5, ov=[],
                 sfx=[("night", 0.0, .16, "loop"), ("wind", 1.0, .35, None),
                      ("steps", 9.2, .36, None), ("steps", 10.0, .36, None),
                      ("steps", 10.8, .36, None), ("meow", 12.5, .40, None)]),
            dict(k=68, lines=[("n", "p10n2")], pad_s=3.5,
                 ov=[("end", -3.0, 99, "out")],
                 sfx=[("steps", 0.8, .34, None), ("steps", 1.6, .34, None),
                      ("rustle", 4.1, .40, None), ("pop", 5.2, .35, None),
                      ("steps", 8.2, .36, None), ("steps", 9.0, .36, None),
                      ("sting_up", 11.0, .45, None)]),
        ]
    elif part == 2:
        P.TMPNAME = "ep10p2"
        P.OUTNAMES = {"wide": "boris_ep10_part2.mp4", "shorts": "boris_ep10_part2_shorts.mp4"}
        P.TITLE = ("БОРИС", "ЭПИЗОД 10 · ТЕНЬ И СОСИСКА · ЧАСТЬ 2")
        P.STAMP_T = "ОБЩАЯ СОСИСКА"
        P.END_T = ("ПРОДОЛЖЕНИЕ — В ЧАСТИ 3", "вечер принесёт вторую миску")
        P.CLIPS = ["p10n3", "p10c2", "p10n4"]
        P.DEFS = [
            dict(k=69, lines=[("n", "p10n3")], pad_s=3.0,
                 ov=[("title", 0.25, 4.4, "out"), ("stamp", 5.0, 8.0, "anim")],
                 sfx=[("music", 0.0, .22, "loop"), ("street", 0.0, .12, "loop"),
                      ("birds", 1.5, .30, None), ("steps", 1.0, .36, None),
                      ("steps", 5.8, .34, None), ("rustle", 7.6, .40, None),
                      ("sting_up", 9.3, .50, None)]),
            dict(k=70, lines=[("c", "p10c2")], pad_s=3.0, ov=[],
                 sfx=[("birds", 0.5, .30, None), ("birds", 3.0, .26, None),
                      ("purr_soft", 6.0, .45, None), ("meow_happy", 8.2, .40, None),
                      ("mew_q", 9.5, .34, None)]),
            dict(k=71, lines=[("n", "p10n4")], pad_s=3.0,
                 ov=[("end", -3.0, 99, "out")],
                 sfx=[("rustle", 1.0, .35, None), ("mew_q", 3.0, .34, None),
                      ("purr", 6.0, .45, None), ("meow_happy", 9.0, .40, None),
                      ("sting_up", 11.5, .45, None)]),
        ]
    else:
        P.TMPNAME = "ep10p3"
        P.OUTNAMES = {"wide": "boris_ep10_part3.mp4", "shorts": "boris_ep10_part3_shorts.mp4"}
        P.TITLE = ("БОРИС", "ЭПИЗОД 10 · ТЕНЬ И СОСИСКА · ЧАСТЬ 3")
        P.STAMP_T = "МЫ ДОМА"
        P.END_T = ("ФИНАЛ СЕЗОНА", "спасибо, что были с Борисом")
        P.CLIPS = ["p10n5", "p10c3", "p10n6"]
        P.DEFS = [
            dict(k=72, lines=[("n", "p10n5")], pad_s=3.0,
                 ov=[("title", 0.25, 4.4, "out"), ("stamp", 5.0, 8.0, "anim")],
                 sfx=[("music", 0.0, .20, "loop"), ("night", 0.0, .16, "loop"),
                      ("clink", 1.6, .35, None), ("purr_soft", 4.0, .45, None),
                      ("birds", 8.0, .18, None)]),
            dict(k=73, lines=[("c", "p10c3")], pad_s=3.0, ov=[],
                 sfx=[("street", 0.0, .14, "loop"), ("birds", 2.0, .30, None),
                      ("birds", 5.0, .26, None), ("purr", 7.0, .45, None),
                      ("sting_up", 10.0, .50, None)]),
            dict(k=74, lines=[("n", "p10n6")], pad_s=3.5,
                 ov=[("end", -3.5, 99, "out")],
                 sfx=[("night", 0.0, .16, "loop"), ("purr", 1.5, .50, None),
                      ("purr_soft", 6.0, .45, None), ("music", 8.0, .30, "loop"),
                      ("meow_happy", 10.5, .35, None)]),
        ]


if __name__ == "__main__":
    part = int(sys.argv[1]) if len(sys.argv) > 1 else 1
    setup(part)
    arg = sys.argv[2] if len(sys.argv) > 2 else "shorts"
    if arg == "preview":
        P.preview("shorts")
    else:
        P.build(arg)
