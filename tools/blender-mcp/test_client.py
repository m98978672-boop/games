#!/usr/bin/env python3
"""Проверка сервера: поднимает server.py по stdio и вызывает инструменты."""
import asyncio
import sys
from pathlib import Path

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

HERE = Path(__file__).resolve().parent
SCRIPT = """
import bpy
bpy.ops.mesh.primitive_uv_sphere_add(radius=1, location=(0, 0, 1))
bpy.context.object.name = 'Ball'
bpy.ops.object.light_add(type='SUN', location=(3, -3, 5))
bpy.ops.object.camera_add(location=(4.5, -5, 3.5), rotation=(1.1, 0, 0.7))
cam = bpy.context.object
cam.constraints.new('TRACK_TO').target = bpy.data.objects['Ball']
cam.constraints['Track To'].track_axis = 'TRACK_NEGATIVE_Z'
cam.constraints['Track To'].up_axis = 'UP_Y'
bpy.context.scene.camera = cam
print('objects:', [o.name for o in bpy.data.objects])
"""


def text_of(result) -> str:
    return "\n".join(c.text for c in result.content if hasattr(c, "text"))


async def main() -> None:
    params = StdioServerParameters(command="bash", args=[str(HERE / "run.sh")])
    async with stdio_client(params) as (read, write):
        async with ClientSession(read, write) as session:
            await session.initialize()
            tools = await session.list_tools()
            print("TOOLS:", [t.name for t in tools.tools])

            print("\n[reset]", text_of(await session.call_tool("blender_reset_scene", {})))
            print("\n[exec]", text_of(await session.call_tool("blender_execute_code", {"code": SCRIPT})))
            print("\n[scene]", text_of(await session.call_tool("blender_scene_info", {})))
            print("\n[render]", text_of(await session.call_tool(
                "blender_render", {"filename": "test_ball.png", "width": 480, "height": 270, "samples": 32})))
            print("\n[save]", text_of(await session.call_tool("blender_save_blend", {"filename": "test_ball.blend"})))
            print("\n[error]", text_of(await session.call_tool("blender_execute_code", {"code": "1/0"})))
            print("\n[output]", text_of(await session.call_tool("blender_list_output", {})))


if __name__ == "__main__":
    asyncio.run(main())
