# Демо-сцена: три цветных куба на плоскости, свет и камера, которая смотрит в центр.
import bpy
from mathutils import Vector

bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete()

def material(name, rgba, roughness=0.4):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = roughness
    return mat

bpy.ops.mesh.primitive_plane_add(size=12, location=(0, 0, 0))
plane = bpy.context.object
plane.name = "Floor"
plane.data.materials.append(material("FloorMat", (0.8, 0.8, 0.8, 1), 0.9))

colors = [("Red", (0.9, 0.1, 0.1, 1)), ("Green", (0.1, 0.8, 0.2, 1)), ("Blue", (0.1, 0.3, 0.9, 1))]
for i, (name, rgba) in enumerate(colors):
    x = (i - 1) * 2.5
    bpy.ops.mesh.primitive_cube_add(size=1.6, location=(x, 0, 0.8))
    cube = bpy.context.object
    cube.name = f"Cube_{name}"
    cube.rotation_euler = (0, 0, 0.3 * (i + 1))
    cube.data.materials.append(material(f"{name}Mat", rgba))

bpy.ops.object.light_add(type='AREA', location=(2, -4, 6))
light = bpy.context.object
light.name = "KeyLight"
light.data.energy = 800
light.data.size = 4

bpy.ops.object.camera_add(location=(0, -9, 4.5))
cam = bpy.context.object
cam.name = "Camera"
target = bpy.data.objects.new("CamTarget", None)
bpy.context.collection.objects.link(target)
target.location = (0, 0, 0.8)
con = cam.constraints.new('TRACK_TO')
con.target = target
con.track_axis = 'TRACK_NEGATIVE_Z'
con.up_axis = 'UP_Y'
bpy.context.scene.camera = cam
print("demo scene ready:", [o.name for o in bpy.data.objects])
