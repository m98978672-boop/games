// Собирает версию для Roblox из тех же данных, что и сайт.
// Запуск: npx esbuild scripts/build-roblox.ts --bundle --platform=node --alias:@=./src --outfile=/tmp/rbx.js && node /tmp/rbx.js
import { mkdirSync, readFileSync, writeFileSync } from "fs";
import { CLASS_NAME, MODELS, PASSENGER_MODELS, STARTER_MODEL } from "@/game/catalog";
import { baseBoxes, buildScenery, buildTerrain, type BaseLevels } from "@/game/city";
import { buildPassengerVehicle, buildVehicle, type VehicleShape } from "@/game/vehicles";
import type { Box, Chunk } from "@/game/voxel";
import { BASE_X, BASE_Z, CARGO, CITIES, EDGES, LOOPS, NODES, PLACED, SEAT_COLOR, SITES, STOPS, blockCenter, tripPath, type Path } from "@/game/world";

const LIMIT = 190_000; // Studio не даёт править скрипты длиннее 200 000 символов
const cm = (v: number) => String(Math.round(v * 100) || 0);
const hex = (c: number) => c.toString(16).padStart(6, "0");
const box = (b: Box) => [...b.slice(0, 6).map((v) => cm(v as number)), hex(b[6]) + ((b[7] ?? 0) >= 0.5 ? ",1" : "")].join(",");
const boxes = (a: Box[]) => a.map(box).join(";");

/** Окна: ряд превращается в одну стеклянную полосу; совсем тонкие детали отбрасываются */
function flat(c: Chunk): Box[] {
  const out = c.boxes.filter((b) => [b[3], b[4], b[5]].sort((x, y) => x - y)[1] > 0.1);
  for (const w of c.wins) {
    const x = w.axis === "x", len = Math.max(0.6, w.len - (w.len / w.n - w.w));
    out.push([w.x + (x ? w.dir * 0.03 : 0), w.y, w.z + (x ? 0 : w.dir * 0.03), x ? 0.1 : len, w.h, x ? len : 0.1, w.color]);
  }
  return out;
}

interface File { name: string; dir: "Shared" | "Voxels" | "Server" | "Client"; cls: string; src: string }
const files: File[] = [];
function pack(prefix: string, lines: string[]) {
  let cur = "", n = 0;
  const push = () => { n++; files.push({ name: prefix + n, dir: "Voxels", cls: "ModuleScript", src: "return [[\n" + cur + "]]\n" }); cur = ""; };
  for (const l of lines) {
    if (cur.length + l.length > LIMIT && cur) push();
    cur += l + "\n";
  }
  if (cur) push();
  return n;
}

// карта
const sc = buildScenery();
const chunkLines: string[] = [];
let parts = 0;
const addChunk = (b: Box[]) => { for (let i = 0; i < b.length; i += 1500) { const s = b.slice(i, i + 1500); parts += s.length; chunkLines.push(boxes(s)); } };
for (const c of sc.chunks.values()) addChunk(flat(c));
addChunk(buildTerrain(20, true).filter((b) => b[1] + b[4] > 0.5));
const WORLD_FILES = pack("World", chunkLines);

// машины: сначала 700 грузовых (индексы 1..700), затем легковые и автобусы городского трафика
const packVehicle = (v: VehicleShape) => [
  boxes(v.body), v.trailer ? boxes(v.trailer) : "", v.part ? boxes(v.part.boxes) : "",
  v.wheels.map((w) => [cm(w.x), cm(w.y), cm(w.z), cm(w.r), cm(w.w), w.t].join(",")).join(";"),
  cm(v.hitch), v.part ? [v.part.kind, ...v.part.pivot.map(cm)].join(",") : "",
].join("|");
const VEHICLE_FILES = pack("Vehicles", [...MODELS.map((m) => packVehicle(buildVehicle(m))), ...PASSENGER_MODELS.map((p) => packVehicle(buildPassengerVehicle(p)))]);

// базы: общий набор и отдельный набор на каждый уровень каждого модуля
const KEYS: (keyof BaseLevels)[] = ["garage", "warehouse", "fuel", "workshop", "office", "training"];
const ONE: BaseLevels = { garage: 1, warehouse: 1, fuel: 1, workshop: 1, office: 1, training: 1 };
const at = (k: keyof BaseLevels, l: number) => flat(baseBoxes({ ...ONE, [k]: l }, 0xff00ff)).map(box);
const base: Record<string, string> = {};
let common = flat(baseBoxes(ONE, 0xff00ff)).map(box);
for (const k of KEYS) {
  const all = [1, 2, 3, 4, 5, 6].map((l) => at(k, l));
  const shared = new Set(all[0].filter((b) => all.every((a) => a.includes(b))));
  all.forEach((a, i) => (base[k + (i + 1)] = a.filter((b) => !shared.has(b)).join(";")));
  common = common.filter((b) => shared.has(b));
}
base.common = common.join(";");

// таблицы
type Lua = string | number | boolean | undefined | Lua[] | { [k: string]: Lua };
const lua = (v: Lua): string => {
  if (typeof v === "string") return JSON.stringify(v);
  if (typeof v === "number") return String(Math.round(v * 1000) / 1000);
  if (Array.isArray(v)) return "{" + v.map(lua).join(",") + "}";
  if (v && typeof v === "object") return "{" + Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => k + "=" + lua(x)).join(",") + "}";
  return String(v);
};
const line = (p: Path) => p.pts.map((q) => Math.round(q[0] * 10) + "," + Math.round(q[1] * 10)).join(";");
const paths: Record<string, string> = {}, km: Record<string, number> = {};
const sites = SITES.map((s) => s.id);
for (const a of [...BASE_X.map((_, i) => "b" + i), ...sites]) for (const b of sites) if (a !== b) {
  const p = tripPath(a, b);
  paths[a + ">" + b] = line(p);
  km[a + ">" + b] = p.len / 1000;
}

const list = (n: string, a: Lua[]) => `D.${n} = {\n${a.map((x) => "\t" + lua(x)).join(",\n")}\n}\n`;
const map = (n: string, o: Record<string, Lua>) => `D.${n} = {\n${Object.entries(o).map(([k, v]) => `\t["${k}"] = ${lua(v)}`).join(",\n")}\n}\n`;
const table = (name: string, note: string, src: string) => files.push({ name, dir: "Voxels", cls: "ModuleScript", src: `-- Создано автоматически: ${note}\nlocal D = {}\n${src}return D\n` });
table("Catalog", "700 моделей", list("MODELS", MODELS.map((m) => ({ name: m.name, body: m.body.name, cls: m.body.cls, price: m.price, cap: m.cap, kmh: m.kmh, accel: m.accel, tank: m.tank, use: m.use, level: m.level, l: m.body.l, w: m.body.w, trailer: m.body.trailer }))));
// маршруты режем на несколько файлов: STUDIO-лимит 200k на скрипт, а пар точек стало 485
const routeNames: string[] = [];
const emitRoute = (src: string) => { const nm = routeNames.length ? "Routes" + (routeNames.length + 1) : "Routes"; table(nm, "маршруты и кольца движения", src); routeNames.push(nm); };
const listAt = (n: string, a: Lua[], off: number) => `D.${n} = {\n${a.map((x, i) => `\t[${off + i + 1}] = ${lua(x)}`).join(",\n")}\n}\n`;
{
  let cur: Record<string, string> = {}, len = 0;
  for (const [k, v] of Object.entries(paths)) {
    const sz = (v as string).length + k.length + 12;
    if (len + sz > 150000 && Object.keys(cur).length) { emitRoute(map("PATHS", cur)); cur = {}; len = 0; }
    cur[k] = v; len += sz;
  }
  if (Object.keys(cur).length) emitRoute(map("PATHS", cur));
  let curKm: Record<string, number> = {}; len = 0;
  for (const [k, v] of Object.entries(km)) {
    const sz = k.length + 16;
    if (len + sz > 150000 && Object.keys(curKm).length) { emitRoute(map("KM", curKm)); curKm = {}; len = 0; }
    curKm[k] = v; len += sz;
  }
  emitRoute(map("KM", curKm));
  const loopItems = LOOPS.map((l) => ({ pts: line(l.path), speed: l.kind === "block" ? 6.5 : 11.5 }));
  let curLoops: Lua[] = [], off = 0; len = 0;
  for (const it of loopItems) {
    const sz = lua(it).length + 4;
    if (len + sz > 150000 && curLoops.length) { emitRoute(listAt("LOOPS", curLoops, off)); off += curLoops.length; curLoops = []; len = 0; }
    curLoops.push(it); len += sz;
  }
  emitRoute(listAt("LOOPS", curLoops, off));
}
table("Bases", "постройки базы по уровням", map("BASE", base));
files.push({
  name: "Data", dir: "Shared", cls: "ModuleScript",
  src: "--!nocheck\n-- Создано автоматически из данных игры\nlocal V = script.Parent.Voxels\nlocal D = {}\n" +
    `D.VEHICLE_FILES = ${VEHICLE_FILES}\nD.WORLD_FILES = ${WORLD_FILES}\nD.STARTER = ${STARTER_MODEL + 1}\nD.BASE_Z = ${BASE_Z}\nD.BASE_X = ${lua(BASE_X)}\nD.SEAT_COLOR = ${lua(SEAT_COLOR.map(hex))}\nD.CLASS = ${lua(CLASS_NAME)}\n` +
    list("CARGO", CARGO.map((c) => ({ ...c }))) + list("SITES", SITES.map((s) => ({ id: s.id, name: s.name, city: s.city, out: s.out }))) +
    map("STOPS", Object.fromEntries(Object.entries(STOPS).map(([k, s]) => [k, { x: s.x, z: s.z }]))) +
    list("EDGES", EDGES.map(([a, b]) => [...NODES[a], ...NODES[b]])) + list("SMOKE", sc.smoke) + list("MILLS", sc.mills) + list("SOLIDS", sc.solids.map((s) => [Math.round(s.x0 * 10) / 10, Math.round(s.z0 * 10) / 10, Math.round(s.x1 * 10) / 10, Math.round(s.z1 * 10) / 10])) + list("BLOCKS", CITIES.flatMap((_, c) => Array.from({ length: 25 }, (_, k) => blockCenter(c, k % 5, Math.floor(k / 5))))) + list("PASSENGER", PASSENGER_MODELS.map((p, i) => ({ name: p.arch.name + " " + (i + 1), l: p.arch.l, w: p.arch.w, kmh: p.arch.kmh, kind: p.arch.kind }))) +
    "-- модель, кольцо (0 = стоянка), метры по кольцу, x, z, поворот\n" + list("TRAFFIC", PLACED.map((p) => [p.model + 1, p.loop + 1, p.s, p.x, p.z, p.h])) +
    `for _, n in { "Catalog", ${routeNames.map((n) => `\"${n}\"`).join(", ")}, "Bases" } do\n\tfor k, v in require(V[n]) do if type(D[k]) == "table" and type(v) == "table" then for kk, vv in pairs(v) do D[k][kk] = vv end else D[k] = v end end\nend\nreturn D\n`,
});
const own = (f: string) => readFileSync("roblox/src/" + f, "utf8");
files.push(
  { name: "Rules", dir: "Shared", cls: "ModuleScript", src: own("Rules.luau") },
  { name: "Builder", dir: "Shared", cls: "ModuleScript", src: own("Builder.luau") },
  { name: "Main", dir: "Server", cls: "Script", src: own("Main.server.luau") },
  { name: "Client", dir: "Client", cls: "LocalScript", src: own("Client.client.luau") },
);

// файл места
let ref = 0;
const item = (cls: string, props: string, kids = "") => `<Item class="${cls}" referent="RBX${ref++}"><Properties>${props}</Properties>${kids}</Item>\n`;
const name = (n: string) => `<string name="Name">${n}</string>`;
const script = (f: File) => item(f.cls, `${name(f.name)}<ProtectedString name="Source"><![CDATA[${f.src.replaceAll("]]>", "]]]]><![CDATA[>")}]]></ProtectedString>`);
const of = (d: File["dir"]) => files.filter((f) => f.dir === d).map(script).join("");
const xml = `<roblox xmlns:xmime="http://www.w3.org/2005/05/xmlmime" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:noNamespaceSchemaLocation="http://www.roblox.com/roblox.xsd" version="4">\n` +
  item("Workspace", name("Workspace") + `<bool name="StreamingEnabled">true</bool><int name="StreamingMinRadius">400</int><int name="StreamingTargetRadius">1400</int>`) +
  item("Players", name("Players") + `<int name="MaxPlayersInternal">5</int><int name="PreferredPlayersInternal">5</int>`) +
  item("Lighting", name("Lighting") + `<bool name="GlobalShadows">true</bool>`) +
  item("ReplicatedStorage", name("ReplicatedStorage"), item("Folder", name("Shared"), of("Shared") + item("Folder", name("Voxels"), of("Voxels")))) +
  item("ServerScriptService", name("ServerScriptService"), of("Server")) +
  item("StarterPlayer", name("StarterPlayer"), item("StarterPlayerScripts", name("StarterPlayerScripts"), of("Client"))) +
  "</roblox>\n";
mkdirSync("public/roblox", { recursive: true });
writeFileSync("public/roblox/CargoTycoon.rbxlx", xml);
const place = { Shared: "ReplicatedStorage/Shared", Voxels: "ReplicatedStorage/Shared/Voxels", Server: "ServerScriptService", Client: "StarterPlayer/StarterPlayerScripts" };
writeFileSync("public/roblox/CargoTycoon-scripts.txt", files.filter((f) => ["Rules", "Builder", "Main", "Client"].includes(f.name)).map((f) => `-- ===== ${place[f.dir]}/${f.name} (${f.cls}) =====\n\n${f.src}`).join("\n\n"));
if (process.argv[2]) {
  mkdirSync(process.argv[2], { recursive: true });
  for (const f of files) writeFileSync(`${process.argv[2]}/${f.name}.luau`, f.src);
}
console.log({ scripts: files.length, longest: Math.max(...files.map((f) => f.src.length)), worldParts: parts, sizeMb: (xml.length / 1e6).toFixed(1) });
