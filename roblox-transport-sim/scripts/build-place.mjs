import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createDom, readXml } from "rbx-dom";
import { createStaticWorld } from "./world-map.mjs";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const readSource = (relativePath) => fs.readFileSync(path.join(projectRoot, relativePath), "utf8");

const serverSource = readSource("src/ServerScriptService/TransportServer.server.lua");
const clientSource = readSource("src/StarterPlayer/StarterPlayerScripts/TransportClient.client.lua");
const catalogSource = readSource("src/ReplicatedStorage/Shared/VehicleCatalog.lua");

const tree = {
  className: "DataModel",
  children: [
    { className: "Workspace", name: "Workspace", children: [
      createStaticWorld(),
      { className: "Folder", name: "PlayerVehicles" },
    ] },
    { className: "Lighting", name: "Lighting" },
    { className: "ReplicatedStorage", name: "ReplicatedStorage", children: [
      { className: "Folder", name: "Shared", children: [
        { className: "ModuleScript", name: "VehicleCatalog", properties: { Source: catalogSource } },
      ] },
    ] },
    { className: "ServerScriptService", name: "ServerScriptService", children: [
      { className: "Script", name: "TransportServer", properties: { Disabled: false, Source: serverSource } },
    ] },
    { className: "StarterPlayer", name: "StarterPlayer", children: [
      { className: "StarterPlayerScripts", name: "StarterPlayerScripts", children: [
        { className: "LocalScript", name: "TransportClient", properties: { Disabled: false, Source: clientSource } },
      ] },
    ] },
    { className: "StarterGui", name: "StarterGui" },
    { className: "StarterPack", name: "StarterPack" },
    { className: "ServerStorage", name: "ServerStorage" },
    { className: "SoundService", name: "SoundService" },
  ],
};

// Roblox place XML stores executable source as ProtectedString. The DOM library
// serializes it as an ordinary XML string, so convert only each Source property.
let xml = createDom(tree).toXml().toString();
xml = xml.replace(/<string name="Source">([\s\S]*?)<\/string>/g, "<ProtectedString name=\"Source\">$1</ProtectedString>");

// Parse the generated place back before writing it. This catches malformed XML,
// missing scripts, and accidental source-property loss during the build.
const validated = readXml(Buffer.from(xml, "utf8"));
const scripts = validated.descendants().filter((instance) =>
  ["Script", "LocalScript", "ModuleScript"].includes(instance.className),
);
if (scripts.length !== 3) {
  throw new Error(`Expected 3 Luau scripts in the place, found ${scripts.length}.`);
}
for (const script of scripts) {
  if (!script.properties.Source) {
    throw new Error(`Missing Source on ${script.className} ${script.name}.`);
  }
}
const instanceNames = new Set(validated.descendants().map((instance) => instance.name));
for (const required of ["MotorWorksWorld", "Офис владельца", "WorkshopSpawn", "DesignPrompt", "AutomationPrompt", "MarketPrompt"]) {
  if (!instanceNames.has(required)) {
    throw new Error(`Static place is missing ${required}.`);
  }
}

const outputPath = path.join(projectRoot, "Моторный_цех.rbxlx");
fs.writeFileSync(outputPath, `<?xml version="1.0" encoding="utf-8"?>\n${xml}\n`, "utf8");
console.log(`Built ${path.relative(projectRoot, outputPath)} (${scripts.length} scripts, ${fs.statSync(outputPath).size} bytes).`);
