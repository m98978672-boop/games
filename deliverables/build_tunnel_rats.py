#!/usr/bin/env python3
"""Build a Roblox XML place from the Tunnel Rats Luau scene export.

The input JSON is produced by running the ZIP's mock Roblox API and exporter.
This script intentionally uses only the Python standard library.
"""
from __future__ import annotations

import argparse
import base64
import json
import math
import struct
import sys
from collections import Counter
from pathlib import Path
from xml.sax.saxutils import escape, quoteattr


SERVICE_ORDER = [
    "Workspace",
    "ReplicatedStorage",
    "ServerStorage",
    "StarterGui",
    "Lighting",
    "SoundService",
]
EXTRA_SERVICES = ["Players", "StarterPlayer", "ServerScriptService", "ScriptContext", "Teams"]

# Roblox's current XML writer uses the saved/internal names for these properties.
# The public names remain useful in Luau, but writing both names can be ignored
# or produce conflicting values when a place is loaded by Studio.
WELD_ENDPOINT_PROPERTIES = {"Part0": "Part0Internal", "Part1": "Part1Internal"}
CONTENT_PROPERTIES = {
    ("Sound", "SoundId"): "AudioContent",
    ("Animation", "AnimationId"): "AnimationContent",
    ("ImageLabel", "Image"): "ImageContent",
}

# Enum.Font -> Font.Family from Roblox's Font.fromEnum documentation.  The
# variants which share a family are folded into the same asset; their weight and
# style are restored below.  Keeping this table here makes the XML independent
# of the mock Roblox runtime used to produce scene JSON.
FONT_FAMILY_ALIASES = {
    "Antique": "RomanAntique",
    "Arcade": "PressStart2P",
    "Arial": "Arimo",
    "ArialBold": "Arimo",
    "ArimoBold": "Arimo",
    "Bodoni": "AccanthisADFStd",
    "BuilderSansMedium": "BuilderSans",
    "BuilderSansBold": "BuilderSans",
    "BuilderSansExtraBold": "BuilderSans",
    "Cartoon": "ComicNeueAngular",
    "Code": "Inconsolata",
    "Fantasy": "Balthazar",
    "Garamond": "Guru",
    "Gotham": "Montserrat",
    "GothamMedium": "Montserrat",
    "GothamBold": "Montserrat",
    "GothamBlack": "Montserrat",
    "Highway": "HighwayGothic",
    "Legacy": "LegacyArial",
    "SciFi": "Zekton",
    "SourceSans": "SourceSansPro",
    "SourceSansBold": "SourceSansPro",
    "SourceSansItalic": "SourceSansPro",
    "SourceSansLight": "SourceSansPro",
    "SourceSansSemibold": "SourceSansPro",
}
FONT_WEIGHTS = {
    "ArialBold": 700,
    "ArimoBold": 700,
    "BuilderSansMedium": 500,
    "BuilderSansBold": 700,
    "BuilderSansExtraBold": 800,
    "GothamMedium": 500,
    "GothamBold": 700,
    "GothamBlack": 900,
    "SourceSansLight": 300,
    "SourceSansSemibold": 600,
    "SourceSansBold": 700,
}
FONT_STYLES = {"SourceSansItalic": "Italic"}


def clean_xml(text: str) -> str:
    """XML 1.0 cannot contain most C0 control characters."""
    return "".join(c for c in text if ord(c) >= 0x20 or c in "\t\n\r")


def text(value: object) -> str:
    return escape(clean_xml(str(value)))


def attribute(value: object) -> str:
    return quoteattr(clean_xml(str(value)))


def number(value: object) -> str:
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, int):
        return str(value)
    value = float(value)
    if not math.isfinite(value):
        raise ValueError(f"non-finite number: {value}")
    # repr gives a short, round-trippable decimal representation.
    return repr(value)


def cdata(value: str) -> str:
    # Split the rare CDATA terminator instead of producing invalid XML.
    value = clean_xml(value)
    return "<![CDATA[" + value.replace("]]>", "]]]]><![CDATA[>") + "]]>"


def simple(tag: str, name: str, value: object, *, protected: bool = False) -> str:
    body = cdata(str(value)) if protected else text(value)
    return f"<{tag} name={attribute(name)}>{body}</{tag}>"


def nested(tag: str, name: str, children: list[str]) -> str:
    return f"<{tag} name={attribute(name)}>{''.join(children)}</{tag}>"


def child(tag: str, value: object) -> str:
    return f"<{tag}>{text(number(value))}</{tag}>"


def packed_color(rgb: list[object]) -> int:
    if len(rgb) != 3:
        raise ValueError(f"Color3 must have three components: {rgb!r}")
    channels = [max(0, min(255, int(round(float(c))))) for c in rgb]
    return 0xFF000000 | (channels[0] << 16) | (channels[1] << 8) | channels[2]


def length_string(value: bytes) -> bytes:
    return struct.pack("<I", len(value)) + value


class PlaceBuilder:
    def __init__(self, scene: dict, api: dict, visualize_water: bool = False, builder_source: str | None = None):
        self.scene = scene
        self.api = api
        self.builder_source = builder_source
        self.classes = {c["Name"]: c for c in api.get("Classes", [])}
        self.enums = {
            e["Name"]: {item["Name"]: item["Value"] for item in e.get("Items", [])}
            for e in api.get("Enums", [])
        }
        self.member_cache: dict[tuple[str, str], dict | None] = {}
        self.nodes: dict[str, dict] = {}
        self.referents: dict[str, str] = {}
        self.counts: Counter[str] = Counter()
        self.warnings: list[str] = []
        self.visualize_water = visualize_water
        self._next_synthetic_id = self._find_max_id() + 1
        self._add_standard_services()
        if builder_source is not None:
            self._embed_builder_source(builder_source)
        self._reconcile_water_operations()
        if visualize_water:
            self._visualize_water_volumes()
        for service in self.scene.get("services", {}).values():
            self._index(service)
        if not self.nodes:
            raise ValueError("scene contains no instances")

    def _find_max_id(self, node: dict | None = None) -> int:
        if node is None:
            return max((self._find_max_id(service) for service in self.scene.get("services", {}).values()), default=0)
        own = int(node.get("id", 0)) if int(node.get("id", 0)) > 0 else 0
        return max([own] + [self._find_max_id(child) for child in node.get("ch", [])])

    # Existing Luau IDs are preserved so all exported references stay valid.
    # Synthetic standard-service nodes receive new IDs above the original max.
    def _new_node(self, name: str, class_name: str, **kwargs) -> dict:
        node = {"id": -1, "n": name, "c": class_name, "ch": []}
        node.update(kwargs)
        return node

    def _add_standard_services(self) -> None:
        services = self.scene.setdefault("services", {})
        for name in EXTRA_SERVICES:
            if name not in services:
                services[name] = self._new_node(name, name)
        starter = services.get("StarterPlayer")
        if starter is not None and not any(c.get("n") == "StarterPlayerScripts" for c in starter.get("ch", [])):
            starter.setdefault("ch", []).append(self._new_node("StarterPlayerScripts", "StarterPlayerScripts"))

    def _embed_builder_source(self, source: str) -> None:
        """Keep the complete original Luau program without executing it."""
        services = self.scene.setdefault("services", {})
        server = services.get("ServerStorage")
        if server is None:
            server = self._new_node("ServerStorage", "ServerStorage")
            services["ServerStorage"] = server
        if any(child.get("n") == "BuildTunnelHorrorTemplate" for child in server.get("ch", [])):
            raise ValueError("BuildTunnelHorrorTemplate already exists in ServerStorage")
        server.setdefault("ch", []).append(self._new_node(
            "BuildTunnelHorrorTemplate",
            "ModuleScript",
            p={"Source": source},
            a={"AutoRun": False, "SourceArchive": "roblox-tunnel-horror-template.zip"},
        ))
        # The mock exporter records Terrain:FillBlock calls outside the instance
        # tree. Keep those operations in an inspectable, non-auto-running module
        # as well; the four Water records also have matching WaterVolume parts.
        operations = self.scene.get("water") or []
        if operations:
            source_lines = [
                "-- Recovered from the ZIP exporter's Terrain:FillBlock log.",
                "-- This ModuleScript does not run automatically.",
                "local operations = {",
            ]
            for operation in operations:
                cf = operation["cf"]
                position = cf["p"]
                rotation = cf.get("r", [1, 0, 0, 0, 1, 0, 0, 0, 1])
                cframe_args = ", ".join(number(v) for v in list(position) + list(rotation))
                size_args = ", ".join(number(v) for v in operation["size"])
                material = str(operation["material"])
                if material not in self.enums.get("Material", {}):
                    raise ValueError(f"unknown Terrain material {material}")
                source_lines.append(
                    f"\t{{ CFrame = CFrame.new({cframe_args}), Size = Vector3.new({size_args}), Material = Enum.Material.{material} }},"
                )
            source_lines.extend([
                "}",
                "return {",
                "\tOperations = operations,",
                "\tApply = function()",
                "\t\tlocal terrain = game.Workspace:FindFirstChild(\"Terrain\")",
                "\t\tassert(terrain, \"Workspace.Terrain is missing\")",
                "\t\tfor _, operation in ipairs(operations) do",
                "\t\t\tterrain:FillBlock(operation.CFrame, operation.Size, operation.Material)",
                "\t\tend",
                "\tend,",
                "}",
                "",
            ])
            server.setdefault("ch", []).append(self._new_node(
                "TerrainFillOperations",
                "ModuleScript",
                p={"Source": "\n".join(source_lines)},
                a={"AutoRun": False, "RecoveredOperations": len(operations)},
            ))

    def _reconcile_water_operations(self) -> None:
        """Match exported WaterVolume parts to the separate Terrain fill log."""
        volumes = []
        for service in self.scene.get("services", {}).values():
            stack = [service]
            while stack:
                node = stack.pop()
                if "WaterVolume" in (node.get("t") or []):
                    volumes.append(node)
                stack.extend(node.get("ch", []))
        self.water_matches = []
        self.unmatched_water = []
        used = set()
        for index, operation in enumerate(self.scene.get("water") or [], 1):
            if operation.get("material") != "Water":
                self.unmatched_water.append({"index": index, "material": operation.get("material"), "reason": "terrain-only operation"})
                continue
            match = None
            for volume in volumes:
                if id(volume) in used:
                    continue
                props = volume.get("p") or {}
                if props.get("Size") != operation.get("size") or props.get("CFrame", {}).get("p") != operation.get("cf", {}).get("p"):
                    continue
                match = volume
                break
            if match is None:
                self.unmatched_water.append({"index": index, "material": "Water", "reason": "no matching WaterVolume part"})
            else:
                used.add(id(match))
                self.water_matches.append({"index": index, "id": match["id"], "name": match["n"]})

    def _visualize_water_volumes(self) -> None:
        # The Luau mock records Terrain:FillBlock separately. The scene already
        # contains matching invisible WaterVolume parts, so make those parts
        # visible without changing their tags, attributes, or collision flags.
        for service in self.scene.get("services", {}).values():
            stack = [service]
            while stack:
                node = stack.pop()
                if "WaterVolume" in (node.get("t") or []):
                    props = node.setdefault("p", {})
                    props["Color"] = [40, 100, 140]
                    props["Material"] = "enum:Material.Water"
                    props["Transparency"] = 0.38
                    props["CastShadow"] = False
                stack.extend(node.get("ch", []))

    def _index(self, node: dict) -> None:
        if int(node.get("id", -1)) < 0:
            node["id"] = self._next_synthetic_id
            self._next_synthetic_id += 1
        node_id = str(node["id"])
        if node_id in self.nodes:
            raise ValueError(f"duplicate node id {node_id}")
        self.nodes[node_id] = node
        self.referents[node_id] = "RBX" + f"{int(node_id):032X}"
        self.counts[node.get("c", "Unknown")] += 1
        for child_node in node.get("ch", []):
            self._index(child_node)

    def _find_member(self, class_name: str, prop: str) -> dict | None:
        key = (class_name, prop)
        if key in self.member_cache:
            return self.member_cache[key]
        current = self.classes.get(class_name)
        found = None
        while isinstance(current, dict):
            for member in current.get("Members", []):
                if member.get("MemberType") == "Property" and member.get("Name") == prop:
                    found = member
                    break
            if found is not None:
                break
            current = self.classes.get(current.get("Superclass"))
        self.member_cache[key] = found
        return found

    def _is_a(self, class_name: str, ancestor: str) -> bool:
        current = self.classes.get(class_name)
        while isinstance(current, dict):
            if current.get("Name") == ancestor:
                return True
            current = self.classes.get(current.get("Superclass"))
        return class_name == ancestor

    def _ref(self, value: object) -> str:
        if value is None or value in ("", "null", "@null"):
            return "null"
        if not isinstance(value, str) or not value.startswith("@"):
            raise ValueError(f"expected instance reference, got {value!r}")
        node_id = value[1:]
        if node_id not in self.referents:
            raise ValueError(f"unresolved instance reference: {value}")
        return self.referents[node_id]

    def _enum(self, value: object) -> int:
        if not isinstance(value, str) or not value.startswith("enum:"):
            raise ValueError(f"expected encoded enum, got {value!r}")
        enum_name, item_name = value[5:].split(".", 1)
        try:
            return int(self.enums[enum_name][item_name])
        except KeyError as exc:
            raise ValueError(f"unknown enum item {value}") from exc

    def _font_face(self, value: object, path: str) -> str:
        if not isinstance(value, str) or not value.startswith("enum:Font."):
            raise ValueError(f"expected Enum.Font at {path}, got {value!r}")
        font_name = value.split(".", 1)[1]
        if font_name in ("Unknown", ""):
            raise ValueError(f"cannot serialize unknown font at {path}")
        family_name = FONT_FAMILY_ALIASES.get(font_name, font_name)
        family = f"rbxasset://fonts/families/{family_name}.json"
        weight = FONT_WEIGHTS.get(font_name, 400)
        style = FONT_STYLES.get(font_name, "Normal")
        return (
            f'<Font name="FontFace"><Family><url>{text(family)}</url></Family>'
            f'<Weight>{weight}</Weight><Style>{text(style)}</Style></Font>'
        )

    def _property(
        self, node: dict, prop: str, value: object, path: str,
        *, serialized_name_override: str | None = None,
    ) -> str:
        class_name = node["c"]
        member = self._find_member(class_name, prop)
        if member is None:
            raise ValueError(f"no Roblox property metadata for {class_name}.{prop} at {path}")
        value_type = member.get("ValueType", {})
        category = value_type.get("Category")
        kind = value_type.get("Name")
        base_part = self._is_a(class_name, "BasePart")
        serialized_name = serialized_name_override or prop

        # Studio persists weld endpoints through their internal saved names.
        # Motor6D is a JointInstance and deliberately keeps public Part0/Part1.
        if class_name == "WeldConstraint" and prop in WELD_ENDPOINT_PROPERTIES:
            serialized_name = WELD_ENDPOINT_PROPERTIES[prop]
        if class_name in ("TextLabel", "TextButton", "TextBox") and prop == "Font":
            return self._font_face(value, path)

        # Current Studio writes the Content twin, not both the legacy ContentId
        # and the new Content property.  The Luau legacy name remains supported
        # at runtime, but the place file should use the current serialized form.
        content_name = CONTENT_PROPERTIES.get((class_name, prop))
        if content_name is not None:
            serialized_name = content_name
            kind = "Content"
        if class_name == "WeldConstraint" and prop == "Enabled":
            # State is the saved weld switch in current Studio XML (3 = on,
            # 0 = off); Enabled is its script-facing, non-saved alias.
            return simple("int", "State", 3 if value else 0)
        if class_name == "ScreenGui" and prop == "IgnoreGuiInset":
            # IgnoreGuiInset=true corresponds to DeviceSafeInsets; false is
            # CoreUISafeInsets.  An explicit ScreenInsets property takes
            # precedence in _render_node.
            inset = "DeviceSafeInsets" if value else "CoreUISafeInsets"
            return simple("token", "ScreenInsets", self._enum(f"enum:ScreenInsets.{inset}"))

        # Roblox's native BasePart XML uses these legacy serialized names.
        if base_part and prop == "Color" and category == "DataType" and kind == "Color3":
            return simple("Color3uint8", "Color3uint8", packed_color(value))  # type: ignore[arg-type]
        if base_part and prop == "Size" and category == "DataType" and kind == "Vector3":
            serialized_name = "size"
        if base_part and prop == "Shape" and category == "Enum":
            serialized_name = "shape"
        if class_name == "Humanoid" and prop == "Health":
            # Health is runtime-only in the API dump; Health_XML is its
            # serialized counterpart used by Roblox place files.
            serialized_name = "Health_XML"
        if class_name == "Lighting" and prop == "ClockTime":
            # ClockTime is a runtime float (fraction of a day). TimeOfDay is
            # the serialized string property in current Roblox XML.
            total_seconds = int(round((float(value) % 1.0) * 86400)) % 86400
            hours, remainder = divmod(total_seconds, 3600)
            minutes, seconds = divmod(remainder, 60)
            return simple("string", "TimeOfDay", f"{hours:02d}:{minutes:02d}:{seconds:02d}")

        if category == "Primitive":
            if kind == "string":
                return simple("string", serialized_name, value)
            if kind == "bool":
                return simple("bool", serialized_name, "true" if value else "false")
            if kind == "int":
                return simple("int", serialized_name, number(value))
            if kind == "int64":
                return simple("int64", serialized_name, number(value))
            if kind == "float":
                return simple("float", serialized_name, number(value))
            if kind == "double":
                return simple("double", serialized_name, number(value))
        elif category == "Enum":
            return simple("token", serialized_name, self._enum(value))
        elif category == "Class":
            return simple("Ref", serialized_name, self._ref(value))
        elif category == "DataType":
            if kind == "Content":
                # Current Roblox XML uses Content/uri for the new Content type.
                if value in (None, ""):
                    return f'<Content name={attribute(serialized_name)}><null></null></Content>'
                return f'<Content name={attribute(serialized_name)}><uri>{text(value)}</uri></Content>'
            if kind == "ProtectedString":
                return simple("ProtectedString", serialized_name, value, protected=True)
            if kind == "String":
                return simple("string", serialized_name, value)
            if kind == "Color3":
                rgb = value  # type: ignore[assignment]
                return nested("Color3", serialized_name, [
                    child("R", float(rgb[0]) / 255),  # type: ignore[index]
                    child("G", float(rgb[1]) / 255),  # type: ignore[index]
                    child("B", float(rgb[2]) / 255),  # type: ignore[index]
                ])
            if kind == "Vector3":
                v = value  # type: ignore[assignment]
                return nested("Vector3", serialized_name, [child("X", v[0]), child("Y", v[1]), child("Z", v[2])])  # type: ignore[index]
            if kind == "Vector2":
                v = value  # type: ignore[assignment]
                return nested("Vector2", serialized_name, [child("X", v[0]), child("Y", v[1])])  # type: ignore[index]
            if kind == "CFrame":
                cf = value  # type: ignore[assignment]
                p, r = cf["p"], cf["r"]  # type: ignore[index]
                names = ["X", "Y", "Z"] + [f"R{i}{j}" for i in range(3) for j in range(3)]
                values = list(p) + list(r)
                return nested("CoordinateFrame", serialized_name, [child(n, v) for n, v in zip(names, values)])
            if kind == "UDim":
                v = value  # type: ignore[assignment]
                return nested("UDim", serialized_name, [child("S", v[0]), child("O", v[1])])  # type: ignore[index]
            if kind == "UDim2":
                v = value  # type: ignore[assignment]
                return nested("UDim2", serialized_name, [child("XS", v[0]), child("XO", v[1]), child("YS", v[2]), child("YO", v[3])])  # type: ignore[index]
            if kind == "NumberRange":
                v = value  # type: ignore[assignment]
                return simple("NumberRange", serialized_name, f"{number(v[0])} {number(v[1])}")  # type: ignore[index]
            if kind == "NumberSequence":
                values: list[str] = []
                for keypoint in value:  # type: ignore[union-attr]
                    time, number_value = keypoint
                    values.extend([number(time), number(number_value), "0"])
                return simple("NumberSequence", serialized_name, " ".join(values))
            if kind == "ColorSequence":
                values = []
                for keypoint in value:  # type: ignore[union-attr]
                    time, rgb = keypoint
                    values.extend([number(time), number(float(rgb[0]) / 255), number(float(rgb[1]) / 255), number(float(rgb[2]) / 255), "0"])
                return simple("ColorSequence", serialized_name, " ".join(values))
            if kind == "ContentId":
                # Legacy ContentId properties are still written as Content in
                # current Roblox XML; url is the legacy ContentId child tag.
                if value in (None, ""):
                    return f'<Content name={attribute(serialized_name)}><null></null></Content>'
                return f'<Content name={attribute(serialized_name)}><url>{text(value)}</url></Content>'
            if kind == "BinaryString":
                return simple("BinaryString", serialized_name, base64.b64encode(str(value).encode()).decode())
        raise ValueError(f"unsupported property type {class_name}.{prop}: {category}/{kind} at {path}")

    def _attributes_blob(self, attributes: dict) -> bytes:
        if not attributes:
            return b""
        result = bytearray(struct.pack("<I", len(attributes)))
        for name in sorted(attributes):
            value = attributes[name]
            name_bytes = str(name).encode("utf-8")
            result.extend(length_string(name_bytes))
            if isinstance(value, bool):
                result.append(0x03)
                result.extend(bytes([1 if value else 0]))
            elif isinstance(value, int) and -(2**31) <= value < 2**31:
                # Preserve integral attributes as Int32, as Roblox's own test
                # places do. Non-integral and large numbers remain Float64.
                result.append(0x04)
                result.extend(struct.pack("<i", value))
            elif isinstance(value, (int, float)):
                result.append(0x06)
                result.extend(struct.pack("<d", float(value)))
            elif isinstance(value, str):
                result.append(0x02)
                result.extend(length_string(value.encode("utf-8")))
            else:
                raise ValueError(f"unsupported attribute type for {name}: {type(value).__name__}")
        return bytes(result)

    def _tags_blob(self, tags: list[str]) -> bytes:
        return b"\x00".join(str(tag).encode("utf-8") for tag in tags)

    def _binary(self, name: str, data: bytes) -> str:
        return simple("BinaryString", name, base64.b64encode(data).decode("ascii"))

    def _render_node(self, node: dict, depth: int, path: str) -> list[str]:
        node_id = str(node["id"])
        indent = "\t" * depth
        lines = [f'{indent}<Item class={attribute(node["c"])} referent={attribute(self.referents[node_id])}>']
        lines.append(indent + "\t<Properties>")
        lines.append(indent + "\t\t" + simple("string", "Name", node["n"]))
        properties = node.get("p") or {}
        for prop, value in properties.items():
            if prop == "Name":
                continue
            if node["c"] == "ScreenGui" and prop == "IgnoreGuiInset" and "ScreenInsets" in properties:
                continue
            if node["c"] == "WeldConstraint" and prop == "Enabled" and "State" in properties:
                continue
            if node["c"] == "UICorner" and prop == "CornerRadius":
                # CornerRadius is a script-facing convenience property.  Studio
                # saves one UDim for each corner instead.
                for radius_name in (
                    "BottomLeftRadius", "BottomRightRadius",
                    "TopLeftRadius", "TopRightRadius",
                ):
                    lines.append(indent + "\t\t" + self._property(
                        node, prop, value, path, serialized_name_override=radius_name,
                    ))
                continue
            lines.append(indent + "\t\t" + self._property(node, prop, value, path))
        if node["c"] == "WeldConstraint" and "State" not in properties and "Enabled" not in properties:
            # State=3 is the current Studio representation of an enabled weld.
            lines.append(indent + "\t\t" + simple("int", "State", 3))
        lines.append(indent + "\t\t" + self._binary("AttributesSerialize", self._attributes_blob(node.get("a") or {})))
        lines.append(indent + "\t\t" + self._binary("Tags", self._tags_blob(node.get("t") or [])))
        lines.append(indent + "\t</Properties>")
        for child_node in node.get("ch", []):
            lines.extend(self._render_node(child_node, depth + 1, path + "/" + str(child_node.get("n", ""))))
        lines.append(indent + "</Item>")
        return lines

    def render(self) -> str:
        lines = [
            '<roblox xmlns:xmime="http://www.w3.org/2005/05/xmlmime" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:noNamespaceSchemaLocation="http://www.roblox.com/roblox.xsd" version="4">',
            "\t<External>null</External>",
            "\t<External>nil</External>",
        ]
        services = self.scene.get("services", {})
        ordered = [name for name in SERVICE_ORDER if name in services]
        ordered += [name for name in services if name not in ordered]
        for name in ordered:
            lines.extend(self._render_node(services[name], 1, name))
        lines.append("</roblox>")
        return "\n".join(lines) + "\n"


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--scene", required=True, type=Path)
    parser.add_argument("--api", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--builder", type=Path, help="Original builder.lua to embed as a non-auto-running ModuleScript")
    parser.add_argument("--visualize-water", action="store_true")
    args = parser.parse_args()
    scene = json.loads(args.scene.read_text(encoding="utf-8"))
    api = json.loads(args.api.read_text(encoding="utf-8"))
    builder_source = args.builder.read_text(encoding="utf-8") if args.builder else None
    builder = PlaceBuilder(scene, api, visualize_water=args.visualize_water, builder_source=builder_source)
    output = builder.render()
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(output, encoding="utf-8", newline="\n")
    print(f"wrote {args.output} ({len(output.encode('utf-8'))} bytes)")
    print(f"instances: {len(builder.nodes)}; classes: {len(builder.counts)}")
    print("class counts:", dict(sorted(builder.counts.items())))
    print("water matches:", builder.water_matches)
    print("water operations retained as module; unmatched log entries:", builder.unmatched_water)
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        raise
