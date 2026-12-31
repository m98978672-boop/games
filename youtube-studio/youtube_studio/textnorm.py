"""Нормализация русского текста перед озвучкой: «без ошибок в речи».

Что исправляем:
  * числа → словами (5 → «пять», 2015 → «две тысячи пятнадцать», 3,5 → «три запятая пять»);
  * годы: «в 2015 году» → «в две тысячи пятнадцатый год», «1999-м» → «тысяча девятьсот девяносто девятый»;
  * сокращения и единицы: «т.д.» → «так далее», «км» → «километров», «%» → «процентов» и т.п.;
  * тире/многоточия → паузы (запятая/точка), лишние кавычки и пробелы — долой.

Субтитры при этом показывают исходный текст (с цифрами) — «озвучено» и «на экране» могут различаться.
"""
from __future__ import annotations

import re

_ONES_M = ("", "один", "два", "три", "четыре", "пять", "шесть", "семь", "восемь", "девять",
           "десять", "одиннадцать", "двенадцать", "тринадцать", "четырнадцать", "пятнадцать",
           "шестнадцать", "семнадцать", "восемнадцать", "девятнадцать")
_ONES_F = ("", "одна", "две", "три", "четыре", "пять", "шесть", "семь", "восемь", "девять",
           "десять", "одиннадцать", "двенадцать", "тринадцать", "четырнадцать", "пятнадцать",
           "шестнадцать", "семнадцать", "восемнадцать", "девятнадцать")
_TENS = ("", "", "двадцать", "тридцать", "сорок", "пятьдесят", "шестьдесят", "семьдесят", "восемьдесят", "девяносто")
_HUNDREDS = ("", "сто", "двести", "триста", "четыреста", "пятьсот", "шестьсот", "семьсот", "восемьсот", "девятьсот")
_ORD_ONES = ("", "первый", "второй", "третий", "четвёртый", "пятый", "шестой", "седьмой", "восьмой", "девятый",
             "десятый", "одиннадцатый", "двенадцатый", "тринадцатый", "четырнадцатый", "пятнадцатый",
             "шестнадцатый", "семнадцатый", "восемнадцатый", "девятнадцатый")
_ORD_TENS = ("", "", "двадцатый", "тридцатый", "сороковой", "пятидесятый", "шестидесятый", "семидесятый",
             "восьмидесятый", "девяностый")
_ORD_HUNDREDS = ("", "сотый", "двухсотый", "трёхсотый", "четырёхсотый", "пятисотый", "шестисотый",
                 "семисотый", "восьмисотый", "девятисотый")

_UNIT_WORD = {"тыс": "тысяч", "млн": "миллионов", "млрд": "миллиардов"}

_DIGIT_WORDS = ("ноль", "один", "два", "три", "четыре", "пять", "шесть", "семь", "восемь", "девять")


def _digit_by_digit(digits: str) -> str:
    """Дробная часть читается по цифрам: «,14» → «запятая один четыре», «,05» → «запятая ноль пять».

    Читать «3,14» как «три запятая четырнадцать» — ошибка: так 3,05 превращается в 3,5,
    а «ноль пять» и «пять» звучат одинаково и зритель слышит другое число.
    """
    return " ".join(_DIGIT_WORDS[int(ch)] for ch in digits if ch.isdigit()) or "ноль"


def _decimal(int_raw: str, frac_raw: str) -> str:
    """«3,5» → «три запятая пять», «12,05» → «двенадцать запятая ноль пять»."""
    whole = num2words(int(int_raw or 0))
    return f"{whole} запятая {_digit_by_digit(frac_raw)}"

# единицы измерения — только после числа (порядок важен: «млн» раньше «мл», «мл» раньше «м»)
_UNIT_AFTER_DIGIT: list[tuple[str, str]] = [
    (r"(?<=\d)\s?км/ч", " километров в час"),
    (r"(?<=\d)\s?м/с", " метров в секунду"),
    (r"(?<=\d)\s?км\b", " километров"),
    (r"(?<=\d)\s?см\b", " сантиметров"),
    (r"(?<=\d)\s?мм\b", " миллиметров"),
    (r"(?<=\d)\s?кг\b", " килограммов"),
    (r"(?<=\d)\s?мл\b", " миллилитров"),
    (r"(?<=\d)\s?л\b", " литров"),
    (r"(?<=\d)\s?м\b", " метров"),
    (r"(?<=\d)\s?с\b", " секунд"),
    (r"(?<=\d)\s?г\b", " граммов"),
    (r"(?<=\d)\s?°C", " градусов Цельсия"),
    (r"(?<=\d)\s?°", " градусов"),
    (r"(?<=\d)\s?%", " процентов"),
]

_ABBREV: list[tuple[str, str]] = [
    (r"\bт\.\s?д\.", "так далее"),
    (r"\bт\.\s?п\.", "и тому подобное"),
    (r"\bт\.\s?е\.", "то есть"),
    (r"\bдр\.", "другие"),
    (r"\bпроф\.", "профессор"),
    (r"\bакад\.", "академик"),
    (r"\bим\.", "имени"),
    (r"\bок\.", "около"),
    (r"\bрис\.", "рисунок"),
    (r"\bстр\.", "страница"),
    (r"\bгг\.", "годов"),
    (r"\bвв\.", "века"),
    (r"\bдо н\.\s?э\.", "до нашей эры"),
    (r"\bн\.\s?э\.", "нашей эры"),
    (r"\bруб\.", "рублей"),
    (r"\bдолл\.", "долларов"),
    (r"\bсек\.", "секунд"),
    (r"\bмин\.", "минут"),
    (r"\bч\.", "часов"),
]

_YEAR_WORD_RE = re.compile(r"(?<!\d)(19\d{2}|20\d{2})\s*(?:-м\s*)?(году|года|год|г\.)(?!\w)", re.IGNORECASE)
_BARE_YEAR_RE = re.compile(r"(?<!\d)(19\d{2}|20\d{2})(?!\d)")


def _under_1000(n: int, feminine: bool = False) -> str:
    out: list[str] = []
    h, rest = divmod(n, 100)
    if h:
        out.append(_HUNDREDS[h])
    if rest < 20:
        out.append((_ONES_F if feminine else _ONES_M)[rest])
    else:
        t, u = divmod(rest, 10)
        out.append(_TENS[t])
        if u:
            out.append((_ONES_F if feminine else _ONES_M)[u])
    return " ".join(x for x in out if x)


def _plural(n: int, one: str, few: str, many: str) -> str:
    n = abs(n) % 100
    if 11 <= n <= 19:
        return many
    n %= 10
    if n == 1:
        return one
    if 2 <= n <= 4:
        return few
    return many


def _ordinal_last_two(r: int) -> str:
    """Порядковое для остатка 1…99: 15 → «пятнадцатый», 99 → «девяносто девятый»."""
    if r < 20:
        return _ORD_ONES[r]
    t, u = divmod(r, 10)
    if not u:
        return _ORD_TENS[t]
    return f"{_TENS[t]} {_ORD_ONES[u]}"


def ordinal_year(y: int) -> str:
    """Год порядковым числительным: 2015 → «две тысячи пятнадцатый», 1999 → «тысяча девятьсот девяносто девятый»."""
    y = int(y)
    th, rest = divmod(y, 1000)
    if rest == 0:
        if th == 1:
            return "тысячный"
        if th == 2:
            return "двухтысячный"
        return f"{_under_1000(th)}-тысячный"
    parts: list[str] = []
    if th == 1:
        parts.append("тысяча")
    elif th == 2:
        parts.append("две тысячи")
    elif th > 2:
        parts.append(f"{_under_1000(th)} {_plural(th, 'тысяча', 'тысячи', 'тысяч')}")
    h, r = divmod(rest, 100)
    if h:
        parts.append(_ORD_HUNDREDS[h] if not r else _HUNDREDS[h])
    if r:
        parts.append(_ordinal_last_two(r))
    return " ".join(parts)


def num2words(value: int, feminine: bool = False) -> str:
    """Число → словами (кардинальные, 0 … 999 999 999)."""
    n = int(abs(value))
    if n == 0:
        return "ноль"
    parts: list[str] = []
    millions, rest = divmod(n, 1_000_000)
    thousands, rest = divmod(rest, 1000)
    if millions:
        parts.append(_under_1000(millions))
        parts.append(_plural(millions, "миллион", "миллиона", "миллионов"))
    if thousands == 1:
        parts.append("тысяча")
    elif thousands > 1:
        parts.append(_under_1000(thousands, feminine=True))
        parts.append(_plural(thousands, "тысяча", "тысячи", "тысяч"))
    if rest:
        parts.append(_under_1000(rest, feminine=feminine and not thousands and not millions))
    return " ".join(parts)


_NUM_RE = re.compile(r"\d+")


def normalize(text: str) -> str:
    """Готовит текст к озвучке: числа словами, сокращения и единицы раскрыты, паузы расставлены."""
    s = str(text or "")
    if not s.strip():
        return ""
    # 0) группы цифр через пробел: «2 000 000» → «2000000»
    s = re.sub(r"(?<=\d)[\s\u00a0](?=\d{3}(?!\d))", "", s)
    # 0.5) знак «минус» прямо перед числом: «−3,5 °C» → «минус три запятая пять градусов».
    # Тире с пробелом («Итог — 2015 год») и диапазоны («2010-2015») не трогаем.
    s = re.sub(r"(?<![\w\d])[−–—-](?=\d)", "минус ", s)
    # 1) годы с «год/году/года/-м» → порядковое числительное
    def _year_word(m: re.Match[str]) -> str:
        y = int(m.group(1))
        tail = m.group(2).lower()
        if tail in ("году", "год", "г."):
            return f"{ordinal_year(y)} год"
        if tail == "года":
            return f"{ordinal_year(y)} год"
        return ordinal_year(y)

    s = _YEAR_WORD_RE.sub(_year_word, s)
    s = re.sub(r"(?<!\d)(19\d{2}|20\d{2})-\s?м\b", lambda m: ordinal_year(int(m.group(1))), s, flags=re.IGNORECASE)
    # 1.5) миллионы/миллиарды/тысячи — с правильным окончанием (2 миллиона, 5 миллионов)

    def _big(m: re.Match[str]) -> str:
        num_raw = m.group(1)
        n = int(num_raw.split(",")[0])
        raw_unit = m.group(2).lower()
        if raw_unit.startswith("млн"):
            unit = "млн"
        elif raw_unit.startswith("млр"):
            unit = "млрд"
        else:
            unit = "тыс"
        forms = {
            "млн": ("миллион", "миллиона", "миллионов"),
            "млрд": ("миллиард", "миллиарда", "миллиардов"),
            "тыс": ("тысяча", "тысячи", "тысяч"),
        }[unit]
        word = num2words(n, feminine=(unit == "тыс"))
        if "," in num_raw:
            int_raw, _, tail = num_raw.partition(",")
            # «1,25 млн» → «один запятая два пять миллиона»: дробь — родительный единственного
            word = _decimal(int_raw, tail)
            return f"{word} {forms[1]}"
        return f"{word} {_plural(n, *forms)}"

    s = re.sub(r"(\d+(?:,\d+)?)\s?(млн|млрд|тыс[а-яё]*)\.?(?=[\s,.;]|$)", _big, s, flags=re.IGNORECASE)
    # 2) единицы измерения и проценты (пока рядом цифры)
    for pat, repl in _UNIT_AFTER_DIGIT:
        s = re.sub(pat, repl, s)
    # 3) десятичные: 3,5 → «три запятая пять», 12,05 → «двенадцать запятая ноль пять»
    s = re.sub(r"(\d+),(\d+)", lambda m: _decimal(m.group(1), m.group(2)), s)
    # 4) сокращения
    for pat, repl in _ABBREV:
        s = re.sub(pat, repl, s, flags=re.IGNORECASE)
    # 4.5) «и т.п.» → «и тому подобное» (без задвоенного «и и»)
    s = re.sub(r"\bи\s+и\s+(?=тому\b)", "и ", s, flags=re.IGNORECASE)
    # 5) остальные числа (в т.ч. годы без слова «год»)
    s = _NUM_RE.sub(lambda m: num2words(int(m.group(0))), s)
    # 6) паузы вместо тире/многоточий, лишние знаки — долой
    s = s.replace("…", ". ").replace("...", ". ")
    s = re.sub(r"(?<![,.!?;:])\s*[—–]\s*", ", ", s)
    s = re.sub(r"[«»\"„“]", "", s)
    s = re.sub(r"\s*-\s+", ", ", s)
    s = re.sub(r"\s+([,.!?;:])", r"\1", s)
    s = re.sub(r"([,.!?;:])\1+", r"\1", s)
    s = re.sub(r"\s{2,}", " ", s).strip()
    return s


def split_sentences(text: str) -> list[str]:
    """Делит текст на предложения (для пауз между фразами)."""
    s = str(text or "").strip()
    if not s:
        return []
    parts = re.split(r"(?<=[.!?…])\s+", s)
    return [p.strip() for p in parts if p.strip()]