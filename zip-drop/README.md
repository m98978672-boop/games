# Zip-Drop — скинь ZIP, игра заработает

Страница приёма ZIP-архивов: загрузил архив — сервер сам безопасно распаковал
его, нашёл `index.html` и отдал готовую игру по прямой ссылке `/play/<имя>/`.

## Использование (страница)

1. Открой ссылку на работающий сервер Zip-Drop (её даёт агент в превью).
2. Перетащи `.zip` мышью в большое поле или кликни и выбери файл.
3. Дождись «✅ Распакован!» и нажми **▶ Играть**.

Внутри архива нужен веб-экспорт игры: `index.html` (в корне или в одной
папке) + все файлы рядом (`*.js`, `*.wasm`, картинки, звуки). Подходят
Godot HTML5, Unity WebGL и обычные HTML/JS-игры. `.exe`/`.apk` в браузере
не запускаются.

## Использование (curl)

```bash
python3 zip-drop/server.py        # слушает 0.0.0.0:8765

curl -X POST --data-binary @game.zip "http://127.0.0.1:8765/upload?name=game.zip"
# -> {"ok": true, "slug": "game", "entry": "index.html",
#     "play_url": "/play/game/index.html", ...}
```

## Маршруты

| Метод | Путь | Что делает |
|---|---|---|
| GET | `/` | страница загрузки |
| POST | `/upload?name=...zip` | сырой ZIP в теле → распаковка, JSON с `play_url` |
| GET | `/play/<slug>/` | запуск игры (редирект на entry) |
| GET | `/play/<slug>/<файл>` | статика игры с верными MIME и Range |
| GET | `/api/projects` | список распакованных проектов |
| POST | `/delete/<slug>` | удалить проект |
| GET | `/healthz` | проверка живости |

## Ограничения и безопасность

- Лимиты: архив ≤ 250 МБ, ≤ 5000 файлов, после распаковки ≤ 1 ГБ
  (настраиваются env: `ZIP_DROP_MAX_MB`, `ZIP_DROP_MAX_UNCOMPRESSED_MB`,
  порт — `ZIP_DROP_PORT`).
- Запрещены zip-slip (`../`, абсолютные пути), симлинки; `__MACOSX` пропускается.
- Распакованное лежит в `zip-drop/uploads/` (в `.gitignore`, в git не попадает).
- Сервер на чистом stdlib Python, без зависимостей. Он эфемерный: ссылка
  живёт, пока работает процесс. Для постоянной ссылки пришли ZIP прямо
  агенту в чат — он положит игру в репозиторий, и она поедет на GitHub Pages:
  `https://m98978672-boop.github.io/games/<папка>/`.

## Проверка

```bash
python3 zip-drop/server.py & sleep 1
echo '<h1>test</h1>' > /tmp/index.html
python3 -c "import zipfile; zipfile.ZipFile('/tmp/t.zip','w').write('/tmp/index.html','index.html')"
curl -s -X POST --data-binary @/tmp/t.zip "http://127.0.0.1:8765/upload?name=t.zip"
curl -s http://127.0.0.1:8765/play/t/
```
