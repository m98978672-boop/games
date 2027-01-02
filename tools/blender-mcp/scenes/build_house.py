# Низкополигональный дом: стены, двускатная крыша, дверь, окна, земля, свет, камера.
# Выполняется через MCP (cli.py exec). Сцена очищается перед построением.
import bpy
import math

bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete()


def mat(name, rgba, rough=0.7):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = rgba
    b.inputs["Roughness"].default_value = rough
    return m


def box(name, size, loc, material, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.object
    o.name = name
    o.scale = size
    o.data.materials.append(material)
    return o


wall = mat("Wall", (0.93, 0.87, 0.72, 1))
roof = mat("Roof", (0.55, 0.18, 0.12, 1))
door = mat("Door", (0.35, 0.2, 0.1, 1))
glass = mat("Glass", (0.45, 0.7, 0.95, 1), 0.1)
grass = mat("Grass", (0.25, 0.55, 0.2, 1), 0.95)

# земля
bpy.ops.mesh.primitive_plane_add(size=20, location=(0, 0, 0))
bpy.context.object.name = "Ground"
bpy.context.object.data.materials.append(grass)

# стены: 4 x 3 x 2.5 м, низ на z=0
box("Walls", (4, 3, 2.5), (0, 0, 1.25), wall)

# двускатная крыша: карниз на x=±2 (z=2.5), конёк на x=0, уклон 30°.
# Длина ската 2.31 м, центр каждого ската в x=±1, z=3.07.
slope = math.radians(30)
for side, x, rot in (("RoofL", -1.0, -slope), ("RoofR", 1.0, slope)):
    box(side, (2.31, 3.4, 0.12), (x, 0, 3.07), roof, rot=(0, rot, 0))

# дверь и окна на фасаде (y = -1.5)
box("Door", (0.7, 0.05, 1.5), (0, -1.53, 0.75), door)
box("WindowL", (0.7, 0.05, 0.7), (-1.2, -1.53, 1.5), glass)
box("WindowR", (0.7, 0.05, 0.7), (1.2, -1.53, 1.5), glass)

# свет и камера
bpy.ops.object.light_add(type='SUN', location=(5, -6, 8))
sun = bpy.context.object
sun.name = "Sun"
sun.data.energy = 3
sun.rotation_euler = (math.radians(50), 0, math.radians(30))

bpy.ops.object.camera_add(location=(6, -8, 3.5))
cam = bpy.context.object
cam.name = "Camera"
target = bpy.data.objects.new("CamTarget", None)
bpy.context.collection.objects.link(target)
target.location = (0, 0, 1.6)
c = cam.constraints.new('TRACK_TO')
c.target = target
c.track_axis = 'TRACK_NEGATIVE_Z'
c.up_axis = 'UP_Y'
bpy.context.scene.camera = cam
print("house ready:", sorted(o.name for o in bpy.data.objects))
