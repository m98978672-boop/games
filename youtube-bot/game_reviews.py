"""Source-grounded reviews of real games using public external store/review data.

Qwen chooses which externally sourced game and verified facts to discuss. The
rendered description carries the URLs so viewers can copy and inspect them.
"""
from __future__ import annotations

import hashlib
import json
import re
from decimal import Decimal
import sys
from pathlib import Path
from typing import Any, Iterable, Mapping

from script_contract import _extract_json, generate_with_qwen
from speech_policy import speech_excerpt

ROOT = Path(__file__).resolve().parents[1]
CATALOG_PATH = ROOT / "youtube-bot" / "data" / "community-games.json"
SYSTEM_PROMPT = """Ты — редактор русскоязычного канала об играх из Steam и других внешних источников.
Выбери одну реальную игру из переданного списка Steam и ровно две особенности (только точные
feature_id из внешних источников). Не выдумывай игровой процесс, отзывы, производительность,
доступность, цены, платформы, сюжет или другие факты, которых нет в источниках. Оценка —
субъективная оценка по опубликованным данным, а не результат личного прохождения. Перед выбором
оценки сопоставь конкретные сильные стороны, возможные ограничения и полноту сведений. Используй
весь диапазон целых чисел от 1 до 10, не выбирай одну и ту же оценку по шаблону. Не делай выводы
о качестве игры, если источников недостаточно; не выдумывай отсутствующий личный опыт. Укажи
возможный минус только как гипотезу («может не подойти…») и привяжи к одному feature_id.
Озвучиваемый текст напиши естественным русским языком кириллицей; английское название игры
не вставляй в реплики, если можно произнести его русским описанием. Не заявляй, что ты лично
играл. Пиши без оскорблений и кликбейта. Ссылки на источники добавит программа отдельно.
Никогда не выбирай игру из recent_game_ids. Верни только JSON по схеме:
{"schema_version":1,"game_id":"id из списка Steam","selected_feature_ids":["точные feature-id","точные feature-id"],"possible_minus":"короткая осторожная гипотеза до 100 символов","minus_feature_id":"точный feature-id","idea_score":"число от 1 до 10 с максимум одним десятичным знаком","hook":"короткий крючок до 100 символов"}
"""



def parse_idea_score(raw):
    if type(raw) not in (int, float, str) or not re.fullmatch(r'(?:[1-9]|10)(?:[.,]\d)?', str(raw).strip()):
        raise ValueError('idea_score must be from 1 to 10 with at most one decimal place; refusing to invent a rating')
    value = Decimal(str(raw).strip().replace(',', '.'))
    if not Decimal(1) <= value <= Decimal(10):
        raise ValueError('idea_score must be from 1 to 10; refusing to invent a rating')
    return int(value) if value == value.to_integral_value() else float(value)


def score_label(raw):
    return f'{parse_idea_score(raw):.1f}'.replace('.', ',')


def _russian_ratio(text: str) -> float:
    letters = [char for char in text if char.isalpha()]
    return sum("\u0400" <= char <= "\u04ff" for char in letters) / len(letters) if letters else 0.0


def load_game_catalog(path: Path = CATALOG_PATH) -> list[dict[str, Any]]:
    """Read the public site catalog; reject malformed/duplicate game records."""
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise RuntimeError(f"Games catalog could not be read: {path}") from exc
    games = payload.get("games") if isinstance(payload, dict) else None
    if not isinstance(games, list) or not games:
        raise ValueError("Games catalog has no games")
    result: list[dict[str, Any]] = []
    seen: set[str] = set()
    for entry in games:
        if not isinstance(entry, dict):
            continue
        game_id = str(entry.get("id", "")).strip()
        title = str(entry.get("title", "")).strip()
        features = entry.get("features")
        if not game_id or game_id in seen or not title or not isinstance(features, list) or not features:
            continue
        clean_features = [str(feature).strip() for feature in features if str(feature).strip()]
        if len(clean_features) < 2:
            continue
        seen.add(game_id)
        result.append({
            "id": game_id,
            "title": title[:100],
            "subtitle": str(entry.get("subtitle", ""))[:300],
            "description": str(entry.get("description", ""))[:1400],
            "version": str(entry.get("version", ""))[:80],
            "features": clean_features[:12],
            "source": f"youtube-bot/data/community-games.json#{game_id}",
            "public_url": f"https://m98978672-boop.github.io/games/{game_id}/",
        })
    if not result:
        raise ValueError("Games catalog contains no valid game entries")
    return result


def build_review_messages(
    games: Iterable[Mapping[str, Any]],
    *,
    recent_game_ids: Iterable[str] = (),
    seed: str = "",
) -> list[dict[str, str]]:
    candidates = []
    for game in games:
        features = game.get("features", [])
        candidates.append({
            "id": str(game.get("id", "")),
            "title": str(game.get("title", "")),
            "subtitle": str(game.get("subtitle", "")),
            "description": str(game.get("description", ""))[:1400],
            "version": str(game.get("version", "")),
            "price_context": steam_price_note(game),
            "release_context": steam_release_note(game),
            "features": [
                {"feature_id": f"{game['id']}-f{i + 1}", "text": str(feature)}
                for i, feature in enumerate(features[:12])
            ],
        })
    request = {
        "catalog": candidates,
        "recent_game_ids": list(recent_game_ids)[-12:],
        "seed": seed[:80],
        "instructions": (
            "Сделай редакционный план русскоязычного обзора одной внешней игры. Выбери две "
            "feature_id из предоставленных источников; не подменяй реальные игры локальным каталогом. "
            "Возможный минус — только осторожная гипотеза, не утверждение о тестировании. "
            "Не повторяй недавнюю игру, кроме случая, когда источник не дал альтернатив. "
            "Объясни, что предлагает игра, только по описанию. При оценке идеи учитывай доступные "
            "описание, отзывы, цену и дату, но не выдумывай недостающие данные и не заявляй, "
            "что проверил соотношение цены и качества без игрового опыта. Оценка субъективна и предварительна. "
            "Все реплики — по-русски."
        ),
    }
    return [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": json.dumps(request, ensure_ascii=False)},
    ]


def spoken_feature(text: str) -> str:
    """Remove machine-readable source labels from speech, not from evidence."""
    text = re.sub(r'\s+', ' ', str(text)).strip()
    replacements = (
        (r'^Описание Steam:\s*', ''),
        (r'^Жанры, указанные в Steam:\s*', 'Жанры игры: '),
        (r'^Платформы из карточки Steam:\s*', 'Указанные платформы: '),
        (r'^Отзывы Steam:\s*', 'Отзывы игроков в Стиме: '),
        (r'^Дата релиза из Steam:\s*', 'Указанная дата выхода: '),
        (r'^Разработчик в карточке Steam:\s*', 'Разработчик: '),
    )
    for pattern, replacement in replacements:
        text = re.sub(pattern, replacement, text, flags=re.IGNORECASE)
    return text


def make_review_title(game_title: str, *, video_format: str = 'short') -> str:
    """Build a clear bounded title without invented claims or cut-off suffixes."""
    if video_format not in {'short', 'long'}:
        raise ValueError('Unknown review format')
    title = re.sub(r'[\x00-\x1f\x7f-\x9f\u200e\u200f\u202a-\u202e\u2066-\u2069]', ' ', str(game_title))
    title = re.sub(r'\s+', ' ', title).strip()
    if not title or re.search(r'https?://|www\.', title, re.I):
        raise ValueError('Game title is empty or contains a link')
    prefix = 'ИИ-обзор: ' if video_format == 'short' else 'Полный обзор: '
    budget = 100 - len(prefix)
    if len(title.encode('utf-16-le')) // 2 > budget:
        head = ''
        for char in title:
            if len((head + char).encode('utf-16-le')) // 2 > budget - 1:
                break
            head += char
        head = head.rstrip()
        if ' ' in head and head.rfind(' ') >= budget // 2:
            head = head.rsplit(' ', 1)[0]
        title = head.rstrip(' —–-.,:;') + '…'
    return prefix + title


def occasionally_ask_viewers(game_id: str) -> bool:
    """Deterministic sparse invitation, not generated instructions from viewers."""
    value = str(game_id).encode('utf-8')
    return int.from_bytes(hashlib.sha256(value).digest()[:4], 'big') % 10 == 0


def review_opening(title: str) -> str:
    """A short host introduction; game name is a source-provided title, not a claim."""
    title = re.sub(r'\s+', ' ', str(title)).strip()
    if not title:
        raise ValueError('A game title is required for the introduction')
    spoken_title = title if len(title) <= 45 and _russian_ratio(title) >= 0.5 else ''
    if spoken_title:
        return f'Привет! Сегодня в обзоре — {spoken_title}. Разберём, что предлагает игра и кому она может подойти.'
    return 'Привет! Сегодня разбираем игру: что она предлагает и кому может подойти.'


def spoken_source_excerpt(text: str, budget: int, fallback: str) -> str:
    """Never read an arbitrary cut-off clause; substitute a complete safe sentence."""
    excerpt = speech_excerpt(text, budget)
    if not excerpt or excerpt.endswith('…'):
        return fallback
    if excerpt[-1] not in '.!?':
        excerpt = excerpt.rstrip(' ,;:—–-') + '.'
    return excerpt


def ensure_editorial_quality(scenes: list[dict[str, str]]) -> None:
    """Reject known generic/repeated long scripts before production rendering.

    This is a limited heuristic, not verification of facts, voice quality or rights.
    """
    from difflib import SequenceMatcher
    if len(scenes) != 10 or any(scene.get('generation') == 'source-template' for scene in scenes):
        raise ValueError('Long review rejected: generic fallback or missing chapters; no video uploaded')
    texts = [re.sub(r'\s+', ' ', str(s.get('dialogue', '')).lower()).strip() for s in scenes]
    if any(len(t) < 120 for t in texts):
        raise ValueError('Long review rejected: insufficient chapter content')
    for i, left in enumerate(texts):
        for right in texts[i + 1:]:
            if SequenceMatcher(None, left, right, autojunk=False).ratio() > .78:
                raise ValueError('Long review rejected: repetitive chapters; no video uploaded')
    stock = ('описание помогает увидеть', 'не заменяет личную игровую сессию',
             'предпочтения у игроков разные', 'отправную точку для собственного знакомства')
    if sum(any(phrase in text for phrase in stock) for text in texts) >= 2:
        raise ValueError('Long review rejected: generic filler; no video uploaded')


def validate_review(raw: str | dict[str, Any], games: Iterable[Mapping[str, Any]], *, recent_game_ids: Iterable[str] = ()) -> dict[str, Any]:
    data = _extract_json(raw) if isinstance(raw, str) else dict(raw)
    if data.get("schema_version") != 1:
        raise ValueError("unsupported game-review schema")
    catalog = {str(game["id"]): dict(game) for game in games}
    game_id = str(data.get("game_id", ""))
    game = catalog.get(game_id)
    if game is None:
        raise ValueError("Qwen selected a game that is not in the external Steam source list")

    feature_ids = {f"{game_id}-f{i + 1}": str(feature) for i, feature in enumerate(game["features"][:12])}
    selected = data.get("selected_feature_ids")
    if (not isinstance(selected, list) or len(selected) != 2 or selected[0] == selected[1]
            or any(str(item) not in feature_ids for item in selected)):
        raise ValueError("Qwen must choose exactly two source-backed catalog features")
    minus_feature_id = str(data.get("minus_feature_id", ""))
    if minus_feature_id not in feature_ids:
        raise ValueError("possible minus must cite an existing catalog feature")

    score = parse_idea_score(data.get("idea_score"))
    hook = str(data.get("hook", "")).strip()
    if not 8 <= len(hook) <= 100 or _russian_ratio(hook) < 0.5:
        raise ValueError("hook must be 8–100 characters of Russian narration")
    possible_minus = str(data.get("possible_minus", "")).strip()
    if not 10 <= len(possible_minus) <= 100 or re.search(r"https?://|www\.|@[\w.-]+", possible_minus, re.I):
        raise ValueError("possible_minus must be a short, non-link hypothesis")
    if not re.search(r"может|возможно|похоже|вероятно", possible_minus, re.I):
        raise ValueError("possible_minus must be clearly marked as a hypothesis")
    if _russian_ratio(possible_minus) < 0.5:
        raise ValueError("possible_minus must be Russian narration")
    recent = set(recent_game_ids)
    if game_id in recent:
        raise ValueError("Qwen repeated a recently reviewed game")

    pros = [feature_ids[str(item)] for item in selected]
    minus_evidence = feature_ids[minus_feature_id]
    description = str(game.get('description') or pros[0]).strip()
    description = re.sub(r'^Описание Steam:\s*', '', description, flags=re.I)
    scenes = [
        {"speaker": "Games AI", "dialogue": review_opening(game['title']), "visual": f"Обзор: {game['title']}", "emotion": "happy", "label": "ПРИВЕТ!"},
        {"speaker": "Games AI", "dialogue": f"О чём игра? {spoken_source_excerpt(description, 90, 'Описание игры доступно на странице в Стиме.')}", "visual": description, "emotion": "curious", "label": "О ЧЁМ ИГРА"},
        {"speaker": "Games AI", "dialogue": f"Ещё одна деталь. {spoken_source_excerpt(spoken_feature(pros[1]), 76, 'Подробности доступны на странице игры.')}", "visual": pros[1], "emotion": "happy", "label": "ОСОБЕННОСТИ"},
        {"speaker": "Games AI", "dialogue": f"А что может не понравиться? {spoken_source_excerpt(possible_minus, 100, 'Возможно, игра подойдёт не всем. Изучите подробности в источнике.')}", "visual": f"Основание: {minus_evidence}", "emotion": "curious", "label": "ВОЗМОЖНЫЙ МИНУС"},
        {"speaker": "Games AI", "dialogue": f"Итог: по описанию оценка идеи — {score_label(score)} из 10. Я ещё не играла, поэтому оценка предварительная.", "visual": f"ИТОГ ПО ИСТОЧНИКАМ · {score_label(score)}/10 · НЕ ЛИЧНОЕ ПРОХОЖДЕНИЕ", "emotion": "calm", "label": "ИТОГ"},
    ]
    if any(_russian_ratio(scene["dialogue"]) < 0.45 for scene in scenes):
        raise ValueError("A fact cannot be safely narrated in Russian; refusing English or mixed-language audio.")
    return {
        "schema_version": 1,
        "format": "game-review",
        "game_id": game_id,
        "game_title": game["title"],
        "game_version": game.get("version", ""),
        "source": game.get("source", ""),
        "public_url": game.get("public_url", ""),
        "sources": list(game.get("sources", [])),
        "screenshots": list(game.get("screenshots", [])),
        "source_facts": dict(game.get("source_facts", {})),
        "evidence": {f"{game_id}-f{i + 1}": str(feature) for i, feature in enumerate(game["features"][:12])},
        "title": make_review_title(game["title"]),
        "hook": hook,
        "pros": pros,
        "possible_minus": possible_minus,
        "minus_evidence": minus_evidence,
        "idea_score": score,
        "scenes": scenes,
    }


def _catalog_only_fallback(
    raw: str,
    games: list[Mapping[str, Any]],
    recent_game_ids: Iterable[str],
) -> dict[str, Any]:
    """Keep a bad model feature-ID choice from stopping a safe, source-grounded episode."""
    try:
        data = _extract_json(raw)
    except (TypeError, ValueError):
        data = {}
    catalog = {str(game["id"]): game for game in games}
    recent = set(recent_game_ids)
    fallback_game = next((game for game in games if str(game["id"]) not in recent), None)
    if fallback_game is None:
        raise ValueError("No unused game available")
    game = catalog.get(str(data.get("game_id", "")), fallback_game)
    if str(game["id"]) in recent:
        game = fallback_game
    game_id = str(game["id"])
    features = [str(feature) for feature in game.get("features", [])[:12]]
    feature_ids = [f"{game_id}-f{i + 1}" for i in range(len(features))]
    if len(feature_ids) < 2:
        raise ValueError(f"Catalog game {game_id!r} has fewer than two usable features")

    proposed = data.get("selected_feature_ids")
    valid_proposed = (
        [str(item) for item in proposed]
        if isinstance(proposed, list)
        and len(proposed) == 2
        and proposed[0] != proposed[1]
        and all(str(item) in feature_ids for item in proposed)
        else feature_ids[:2]
    )
    minus_id = str(data.get("minus_feature_id", ""))
    if minus_id not in feature_ids:
        minus_id = valid_proposed[0]

    score = parse_idea_score(data.get("idea_score"))

    hook = str(data.get("hook", "")).strip()
    if not 8 <= len(hook) <= 100 or _russian_ratio(hook) < 0.5:
        hook = "Что интересного предлагает эта игра?"

    possible_minus = str(data.get("possible_minus", "")).strip()
    if (
        not 10 <= len(possible_minus) <= 100
        or re.search(r"https?://|www\.|@[\w.-]+", possible_minus, re.I)
        or not re.search(r"может|возможно|похоже|вероятно", possible_minus, re.I)
        or _russian_ratio(possible_minus) < 0.5
    ):
        raise ValueError("No specific grounded possible limitation; refusing generic filler")

    repaired = {
        "schema_version": 1,
        "game_id": game_id,
        "selected_feature_ids": valid_proposed,
        "possible_minus": possible_minus,
        "minus_feature_id": minus_id,
        "idea_score": score,
        "hook": hook,
    }
    return validate_review(repaired, games, recent_game_ids=recent)


def generate_game_review(games: Iterable[Mapping[str, Any]], *, recent_game_ids: Iterable[str] = (), seed: str = "") -> dict[str, Any]:
    game_list = list(games)
    recent = list(recent_game_ids)
    messages = build_review_messages(game_list, recent_game_ids=recent, seed=seed)
    last_raw = ""
    last_error: ValueError | None = None

    # Give Qwen one constrained correction pass before falling back to exact
    # catalogue feature IDs. The final fallback never invents source facts.
    for attempt in range(2):
        attempt_messages = messages
        if attempt and last_error:
            allowed = {
                str(game["id"]): [f"{game['id']}-f{i + 1}" for i, _ in enumerate(game["features"][:12])]
                for game in game_list
            }
            attempt_messages = [
                *messages,
                {"role": "assistant", "content": "Я подготовил редакционный план и проверяю его формат."},
                {
                    "role": "user",
                    "content": (
                        f"Предыдущий план не прошёл проверку: {last_error}. Исправь его и верни только JSON. "
                        "Для selected_feature_ids укажи ровно два различных идентификатора из списка ниже; "
                        "minus_feature_id тоже должен точно совпадать с идентификатором из списка. "
                        "Не пиши названия функций вместо ID. Список допустимых ID: "
                        + json.dumps(allowed, ensure_ascii=False)
                    ),
                },
            ]
        last_raw = generate_with_qwen(attempt_messages, max_new_tokens=900 if attempt == 0 else 500)
        try:
            return validate_review(last_raw, game_list, recent_game_ids=recent)
        except ValueError as exc:
            last_error = exc

    print(
        f"Qwen plan failed validation twice ({last_error}); using a catalogue-only safe fallback.",
        file=sys.stderr,
    )
    # Malformed JSON cannot supply a trustworthy score. Choose a fresh candidate
    # deterministically and ask Qwen for only its score; do not mine partial JSON
    # or fabricate a rating. The selection method is disclosed in the result.
    recovered_selection = False
    try:
        draft = _extract_json(last_raw)
    except (TypeError, ValueError):
        draft = None
    if draft is None:
        chosen = next((g for g in game_list if str(g['id']) not in recent), None)
        if chosen is None or len(chosen.get('features', [])) < 2:
            raise ValueError('No eligible game for score recovery')
        gid = str(chosen['id'])
        draft = {'schema_version': 1, 'game_id': gid,
                 'selected_feature_ids': [f'{gid}-f1', f'{gid}-f2'], 'minus_feature_id': f'{gid}-f1',
                 'possible_minus': '', 'hook': 'Что интересного предлагает эта игра?'}
        recovered_selection = True
    else:
        chosen = next((g for g in game_list if str(g['id']) == str(draft.get('game_id', ''))), None)
        if chosen is not None and str(chosen['id']) in recent:
            chosen = None
    try:
        parse_idea_score(draft.get('idea_score'))
        valid_score = True
    except ValueError:
        valid_score = False
    if not valid_score and chosen is not None:
        score_messages = [
            {'role':'system','content':'Оцени идею игры исключительно по описанию, не утверждая, что играл. Ответь числом от 1 до 10, с максимум одним десятичным знаком, без пояснений.'},
            {'role':'user','content':json.dumps({'game':str(chosen.get('title','')), 'facts':chosen['features'][:6]},ensure_ascii=False)},
        ]
        score = None
        for _ in range(2):
            answer = generate_with_qwen(score_messages, max_new_tokens=12).strip()
            try:
                score = parse_idea_score(answer)
                break
            except ValueError:
                continue
        if score is None:
            raise ValueError('Model could not provide an unambiguous score; no upload')
        draft['idea_score'] = score
    last_raw = json.dumps(draft, ensure_ascii=False)
    try:
        result = _catalog_only_fallback(last_raw, game_list, recent)
        if recovered_selection: result['selection_method'] = 'first_eligible_catalog_candidate_after_invalid_json'
        return result
    except ValueError as exc:
        if 'No specific grounded possible limitation' not in str(exc):
            raise
        # Repair only the failing field, with the selected game's own facts.
        # Do not transfer an assessment to another game or invent a rating.
        try:
            draft = _extract_json(last_raw)
        except (TypeError, ValueError):
            raise exc
        chosen = next((g for g in game_list if str(g['id']) == str(draft.get('game_id', ''))), None)
        if chosen is None or (str(chosen['id']) in recent and any(str(g['id']) not in recent for g in game_list)):
            raise exc
        facts = {f"{chosen['id']}-f{i+1}": str(f) for i, f in enumerate(chosen.get('features', [])[:12])}
        for _ in range(2):
            repair_messages = [
                {'role':'system', 'content':(
                    'Исправь только возможный минус для обзора по источнику. '
                    'Не утверждай, что играл, и не выдумывай баги или свойства игры. '
                    'Назови конкретное предпочтение игрока, связанное с одним из указанных фактов; '
                    'это предположение, а не установленный недостаток. '
                    'По-русски, 10–100 символов, без ссылок, с обязательным словом «возможно» или «может». '
                    'Верни только JSON с полями possible_minus и minus_feature_id.')},
                {'role':'user', 'content':json.dumps({'game_id':str(chosen['id']), 'source_facts':facts}, ensure_ascii=False)},
            ]
            correction = generate_with_qwen(repair_messages, max_new_tokens=220)
            try:
                fields = _extract_json(correction)
                minus_id = str(fields.get('minus_feature_id', ''))
                if minus_id not in facts:
                    raise ValueError('Repair cites a fact outside the selected game')
                fixed = dict(draft, possible_minus=fields.get('possible_minus'), minus_feature_id=minus_id)
                result = _catalog_only_fallback(json.dumps(fixed, ensure_ascii=False), game_list, recent)
                if recovered_selection: result['selection_method'] = 'first_eligible_catalog_candidate_after_invalid_json'
                return result
            except (TypeError, ValueError) as repair_error:
                print(f"Possible limitation repair rejected ({repair_error}); not publishing unsupported claims.", file=sys.stderr)
        # A smaller, single-fact prompt avoids having the model invent feature
        # identifiers. We bind the exact ID ourselves and still validate the
        # hypothesis and all narration; provenance is not a proof of entailment.
        for feature_id, fact in list(facts.items())[:3]:
            one_fact_messages = [
                {'role': 'system', 'content': (
                    'На основе единственного факта предложи конкретную возможную причину, '
                    'почему идея может не подойти определённому игроку. Не выдумывай свойства '
                    'игры и не утверждай, что играл. Только одно короткое русское предложение '
                    'от 10 до 100 символов со словом «возможно» или «может», без ссылок и кавычек.')},
                {'role': 'user', 'content': json.dumps({'факт': fact}, ensure_ascii=False)},
            ]
            try:
                hypothesis = generate_with_qwen(one_fact_messages, max_new_tokens=100).strip().strip('"«»')
                if re.search(r'[{}<>`\n]', hypothesis):
                    raise ValueError('Repair must be one plain-text sentence')
                fixed = dict(draft, possible_minus=hypothesis, minus_feature_id=feature_id)
                result = _catalog_only_fallback(json.dumps(fixed, ensure_ascii=False), game_list, recent)
                result['limitation_generation'] = 'single_fact_model_repair'
                if recovered_selection:
                    result['selection_method'] = 'first_eligible_catalog_candidate_after_invalid_json'
                return result
            except (TypeError, ValueError) as repair_error:
                print(f"Single-fact limitation repair rejected ({repair_error}); no unsupported fallback.", file=sys.stderr)
        # A deterministic fallback is allowed only for an explicit negative
        # platform flag from Steam, not absence of a field or inferred bugs.
        # The wording describes the store card and a relevant player preference.
        reported = chosen.get('source_facts', {}).get('platforms_not_marked_supported', [])
        if isinstance(reported, list):
            for platform in ('Linux', 'macOS'):
                expected = f'Карточка Steam не отмечает поддержку {platform}'
                if platform not in reported or expected not in facts.values():
                    continue
                feature_id = next(k for k,v in facts.items() if v == expected)
                fixed = dict(draft, possible_minus=f'Возможно, игра не подойдёт тем, кому нужна поддержка {platform} в Steam.',
                             minus_feature_id=feature_id)
                try:
                    result = _catalog_only_fallback(json.dumps(fixed, ensure_ascii=False), game_list, recent)
                except ValueError:
                    continue
                result['limitation_generation'] = 'explicit_steam_platform_flag_template'
                if recovered_selection: result['selection_method'] = 'first_eligible_catalog_candidate_after_invalid_json'
                return result
        raise ValueError('Could not produce a source-linked possible limitation after targeted retries; no upload') from exc


def generate_long_narration(review: Mapping[str, Any]) -> list[dict[str, str]]:
    """Write a source-constrained 3–5 minute Russian narration for a normal video."""
    evidence = review.get("evidence", {})
    if not isinstance(evidence, Mapping) or len(evidence) < 2:
        raise ValueError("long review requires at least two source-backed facts")
    messages = [
        {
            "role": "system",
            "content": (
                "Ты пишешь длинный русскоязычный видеообзор игры только по предоставленным фактам Steam. "
                "Ведущий уже поздоровался и назвал игру: не повторяй приветствие, сразу переходи к сути. "
                "Затем объясни, что игра предлагает и что в ней нужно делать только по описанию источника. "
                "Пиши грамотно, с естественной пунктуацией и законченными предложениями, чтобы синтезатор мог выразительно читать с уместными паузами и интонацией. Незнакомые названия не искажай. Не обрывай мысль. "
                "Разнообразь длину фраз и переходы; избегай канцелярита и повторяющихся оговорок. Не задавай зрителю навязчивых вопросов. "
                "Далее обсуждай конкретные особенности и возможные ограничения, затем итог. "
                "Не говори, что играл, не выдумывай механику, сюжет, производительность или отзывы. "
                "Отделяй факты из источника от субъективного мнения словами «по моему впечатлению от описания». "
                "Все реплики должны быть естественным русским языком; не вставляй английские предложения. "
                'Верни только JSON: {"scenes":[{"fact_id":"ID","dialogue":"русская реплика","visual":"идея карточки"}]}'
            ),
        },
        {
            "role": "user",
            "content": json.dumps({
                "game": review["game_title"],
                "score": review["idea_score"],
                "short_review": {
                    "hook": review["hook"], "pros": review["pros"],
                    "possible_minus": review["possible_minus"],
                },
                "sources": evidence,
                "task": (
                    "Напиши ровно 10 разных глав для ролика 3–5 минут. Для каждой главы выбери один точный fact_id "
                    "и напиши dialogue от 220 до 320 знаков по-русски. Всего не менее 2400 знаков. "
                    "Развивай анализ по главам, не повторяй одну мысль; не добавляй фактов, не подтверждённых источниками."
                ),
            }, ensure_ascii=False),
        },
    ]
    last_error: ValueError | None = None
    for attempt in range(1):
        raw = generate_with_qwen(messages, max_new_tokens=2400)
        try:
            data = _extract_json(raw)
            scenes = data.get("scenes")
            if not isinstance(scenes, list) or len(scenes) != 10:
                raise ValueError("long narration must contain exactly 10 chapters")
            clean: list[dict[str, str]] = []
            allowed = {str(key) for key in evidence}
            for scene in scenes:
                if not isinstance(scene, dict):
                    raise ValueError("long narration chapter must be an object")
                fact_id = str(scene.get("fact_id", ""))
                dialogue = fit_complete_chapter(str(scene.get('dialogue', '')))
                visual = re.sub(r'\s+', ' ', str(scene.get('visual', ''))).strip()
                cyrillic = sum('\u0400' <= char <= '\u04ff' for char in dialogue)
                letters = sum(char.isalpha() for char in dialogue)
                if fact_id not in allowed:
                    raise ValueError("long narration fact id is invalid")
                if not 220 <= len(dialogue) <= 320:
                    raise ValueError(f"long narration chapter length is {len(dialogue)} (required 220–320)")
                if not letters or cyrillic / letters < 0.7:
                    raise ValueError("long narration must be Russian, not English text")
                if not visual or len(visual) > 120 or re.search(r'https?://|www\.|@[\w.-]+', dialogue, re.I):
                    raise ValueError("long narration visuals or spoken dialogue are invalid")
                clean.append({"fact_id": fact_id, "dialogue": dialogue, "visual": visual})
            if sum(len(scene["dialogue"]) for scene in clean) < 2400:
                raise ValueError("long narration is too short to count as a full video")
            clean[-1]["dialogue"] += _source_verdict(review)
            clean[-1]["visual"] = f"ИТОГ ПО ИСТОЧНИКАМ · {score_label(review['idea_score'])}/10"
            return with_store_context(clean, review)
        except ValueError as exc:
            last_error = exc
            messages.append({
                "role": "user",
                "content": f"Предыдущий JSON не прошёл проверку: {exc}. Исправь его точно по требованиям, верни только JSON.",
            })
    print(f"Qwen could not produce ten chapters at once ({last_error}); trying smaller batches.", file=sys.stderr)
    return _generate_long_in_batches(review)


def fit_complete_chapter(text: str, *, minimum: int = 220, maximum: int = 320) -> str:
    """Shorten a verbose response only at a full sentence boundary, or reject it."""
    text = re.sub(r"\s+", " ", str(text)).strip()
    ends = [m.end() for m in re.finditer(r"[.!?](?=\s|$)", text[:maximum + 1]) if m.end() <= maximum]
    if ends and ends[-1] >= minimum:
        return text[:ends[-1]].strip()
    raise ValueError(f"long narration chapter length is {len(text)} with no safe sentence boundary")


def _source_verdict(review: Mapping[str, Any]) -> str:
    """Add a conclusion without clipping the model's final sentence or a source fact."""
    return f" Итог по источникам: оценка идеи по описанию — {score_label(review['idea_score'])} из 10. Лично я не играл."



def _generate_long_in_batches(review: Mapping[str, Any]) -> list[dict[str, str]]:
    """Ask for one bounded chapter at a time and reject malformed model output.

    Shorter completions reduce truncation. Each plain-text chapter is attached
    to the single supplied source by the program; this is provenance, not a
    guarantee that the model did not invent a claim. Fallback is never published.
    """
    evidence = review["evidence"]
    allowed = {str(key) for key in evidence}
    clean: list[dict[str, str]] = []
    evidence_ids = tuple(str(key) for key in evidence)
    for index in range(10):
        # Bind the source ourselves: the small model often emits prose instead
        # of JSON or invents IDs. This does not prove the prose entails the fact.
        selected_id = evidence_ids[index % len(evidence_ids)]
        messages = [
            {"role": "system", "content": (
                "Напиши один абзац для русскоязычного обзора игры на основе предоставленного факта. "
                "Не добавляй фактов, не заявляй личное прохождение. "
                "Мнение помечай как впечатление от описания. "
                "Используй несколько коротких законченных предложений с точками. "
                "Верни только текст абзаца, без JSON, заголовка, кавычек и пояснений."
            )},
            {"role": "user", "content": json.dumps({
                "chapter": index + 1, "total_chapters": 10,
                "game": review["game_title"],
                "role": ["что за игра и её цель без приветствия", "суть игрового процесса", "ключевое действие игрока",
                         "мир и контекст", "другая подтверждённая особенность", "какому игроку это может подойти",
                         "возможное ограничение как гипотеза", "цена и условия только по фактам", "что пока неизвестно",
                         "осмысленный итог"][index],
                "previous_chapters": [s['dialogue'] for s in clean[-2:]],
                "source_fact": evidence[selected_id],
                "task": "Один содержательный абзац от 220 до 320 символов по-русски, без ссылок. Не повторяй предыдущие главы.",
            }, ensure_ascii=False)},
        ]
        last_error: ValueError | None = None
        for _ in range(4):
            # A long completion often wanders into 800+ characters or runs out
            # of punctuation. Leave enough room for Russian tokens, but avoid
            # asking the small model to generate an entire essay for one chapter.
            raw = generate_with_qwen(messages, max_new_tokens=400)
            try:
                if '{' in str(raw) or '}' in str(raw):
                    scene = _extract_json(raw)
                    fact_id = str(scene.get("fact_id", ""))
                    dialogue = re.sub(r"\s+", " ", str(scene.get("dialogue", ""))).strip()
                    visual = re.sub(r"\s+", " ", str(scene.get("visual", ""))).strip()
                else:
                    fact_id = selected_id
                    dialogue = re.sub(r"\s+", " ", str(raw)).strip()
                    if re.search(r'<[^>]*>|```|^извините|^я не могу', dialogue, re.I):
                        raise ValueError("long narration contains markup or a refusal")
                    visual = speech_excerpt(str(evidence[selected_id]), 100)
                if fact_id not in allowed or fact_id != selected_id:
                    raise ValueError("long narration fact id does not match the supplied source")
                dialogue = fit_complete_chapter(dialogue)
                if not 220 <= len(dialogue) <= 320:
                    raise ValueError(f"long narration chapter length is {len(dialogue)} (required 220–320)")
                if _russian_ratio(dialogue) < 0.7:
                    raise ValueError("long narration must be Russian, not English text")
                if not visual or len(visual) > 120 or re.search(r"https?://|www\.|@[\w.-]+", dialogue, re.I):
                    raise ValueError("long narration visuals or spoken dialogue are invalid")
                clean.append({"fact_id": fact_id, "dialogue": dialogue, "visual": visual})
                break
            except ValueError as exc:
                last_error = exc
                messages.append({"role": "user", "content": (
                    f"Предыдущий ответ не подошёл: {exc}. Напиши новый абзац целиком. "
                    "Используй 4 коротких законченных предложения с точками, каждое примерно "
                    "по 55–70 символов. Только данный факт и осторожные выводы, без новых фактов. "
                    "Всего 220–320 символов, только готовый текст без пояснений."
                )})
        else:
            print(f"Qwen could not produce chapter {index + 1}: {last_error}; using clearly labelled source-based template.", file=sys.stderr)
            return _source_template_long_narration(review, reason=f"chapter {index + 1}: {last_error}")
    if sum(len(scene["dialogue"]) for scene in clean) < 2400:
        print("Qwen chapter total too short; using clearly labelled source-based template.", file=sys.stderr)
        return _source_template_long_narration(review, reason="chapters too short")
    clean[-1]["dialogue"] += _source_verdict(review)
    clean[-1]["visual"] = f"ИТОГ ПО ИСТОЧНИКАМ · {score_label(review['idea_score'])}/10"
    return with_store_context(clean, review)



def _source_template_long_narration(review: Mapping[str, Any], *, reason: str = "unknown") -> list[dict[str, str]]:
    """A transparent source-only fallback when the model cannot follow its schema.

    This deliberately avoids treating catalog copy as firsthand evidence or
    invented gameplay; it fails closed when there aren't two narratable facts.
    It may be less engaging than a model-written review.
    """
    usable = []
    for key, value in review["evidence"].items():
        text = re.sub(r"\s+", " ", str(value)).strip()
        if len(text) < 10 or _russian_ratio(text) < 0.5 or re.search(r"https?://|www\.|@[\w.-]+", text, re.I):
            continue
        usable.append((str(key), speech_excerpt(text, 90)))
    if len(usable) < 2:
        raise ValueError("Template review requires two Russian source facts without links")
    commentary = [
        "Начнём с того, что это обзор открытой карточки, а не рассказ о личном прохождении. Описание помогает увидеть заявленную концепцию, но само по себе не подтверждает, насколько она хорошо реализована. За подробностями и актуальной информацией стоит обратиться к первоисточнику.",
        "Теперь обратим внимание на ещё один пункт карточки. Он помогает составить первое впечатление о проекте и понять, на что авторы обращают внимание в опубликованных материалах. Это не независимый тест: впечатление от реальной игры может отличаться от того, что обещает описание.",
        "Первую из указанных особенностей полезно рассматривать как ориентир, а не как гарантию качества. Из короткой карточки нельзя уверенно определить сложность, удобство или стабильность игры. Такие выводы требуют отдельной проверки, которой в этом обзоре не было.",
        "Второй пункт даёт ещё одну точку отсчёта для знакомства с проектом. Кому-то такой акцент может показаться интересным, а кому-то не подойти: предпочтения у игроков разные. По одному опубликованному описанию мы не можем предсказать личные впечатления каждого зрителя.",
        "Отдельно отмечу пределы этого разбора. Данные взяты из открытой карточки, поэтому мы пересказываем только опубликованные сведения. Здесь нет собственных измерений производительности, проверки управления или заключения о техническом состоянии игры на конкретном устройстве.",
        "Возможный минус здесь рассматривается как гипотеза, а не как обнаруженный недостаток. Даже интересная на бумаге идея не обязательно понравится каждому. Если особенность важна именно вам, лучше изучить подробности в источнике и проверить актуальные материалы перед выбором.",
        "При знакомстве с проектом важно различать слова авторов и независимый опыт игроков. Описание позволяет увидеть заявленный замысел, но не заменяет личную игровую сессию. В этом выпуске мы не приписываем себе прохождение и не придумываем впечатления от игры.",
        "Этот выпуск можно использовать как отправную точку для собственного знакомства. Ознакомьтесь со страницей игры, обратите внимание на доступные сведения и решите, какие особенности важны именно вам. Ссылки на использованные источники приведены в описании ролика.",
        "Напомню, что информация на странице со временем может измениться. Дата, режимы или другие характеристики стоит сверять непосредственно в источнике на момент просмотра. Мы обсуждаем опубликованную карточку, а не гарантируем, что все её детали останутся прежними.",
        "Подведём итог: представленные сведения помогают оценить замысел, но этого недостаточно для окончательного вывода об игре. Это осторожная оценка идеи по открытым данным, а не результат тестирования. Личный опыт и актуальную информацию нужно проверять отдельно.",
    ]
    scenes = []
    for index, paragraph in enumerate(commentary):
        fact_id, fact = usable[index % len(usable)]
        prefix = "В источнике указано: " + fact.rstrip(". ") + ". "
        scenes.append({"fact_id": fact_id, "dialogue": prefix + paragraph,
                       "visual": "ОПИСАНИЕ ИЗ ИСТОЧНИКА", "generation": "source-template", "fallback_reason": reason})
    summary = speech_excerpt(str(review["pros"][0]), 50)
    scenes[-1]["dialogue"] += f" Итог по источникам: {summary}. Оценка идеи — {score_label(review['idea_score'])} из 10. Лично я не играл."
    scenes[-1]["visual"] = f"ИТОГ ПО ИСТОЧНИКАМ · {score_label(review['idea_score'])}/10"
    return with_store_context(scenes, review)


def steam_price_note(review: Mapping[str, Any]) -> str:
    """Describe only validated Steam NL price data; never infer a missing price."""
    facts = review.get("source_facts")
    price = facts.get("price") if isinstance(facts, Mapping) else None
    if not isinstance(price, Mapping) or price.get("region") != "NL":
        return "Цена не подтверждена; проверьте страницу игры."
    checked = price.get("checked_at")
    if not isinstance(checked, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", checked):
        return "Цена не подтверждена; проверьте страницу игры."
    if price.get("kind") == "free_to_play":
        return f"По Steam, базовая игра бесплатна в Нидерландах на {checked}; возможны дополнительные покупки."
    cents = price.get("minor_units")
    if price.get("kind") == "paid" and price.get("currency") == "EUR" and type(cents) is int and 0 < cents <= 10_000_000:
        return f"Цена Steam для Нидерландов на {checked}: {cents // 100} евро {cents % 100:02d} центов; цена может измениться."
    return "Цена не подтверждена; проверьте страницу игры."


def steam_release_note(review: Mapping[str, Any]) -> str:
    """Do not present a future or unverified date as an already released game."""
    facts = review.get("source_facts")
    if not isinstance(facts, Mapping):
        return "Дата выхода не подтверждена; проверьте страницу игры."
    value = facts.get("release_date")
    coming = facts.get("release_coming_soon")
    if (not isinstance(value, str) or not value.strip() or len(value) > 80
            or re.search(r"https?://|www\.|[<>\r\n]", value, re.I)):
        return "Дата выхода не подтверждена; проверьте страницу игры."
    date = value.strip()
    if len(date) > 60:
        return "Дата выхода не подтверждена; проверьте страницу игры."
    if coming is True:
        return f"По Steam, выход ожидается: {date}. Дата может измениться."
    if coming is False:
        return f"Дата выхода по Steam: {date}."
    return f"В карточке Steam указана дата: {date}; статус выхода не подтверждён."


def with_store_context(scenes: list[dict[str, str]], review: Mapping[str, Any]) -> list[dict[str, str]]:
    """Add only observed store facts, including region and observation date.

    Price is displayed, not silently turned into a subjective value-for-money
    score. A source's listing does not prove gameplay quality.
    """
    if len(scenes) < 2:
        raise ValueError("At least two scenes are required for store context")
    result = [dict(scene) for scene in scenes]
    result[0]["dialogue"] = review_opening(str(review["game_title"])) + " " + result[0]["dialogue"].rstrip() + " " + steam_release_note(review)
    result[1]["dialogue"] = result[1]["dialogue"].rstrip() + " " + steam_price_note(review)
    return result


def youtube_description(review: Mapping[str, Any]) -> str:
    sources = review.get("sources") or []
    if not sources and review.get("public_url"):
        sources = [{"name": "Страница игры", "url": review["public_url"]}]
    # Put the canonical Steam page first so it cannot be lost if the rest of
    # YouTube's 5,000-character description budget must be truncated.
    from urllib.parse import urlsplit
    source_lines = []
    game_id = str(review.get('game_id', ''))
    if re.fullmatch(r'[0-9]{1,12}', game_id):
        source_lines.append(f'- Страница игры в Steam: https://store.steampowered.com/app/{game_id}/')
    for source in sources:
        if not isinstance(source, Mapping):
            continue
        url = str(source.get('url', '')).strip()
        try:
            parsed = urlsplit(url)
        except ValueError:
            continue
        if (len(url) > 300 or parsed.scheme != 'https' or not parsed.hostname
                or parsed.username or parsed.password or any(c.isspace() for c in url)):
            continue
        line = f"- {str(source.get('name', 'Источник'))[:100]}: {url}"
        if not any(url in existing for existing in source_lines):
            source_lines.append(line)
        if len(source_lines) >= 6:
            break
    provenance = "\n".join(source_lines) if source_lines else "Внешние ссылки на источники не получены."
    return (
        f"Русскоязычный ИИ-разбор внешней игры {str(review['game_title'])[:100]} "
        f"({str(review.get('game_version') or 'дата/версия не указана')[:80]}).\n\n"
        f"Ссылки на игру и источники:\n{provenance}\n\n"
        f"Сильные стороны, отмеченные по источникам: {review['pros'][0]}; {review['pros'][1]}.\n"
        f"Возможный минус — гипотеза ИИ, не результат личного тестирования: {review['possible_minus'].rstrip('.!?')}.\n"
        f"{steam_release_note(review)}\n{steam_price_note(review)}\n\n"
        "Это обзор по опубликованным материалам, а не личное прохождение или независимый тест."
    )[:5000]
