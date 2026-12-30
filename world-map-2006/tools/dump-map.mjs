// Дамп сгенерированной карты в tools/mapdump.json для tools/build-rbxlx.py:
// прямоугольники суши и отрезки границ в мировых координатах (stud).
// Запуск: node tools/dump-map.mjs
import { LuaWorker } from "@luau-rs/luau/worker";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function resolveModuleFile(specifier, from) {
	let fromDir = "";
	if (from && from !== "entry") {
		fromDir = path.posix.dirname(from);
		if (fromDir === ".") fromDir = "";
	}
	let rel = specifier;
	if (rel.startsWith("./")) rel = rel.slice(2);
	const modPath = path.posix.normalize(fromDir ? `${fromDir}/${rel}` : rel);
	const file = path.join(root, modPath + ".lua");
	if (!fs.existsSync(file)) return null;
	return { name: modPath, source: fs.readFileSync(file, "utf8") };
}

const lua = new LuaWorker({
	resolveModule: async (specifier, context) => resolveModuleFile(specifier, context.from),
});

function collectLuaFiles(dir) {
	const out = [];
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		const full = path.join(dir, entry.name);
		if (entry.isDirectory()) out.push(...collectLuaFiles(full));
		else if (entry.name.endsWith(".lua")) out.push(full);
	}
	return out;
}

const modules = [];
for (const dir of ["src/Shared", "src/Server"]) {
	for (const file of collectLuaFiles(path.join(root, dir))) {
		if (file.endsWith("Main.server.lua")) continue;
		modules.push({
			name: path.relative(root, file).replace(/\.lua$/, "").split(path.sep).join("/"),
			source: fs.readFileSync(file, "utf8"),
		});
	}
}

const entry = `
local Config = require("./src/Shared/Config")
local MapGen = require("./src/Shared/MapGen")
local map = MapGen.generate(nil, nil)
local cell = Config.Map.CellSize
local rects = {}
for _, rect in ipairs(map.rects) do
	local x0, z0 = MapGen.cellTopLeftWorld(rect.col, rect.row)
	table.insert(rects, string.format(
		'{"x":%s,"z":%s,"sx":%d,"sz":%d}',
		tostring(x0 + rect.width * cell / 2), tostring(z0 + rect.height * cell / 2),
		rect.width * cell, rect.height * cell))
end
local borders = {}
for _, seg in ipairs(map.borders) do
	table.insert(borders, string.format(
		'{"x":%s,"z":%s,"len":%s,"h":%s}',
		tostring(seg.x), tostring(seg.z), tostring(seg.length),
		seg.horizontal and "1" or "0"))
end
local json = string.format(
	'{"ocean":{"sx":%d,"sz":%d},"rects":[%s],"borders":[%s]}',
	Config.Map.WidthStuds + 400, Config.Map.HeightStuds + 400,
	table.concat(rects, ","), table.concat(borders, ","))
return { json = json }
`;

const result = await lua.execute(entry, {
	entryName: "entry",
	modules,
	interruptLimit: 2_000_000_000,
	memoryLimitBytes: 536_870_912,
});
lua.terminate();
if (!result.ok) {
	console.error("FAIL dump:", result.error?.message ?? "unknown");
	process.exit(1);
}
const json = result.values?.[0]?.json;
if (typeof json !== "string") {
	console.error("FAIL dump: нет json в результате");
	process.exit(1);
}
const outPath = path.join(root, "tools", "mapdump.json");
fs.writeFileSync(outPath, json);
const parsed = JSON.parse(json);
console.log(`mapdump.json: прямоугольников ${parsed.rects.length}, границ ${parsed.borders.length}`);
