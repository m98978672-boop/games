#!/usr/bin/env python3
"""MCP-сервер для Blender.

Blender работает headless внутри процесса через модуль `bpy` (PyPI).
Сцена сохраняется между вызовами инструментов, пока сервер запущен.

Запуск:
  ./run.sh            # транспорт stdio (для локального MCP-клиента)
  ./run.sh --http     # транспорт streamable-http на порту 8000
"""
import contextlib
import io
import os
import sys
import threading
import traceback
from pathlib import Path

from mcp.server.fastmcp import FastMCP

HERE = Path(__file__).resolve().parent
# Результаты сохраняются внутри репозитория (папки отслеживаются Git):
#   models/  — .blend и .glb
#   renders/ — PNG-рендеры
MODELS = Path(os.environ.get("BLENDER_MCP_MODELS", HERE / "models"))
RENDERS = Path(os.environ.get("BLENDER_MCP_RENDERS", HERE / "renders"))
MODELS.mkdir(parents=True, exist_ok=True)
RENDERS.mkdir(parents=True, exist_ok=True)

HTTP_MODE = "--http" in sys.argv
HOST = os.environ.get("BLENDER_MCP_HOST", "0.0.0.0" if HTTP_MODE else "127.0.0.1")
PORT = int(os.environ.get("BLENDER_MCP_PORT", "8000"))

# Blender использует C-уровневый stdout. В stdio-режиме stdout занят MCP,
# поэтому на время вызовов bpy fd 1 перенаправляется в stderr.
_LOCK = threading.Lock()


@contextlib.contextmanager
def _bpy_call():
    with _LOCK:
        sys.stdout.flush()
        saved = os.dup(1)
        os.dup2(2, 1)
        buf = io.StringIO()
        try:
            with contextlib.redirect_stdout(buf):
                yield buf
        finally:
            sys.stdout.flush()
            os.dup2(saved, 1)
            os.close(saved)


with _bpy_call():
    import bpy  # noqa: E402  (импорт после настройки окружения run.sh)

mcp = FastMCP(
    "blender",
    instructions=(
        "Управление Blender в headless-режиме. Сцена живёт между вызовами. "
        "Сначала можно вызвать blender_scene_info, чтобы увидеть текущее состояние."
    ),
    host=HOST,
    port=PORT,
)


def _safe_name(name: str, suffix: str, folder: Path) -> Path:
    """Имя файла внутри folder, без путей и с нужным расширением."""
    clean = Path(name).name or "untitled"
    if not clean.lower().endswith(suffix):
        clean += suffix
    return folder / clean


def _reset_empty() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


@mcp.tool()
def blender_execute_code(code: str) -> str:
    """Выполнить Python-код в Blender (доступны `bpy`, `MODELS_DIR`, `RENDERS_DIR`).

    Возвращает stdout и, при ошибке, трассировку. Это основной способ
    строить сцену: создавать объекты, материалы, модификаторы, анимацию.
    Код выполняется без песочницы, используйте только доверенные скрипты.
    """
    namespace = {"bpy": bpy, "MODELS_DIR": str(MODELS), "RENDERS_DIR": str(RENDERS), "__name__": "__blender_mcp__"}
    with _bpy_call() as buf:
        try:
            exec(compile(code, "<blender_execute_code>", "exec"), namespace)
            status = "OK"
        except Exception:
            status = "ERROR\n" + traceback.format_exc()
    out = buf.getvalue().strip()
    return f"{status}\n{out}".strip()


@mcp.tool()
def blender_scene_info() -> dict:
    """Краткое описание текущей сцены: объекты, материалы, настройки рендера."""
    with _bpy_call():
        scene = bpy.context.scene
        objects = []
        for obj in scene.objects:
            objects.append({
                "name": obj.name,
                "type": obj.type,
                "location": [round(v, 3) for v in obj.location],
                "dimensions": [round(v, 3) for v in obj.dimensions],
                "materials": [s.material.name for s in obj.material_slots if s.material],
            })
        r = scene.render
        return {
            "scene": scene.name,
            "objects": objects,
            "active_camera": scene.camera.name if scene.camera else None,
            "engine": r.engine,
            "resolution": [r.resolution_x, r.resolution_y],
            "frame_range": [scene.frame_start, scene.frame_end],
            "blender_version": bpy.app.version_string,
        }


@mcp.tool()
def blender_render(
    filename: str = "render.png",
    width: int = 960,
    height: int = 540,
    samples: int = 64,
    engine: str = "CYCLES",
) -> str:
    """Отрендерить текущую сцену в PNG внутри папки output.

    engine: CYCLES (CPU) или BLENDER_EEVEE. EEVEE требует GL, в песочнице
    недоступен, поэтому по умолчанию CYCLES. Возвращает путь к файлу.
    """
    width = max(16, min(width, 3840))
    height = max(16, min(height, 2160))
    samples = max(1, min(samples, 512))
    engine = engine.upper()
    if engine not in ("CYCLES", "BLENDER_EEVEE"):
        return f"ERROR: неизвестный engine {engine!r}"
    path = _safe_name(filename, ".png", RENDERS)
    with _bpy_call():
        scene = bpy.context.scene
        if scene.camera is None:
            return "ERROR: в сцене нет камеры (scene.camera не задан)"
        scene.render.engine = engine
        scene.render.resolution_x = width
        scene.render.resolution_y = height
        scene.render.resolution_percentage = 100
        scene.render.image_settings.file_format = "PNG"
        scene.render.filepath = str(path)
        if engine == "CYCLES":
            scene.cycles.device = "CPU"
            scene.cycles.samples = samples
        bpy.ops.render.render(write_still=True)
    return f"OK: {path}"


@mcp.tool()
def blender_save_blend(filename: str = "scene.blend") -> str:
    """Сохранить сцену в .blend в папку models (внутри репозитория)."""
    path = _safe_name(filename, ".blend", MODELS)
    with _bpy_call():
        bpy.ops.wm.save_as_mainfile(filepath=str(path), compress=True)
    return f"OK: {path}"


@mcp.tool()
def blender_export_glb(filename: str = "model.glb") -> str:
    """Экспортировать сцену в .glb (glTF) в папку models: удобно для веба и Three.js."""
    path = _safe_name(filename, ".glb", MODELS)
    with _bpy_call():
        bpy.ops.export_scene.gltf(filepath=str(path), export_format="GLB")
    return f"OK: {path}"


@mcp.tool()
def blender_open_blend(filename: str) -> str:
    """Открыть .blend из папки output и заменить текущую сцену."""
    path = _safe_name(filename, ".blend", MODELS)
    if not path.exists():
        return f"ERROR: файл не найден: {path.name}"
    with _bpy_call():
        bpy.ops.wm.open_mainfile(filepath=str(path))
    return f"OK: открыто {path.name}"


@mcp.tool()
def blender_reset_scene() -> str:
    """Очистить сцену до пустой (как при первом запуске Blender)."""
    with _bpy_call():
        _reset_empty()
    return "OK: сцена очищена"


@mcp.tool()
def blender_list_output() -> list[str]:
    """Список сохранённых файлов: models/ и renders/."""
    files = [f"models/{p.name}" for p in MODELS.iterdir() if p.is_file()]
    files += [f"renders/{p.name}" for p in RENDERS.iterdir() if p.is_file()]
    return sorted(files)


if __name__ == "__main__":
    if HTTP_MODE:
        mcp.run(transport="streamable-http")
    else:
        mcp.run(transport="stdio")
