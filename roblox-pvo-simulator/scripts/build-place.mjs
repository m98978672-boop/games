import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createDom, readXml } from "rbx-dom";
import { createPvoWorld } from "./world-map.mjs";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const readSource = (relativePath) => fs.readFileSync(path.join(projectRoot, relativePath), "utf8");
const configSource = readSource("src/ReplicatedStorage/Shared/PvoConfig.lua");
const serverSource = readSource("src/ServerScriptService/PvoServer.server.lua");
const clientSource = readSource("src/StarterPlayer/StarterPlayerScripts/PvoClient.client.lua");

const factorySlots = [
  { x: 58, z: 92 }, { x: 80, z: 92 }, { x: 102, z: 92 }, { x: 124, z: 92 },
  { x: 146, z: 92 }, { x: 168, z: 92 }, { x: 58, z: 119 }, { x: 80, z: 119 },
  { x: 102, z: 119 }, { x: 124, z: 119 }, { x: 146, z: 119 }, { x: 168, z: 119 },
];

const place = {
  className: "DataModel",
  children: [
    { className: "Workspace", name: "Workspace", children: [
      createPvoWorld(factorySlots),
      { className: "Folder", name: "ActiveThreats" },
      { className: "Folder", name: "Interceptors" },
      { className: "Folder", name: "SupplyDrops" },
      { className: "Folder", name: "Factories" },
    ] },
    { className: "Lighting", name: "Lighting" },
    { className: "ReplicatedStorage", name: "ReplicatedStorage", children: [
      { className: "Folder", name: "Shared", children: [
        { className: "ModuleScript", name: "PvoConfig", properties: { Source: configSource } },
      ] },
    ] },
    { className: "ServerScriptService", name: "ServerScriptService", children: [
      { className: "Script", name: "PvoServer", properties: { Disabled: false, Source: serverSource } },
    ] },
    { className: "StarterPlayer", name: "StarterPlayer", children: [
      { className: "StarterPlayerScripts", name: "StarterPlayerScripts", children: [
        { className: "LocalScript", name: "PvoClient", properties: { Disabled: false, Source: clientSource } },
      ] },
    ] },
    { className: "StarterGui", name: "StarterGui" },
    { className: "ServerStorage", name: "ServerStorage" },
    { className: "SoundService", name: "SoundService" },
  ],
};

let xml = createDom(place).toXml().toString();
xml = xml.replace(/<string name="Source">([\s\S]*?)<\/string>/g, "<ProtectedString name=\"Source\">$1</ProtectedString>");
const validated = readXml(Buffer.from(xml, "utf8"));
const instances = validated.descendants();
const scripts = instances.filter((instance) => ["Script", "LocalScript", "ModuleScript"].includes(instance.className));
if (scripts.length !== 3) throw new Error(`Expected 3 Luau scripts, found ${scripts.length}.`);
for (const script of scripts) {
  if (!script.properties.Source) throw new Error(`Missing Source on ${script.className} ${script.name}.`);
}
const names = new Set(instances.map((instance) => instance.name));
for (const required of [
  "PvoWorld", "Командный офис", "Радарный пост", "Пусковая установка A", "Пусковая установка B",
  "DefensePrompt", "SupplyPrompt", "ResearchPrompt", "FactoryPlot_1", "FactoryPlot_12", "HQSpawn",
  "Kenney PolyCity — CC0", "KenneyCity_A_01", "KenneyTree_01", "KenneyRoadLight_1",
  "KenneyOfficePlant_1", "KenneySupplyCrate_01",
]) {
  if (!names.has(required)) throw new Error(`Static place is missing ${required}.`);
}
if (instances.filter((instance) => instance.className === "Part").length < 100) {
  throw new Error("The place does not contain enough static map geometry.");
}
const importedGeometry = instances.filter((instance) => instance.className === "WedgePart").length;
if (importedGeometry < 3000) {
  throw new Error(`Expected checked Kenney model geometry (at least 3000 WedgeParts), found ${importedGeometry}.`);
}

const outputPath = path.join(projectRoot, "Симулятор_ПВО.rbxlx");
fs.writeFileSync(outputPath, `<?xml version="1.0" encoding="utf-8"?>\n${xml}\n`, "utf8");
console.log(`Built ${path.relative(projectRoot, outputPath)} (${instances.length} instances, ${scripts.length} scripts, ${importedGeometry} imported model wedges).`);
