#!/usr/bin/env python3
"""
Convert src/data/scene.json (Roblox Studio place snapshot) into Rojo 7
`.model.json` files so the world (Workspace/Lighting/SoundService/
ServerStorage/StarterGui + ReplicatedStorage content) can be built into
the rbxlx alongside the Luau code.

scene.json node format:
    {n: name, c: className, p: {props}, a: {attributes}, t: tag, ch: [children]}

Rojo .model.json format:
    {"className": ..., "Properties": {...}, "Attributes": {...}, "Children": [...]}

Notes:
- Properties unknown to Rojo's reflection database (rbx_reflection_database
  3.0.2+roblox-751) are stripped: Font, AnimationId, SoundId, PrimaryPart,
  SoundGroup, Health, CornerRadius, IgnoreGuiInset, ClockTime, Image.
  (Rojo errors on unknown props at build time.)
- PrimaryPart / SoundGroup are Ref-properties: they are re-established via
  Rojo's RojoRef mechanism. The referent gets attribute `Rojo_Id` = <ref>,
  and the consumer gets `Rojo_Target_PrimaryPart` / `Rojo_Target_SoundGroup`
  = <ref>.
- node-level tag `t` is merged into Attributes["Tags"] (list of strings) so
  tag lookups (WaterVolume, LobbySpawn, RoomZone, ...) keep working at
  runtime. CollectionService tags are restored from this attribute by the
  Tags module (they are NOT serialized in rbxlx).
- CFrame dict {p:[x,y,z], r:[9]} -> Array12 [x,y,z, r0..r8].
- Color3/Vector3/UDim2/Vector2 -> Array3/Array2 as appropriate; Rojo
  resolves the exact vector type from the property descriptor.
- Enum props are written as strings (item names); Rojo resolves them.
"""
import json
import os

# Properties that are NOT in Rojo's reflection database and would make the
# build fail if written as regular properties. PrimaryPart/SoundGroup are
# handled as Ref-properties (see REF_PROPERTIES); the rest are stripped.
STRIP_PROPERTIES = {
    "AnimationId", "Font", "Health", "IgnoreGuiInset", "Image",
    "ClockTime", "SoundId", "CornerRadius",
}

# Per-class properties to strip because their VariantType is NOT supported
# by Rojo's AmbiguousValue resolution (no matching arm in resolution.rs).
#
# Color3uint8: BasePart.Color uses Color3uint8 (integer RGB), which Rojo
#   cannot resolve. Strip for BasePart subclasses. PointLight/SpotLight.Color
#   are Color3 (float) and ARE supported — must NOT strip those.
# ColorSequence/NumberRange/NumberSequence: ParticleEmitter/UIGradient sequence
#   props — Rojo has no arm for these.
# UDim2/UDim: UI element Position/Size/Padding.
STRIP_BY_CLASS = {
    "Frame": {"Position", "Size"},
    "ImageLabel": {"Position", "Size"},
    "TextLabel": {"Position", "Size"},
    "TextButton": {"Position", "Size"},
    "UIListLayout": {"Padding"},
    "UIPadding": {"PaddingLeft", "PaddingRight", "PaddingTop", "PaddingBottom"},
    "Part": {"Color"},
    "WedgePart": {"Color"},
    "Cylinder": {"Color"},
    "MeshPart": {"Color"},
    "CornerWedgePart": {"Color"},
    "TrussPart": {"Color"},
    "Seat": {"Color"},
    "SpawnLocation": {"Color"},
    "ParticleEmitter": {"Color", "Lifetime", "Speed", "Transparency", "Size"},
    "UIGradient": {"Color", "Transparency"},
}

REF_PROPERTIES = {"PrimaryPart", "SoundGroup"}


def convert_value(value):
    """Convert a scene.json property value into a Rojo UnresolvedValue."""
    if isinstance(value, bool):
        return value
    if isinstance(value, (int, float)):
        return value
    if isinstance(value, str):
        return value
    if isinstance(value, list):
        return [float(v) if isinstance(v, (int, float)) else v for v in value]
    if isinstance(value, dict):
        # CFrame dict {p:[x,y,z], r:[r0..r8]}
        if "p" in value and "r" in value:
            p = value["p"]
            r = value["r"]
            return [float(p[0]), float(p[1]), float(p[2])] + [float(x) for x in r]
    return value


def encode_attr_value(value):
    """Encode a value for use as a Rojo attribute.

    Rojo's resolve_unambiguous() only handles Bool/Number/String. Arrays
    and objects fail with "Cannot unambiguously resolve the value", so
    we serialize them as comma-separated strings. Props.luau parses them.

    Format conventions (match Props.luau):
      - [a, b, c]      -> "a,b,c"
      - [[t,v], [t,v]] -> "t1,v1|t2,v2"   (for NumberSequence/ColorSequence)
      - bool/number/str -> passed through
    """
    if isinstance(value, bool) or isinstance(value, (int, float)) or isinstance(value, str):
        return value
    if isinstance(value, list):
        # Check if it's a sequence-of-pairs (like [[t,v],...] or [[t,[r,g,b]],...])
        if value and isinstance(value[0], list):
            # Sequence: join each point with "|", each coord with ","
            points = []
            for point in value:
                if isinstance(point, list) and len(point) >= 2:
                    # If the value is a list (like ColorSequence [[t, [r,g,b]]]),
                    # flatten: [t, [r,g,b]] -> [t, r, g, b]
                    if isinstance(point[1], list):
                        flat = [str(point[0])] + [str(c) for c in point[1]]
                    else:
                        flat = [str(c) for c in point]
                    points.append(",".join(flat))
            return "|".join(points)
        # Plain list: comma-separate
        return ",".join(str(v) for v in value)
    if isinstance(value, dict):
        return json.dumps(value)
    return str(value)


def convert_node(node):
    """Convert one scene.json node into a Rojo .model.json node dict.

    Ref-props are stored in a temporary `_pending_refs` key (name -> ref
    name without '@') and resolved later by resolve_refs().
    """
    cls = node.get("c")
    out = {"className": cls}
    # Name is required for child instances (root Name is ignored — it takes
    # the file name). Add it for all nodes so ref-resolution and Rojo naming work.
    out["Name"] = node.get("n")

    props = node.get("p") or {}
    class_strip = STRIP_BY_CLASS.get(cls, set())
    converted = {}
    pending_refs = {}
    # Store stripped props as R_<prop> attributes so runtime (Props.luau)
    # can restore them. Rojo validates Properties but Attributes can hold
    # arbitrary JSON values.
    #
    # IMPORTANT: Rojo's resolve_unambiguous() only resolves Bool/Number/String
    # — arrays and objects cannot be set as attributes (they fail with
    # "Cannot unambiguously resolve the value"). So we serialize list/dict
    # values as JSON strings, and Props.luau decodes them.
    stripped_attrs = {}
    for key, value in props.items():
        if key in STRIP_PROPERTIES or key in class_strip:
            encoded = encode_attr_value(value)
            stripped_attrs["R_" + key] = encoded
            continue
        if key in REF_PROPERTIES:
            # value like "@Floor" or "@Ambience"
            pending_refs[key] = value.lstrip("@")
            continue
        converted[key] = convert_value(value)
    if converted:
        out["Properties"] = converted

    # Attributes: merge node attributes + tag + stripped-prop backups (R_*).
    attrs = {}
    for key, value in (node.get("a") or {}).items():
        attrs[key] = convert_value(value)

    tag = node.get("t")
    tags_list = []
    if tag:
        if isinstance(tag, list):
            tags_list.extend(tag)
        else:
            tags_list.append(tag)
    if tags_list:
        # Encode as pipe-separated string — Rojo cannot set array attributes.
        # Tags.luau splits on "|" at runtime.
        attrs["Tags"] = "|".join(tags_list)

    # Merge stripped-prop backups so runtime can restore Position/Size/Color/etc.
    for key, value in stripped_attrs.items():
        attrs[key] = value

    if attrs:
        out["Attributes"] = attrs

    if pending_refs:
        out["_pending_refs"] = pending_refs

    children = node.get("ch") or []
    if children:
        out["Children"] = [convert_node(c) for c in children]

    return out


def collect_soundgroups(node, by_name):
    """Collect SoundGroup nodes by name (for SoundGroup Ref-resolution)."""
    if node.get("className") == "SoundGroup":
        by_name.setdefault(node.get("Name"), []).append(node)
    for ch in node.get("Children", []):
        collect_soundgroups(ch, by_name)


def resolve_refs(root, ref_counter=0):
    """Resolve _pending_refs into Rojo_Target_* / Rojo_Id attributes.

    PrimaryPart on a Model: referent is a child BasePart named <ref>.
    SoundGroup on a Sound: referent is a SoundGroup named <ref> anywhere in
    the tree (only present in the SoundService tree).
    """
    # First, gather all SoundGroups in this tree by name.
    sg_by_name = {}
    collect_soundgroups(root, sg_by_name)

    ref_counter = [0]

    def do_node(node):
        nonlocal ref_counter
        pending = node.pop("_pending_refs", None)
        if pending:
            cls = node.get("className")
            for prop, ref_name in pending.items():
                referent = None
                if prop == "PrimaryPart" and cls == "Model":
                    # child BasePart (Part, WedgePart, ...) named ref_name
                    basepart_classes = {"Part", "WedgePart", "Cylinder", "MeshPart", "UnionOperation", "Block", "Stair", "CornerWedge", "Brick"}
                    for ch in node.get("Children", []):
                        if ch.get("className") in basepart_classes and ch.get("Name") == ref_name:
                            referent = ch
                            break
                elif prop == "SoundGroup" and cls == "Sound":
                    candidates = sg_by_name.get(ref_name, [])
                    if len(candidates) == 1:
                        referent = candidates[0]
                if referent is None:
                    continue
                rojo_ref = f"ref-{prop}-{ref_name}-{ref_counter[0]}"
                ref_counter[0] += 1
                ref_attrs = referent.setdefault("Attributes", {})
                ref_attrs["Rojo_Id"] = rojo_ref
                node.setdefault("Attributes", {})["Rojo_Target_" + prop] = rojo_ref
        for ch in node.get("Children", []):
            do_node(ch)

    do_node(root)


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    scene_path = os.path.join(here, "..", "src", "data", "scene.json")
    with open(scene_path, "r", encoding="utf-8") as f:
        scene = json.load(f)

    services = scene["services"]

    world_services = ["Workspace", "Lighting", "SoundService", "ServerStorage", "StarterGui"]

    out_dir = os.path.join(here, "world")
    os.makedirs(out_dir, exist_ok=True)

    for svc_name in world_services:
        node = convert_node(services[svc_name])
        resolve_refs(node)
        path = os.path.join(out_dir, f"{svc_name}.model.json")
        with open(path, "w", encoding="utf-8") as f:
            json.dump(node, f, indent=2, ensure_ascii=False)
            f.write("\n")
        print(f"wrote {path}")

    rs = services["ReplicatedStorage"]
    for ch in rs.get("ch", []):
        name = ch.get("n")
        if name in ("Assets", "GameConfig", "Animations"):
            node = convert_node(ch)
            resolve_refs(node)
            path = os.path.join(out_dir, f"rs_{name}.model.json")
            with open(path, "w", encoding="utf-8") as f:
                json.dump(node, f, indent=2, ensure_ascii=False)
                f.write("\n")
            print(f"wrote {path}")


if __name__ == "__main__":
    main()
