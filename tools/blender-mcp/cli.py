#!/usr/bin/env python3
"""Консольный клиент для MCP-сервера Blender (HTTP-режим).

Примеры:
  cli.py list
  cli.py scene
  cli.py exec script.py            # выполнить файл с Python-кодом в Blender
  cli.py exec -c "print(1)"        # выполнить строку
  cli.py render shot.png 960 540 64
  cli.py call blender_save_blend '{"filename": "scene.blend"}'

Адрес сервера: переменная BLENDER_MCP_URL (по умолчанию http://127.0.0.1:8000/mcp).
Сервер запускается командой: tools/blender-mcp/run.sh --http
"""
import asyncio
import json
import os
import sys

from mcp import ClientSession
from mcp.client.streamable_http import streamablehttp_client

URL = os.environ.get("BLENDER_MCP_URL", "http://127.0.0.1:8000/mcp")


def text_of(result) -> str:
    return "\n".join(c.text for c in result.content if hasattr(c, "text"))


async def call(tool: str, args: dict) -> str:
    async with streamablehttp_client(URL) as (read, write, _):
        async with ClientSession(read, write) as session:
            await session.initialize()
            result = await session.call_tool(tool, args)
            text = text_of(result)
            if result.isError:
                return "MCP ERROR: " + text
            return text


def build(argv: list[str]) -> tuple[str, dict]:
    if not argv:
        raise SystemExit(__doc__)
    cmd, rest = argv[0], argv[1:]
    if cmd == "list":
        return "__list__", {}
    if cmd == "scene":
        return "blender_scene_info", {}
    if cmd == "exec":
        if rest[:1] == ["-c"]:
            code = rest[1]
        else:
            with open(rest[0], encoding="utf-8") as f:
                code = f.read()
        return "blender_execute_code", {"code": code}
    if cmd == "render":
        args = {"filename": rest[0] if rest else "render.png"}
        if len(rest) > 1:
            args["width"] = int(rest[1])
        if len(rest) > 2:
            args["height"] = int(rest[2])
        if len(rest) > 3:
            args["samples"] = int(rest[3])
        return "blender_render", args
    if cmd == "call":
        return rest[0], json.loads(rest[1]) if len(rest) > 1 else {}
    raise SystemExit(f"неизвестная команда: {cmd}\n\n{__doc__}")


async def main() -> None:
    tool, args = build(sys.argv[1:])
    if tool == "__list__":
        async with streamablehttp_client(URL) as (read, write, _):
            async with ClientSession(read, write) as session:
                await session.initialize()
                tools = await session.list_tools()
                for t in tools.tools:
                    print(t.name)
        return
    print(await call(tool, args))


if __name__ == "__main__":
    asyncio.run(main())
