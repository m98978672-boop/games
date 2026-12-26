import fs from 'node:fs';
import path from 'node:path';
import { createDom, readXml, types } from 'rbx-dom';
import { root, createScene, helpers } from './world.mjs';

const { inst, folder, stringValue, boolValue, cf, look, color, enumValue, content } = helpers;
const source = (name) => fs.readFileSync(path.join(root, 'src', name), 'utf8');
const quote = (value) => JSON.stringify(value).replace(/\u2028/g, '\\u{2028}').replace(/\u2029/g, '\\u{2029}');
function lua(value, indent = 0) {
  if (value === null) return 'nil';
  if (typeof value === 'string') return quote(value);
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return `{ ${value.map((x) => lua(x, indent)).join(', ')} }`;
  const pad = '  '.repeat(indent); const inner = '  '.repeat(indent + 1);
  return `{\n${Object.entries(value).map(([k, v]) => `${inner}[${quote(k)}] = ${lua(v, indent + 1)}`).join(',\n')}\n${pad}}`;
}

const { scene, data, visuals } = createScene();
const worldLua = `-- Автоматически создано из world.json. Не редактируй вручную; запусти npm run build.\nreturn ${lua(data)}\n`;
fs.writeFileSync(path.join(root, 'src', 'WorldData.lua'), worldLua);

const module = (name, text) => inst('ModuleScript', name, { Source: text });
const sound = (name, uri, volume, pitch = 1, loop = false) => inst('Sound', name, { SoundId: content(uri), Volume: volume, PlaybackSpeed: pitch, Looped: loop, RollOffMode: enumValue(0), RollOffMinDistance: 10, RollOffMaxDistance: 100 });
const audio = folder('Audio', [
  sound('Star', 'rbxasset://sounds/electronicpingshort.wav', 0.48, 1.15),
  sound('Checkpoint', 'rbxasset://sounds/electronicpingshort.wav', 0.56, 1),
  sound('Finish', 'rbxasset://sounds/electronicpingshort.wav', 0.62, 1),
  sound('Dash', 'rbxasset://sounds/action_jump.mp3', 0.38, 1.25),
  sound('Jump', 'rbxasset://sounds/action_jump.mp3', 0.24, 1.1),
  sound('Wind', 'rbxasset://sounds/impact_water.mp3', 0.28, 0.75),
  sound('Click', 'rbxasset://sounds/electronicpingshort.wav', 0.22, 1.65),
  sound('Fall', 'rbxasset://sounds/action_jump_land.mp3', 0.28, 0.82),
  sound('Ambient', 'rbxasset://sounds/electronicpingshort.wav', 0.08, 0.65, false),
]);
const remotes = folder('Remotes', [inst('RemoteEvent', 'Action'), inst('RemoteEvent', 'State'), inst('RemoteEvent', 'Fx')]);
const about = folder('About', [stringValue('Version', data.version), stringValue('Difficulty', 'Сложный: узкие плитки, исчезающие платформы, вращающиеся балки и три разных испытания; маршрут проходим двойным прыжком и рывком.'), stringValue('Instructions', 'Открой в Roblox Studio и нажми Play. Пробел дважды — двойной прыжок, Q — рывок, R — к контрольной точке, M — карта, J — задание. Собери 3 печати в испытаниях на островах 1, 2 и 4, затем открой портал.'), stringValue('Audio', 'В папке audio рядом с файлом лежат оригинальные WAV. Импортируй их в Studio и замени SoundId в ReplicatedStorage > Skyhop > Audio. Без импорта работают встроенные звуки.')]);
const shared = folder('Skyhop', [module('Config', source('Config.lua')), module('Rules', source('Rules.lua')), module('WorldData', worldLua), remotes, audio, about]);

const camera = inst('Camera', 'Camera', { CFrame: cf([145, 115, 145], look([145, 115, 145], [60, 30, -25])), Focus: cf([60, 30, -25]), CameraType: enumValue(5), FieldOfView: 65 });
const workspace = inst('Workspace', 'Workspace', { Gravity: 165, FallenPartsDestroyHeight: -80, StreamingEnabled: false, CurrentCamera: helpers.ref(camera.referent) }, [camera, inst('Terrain', 'Terrain'), scene]);

const sky = inst('Sky', 'Sky', { CelestialBodiesShown: true, StarCount: 1800, MoonAngularSize: 8, SunAngularSize: 13, SkyboxBk: content('rbxasset://textures/sky/sky512_bk.tex'), SkyboxDn: content('rbxasset://textures/sky/sky512_dn.tex'), SkyboxFt: content('rbxasset://textures/sky/sky512_ft.tex'), SkyboxLf: content('rbxasset://textures/sky/sky512_lf.tex'), SkyboxRt: content('rbxasset://textures/sky/sky512_rt.tex'), SkyboxUp: content('rbxasset://textures/sky/sky512_up.tex') });
const lighting = inst('Lighting', 'Lighting', { Technology: enumValue(3), ClockTime: 17.2, GeographicLatitude: 42, Brightness: 2.0, Ambient: color('#344953'), OutdoorAmbient: color('#526b78'), FogColor: color('#233b4c'), FogStart: 180, FogEnd: 650, GlobalShadows: true, EnvironmentDiffuseScale: 0.75, EnvironmentSpecularScale: 0.75 }, [sky, inst('Atmosphere', 'Atmosphere', { Density: 0.26, Offset: 0.2, Color: color('#d8e4df'), Decay: color('#486a7d'), Glare: 0.12, Haze: 1.0 }), inst('BloomEffect', 'Bloom', { Intensity: 0.22, Size: 18, Threshold: 1.1, Enabled: true }), inst('ColorCorrectionEffect', 'ColorCorrection', { Brightness: 0.02, Contrast: 0.1, Saturation: 0.05, TintColor: color('#fff1df'), Enabled: true })]);

const starterPlayer = inst('StarterPlayer', 'StarterPlayer', { CharacterWalkSpeed: 21, CharacterJumpPower: 49, CharacterUseJumpPower: true, CameraMaxZoomDistance: 45, CameraMinZoomDistance: 8, EnableMouseLockOption: true, AutoJumpEnabled: false }, [inst('StarterPlayerScripts', 'StarterPlayerScripts', {}, [inst('LocalScript', 'SkyhopClient', { Source: source('Client.client.lua') })])]);
const starterGui = inst('StarterGui', 'StarterGui', {}, [inst('ScreenGui', 'SkyhopHUD', { ResetOnSpawn: false, ZIndexBehavior: enumValue(1), ScreenInsets: enumValue(1), DisplayOrder: 20, Enabled: true })]);
const server = inst('ServerScriptService', 'ServerScriptService', {}, [inst('Script', 'SkyhopServer', { Source: source('Server.server.lua') })]);
const players = inst('Players', 'Players', { MaxPlayers: 12, RespawnTime: 2, CharacterAutoLoads: true });
const soundService = inst('SoundService', 'SoundService', { RespectFilteringEnabled: true });
const replicated = inst('ReplicatedStorage', 'ReplicatedStorage', {}, [shared]);

const dom = createDom({ className: 'DataModel', name: 'Skyhop', children: [workspace, lighting, replicated, server, starterPlayer, starterGui, soundService, players, inst('Teams', 'Teams'), inst('StarterPack', 'StarterPack'), inst('ServerStorage', 'ServerStorage')] });
let xml = dom.toXml({ propertyBehavior: 'errorOnUnknown' }).toString();
xml = xml.replace(/<string name="Source">([\s\S]*?)<\/string>/g, '<ProtectedString name="Source">$1</ProtectedString>');
const aliases = { AudioContent: 'SoundId', TextureContent: 'Texture', SkyboxBackContent: 'SkyboxBk', SkyboxDownContent: 'SkyboxDn', SkyboxFrontContent: 'SkyboxFt', SkyboxLeftContent: 'SkyboxLf', SkyboxRightContent: 'SkyboxRt', SkyboxUpContent: 'SkyboxUp' };
for (const [canonical, old] of Object.entries(aliases)) xml = xml.replaceAll(`<Content name="${canonical}">`, `<Content name="${old}">`);
xml = xml.replaceAll('<uri>', '<url>').replaceAll('</uri>', '</url>');
xml = xml.replace(/^<roblox version="4">/, '<roblox xmlns:xmime="http://www.w3.org/2005/05/xmlmime" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:noNamespaceSchemaLocation="http://www.roblox.com/roblox.xsd" version="4">');
fs.writeFileSync(path.join(root, 'Skyhop.rbxlx'), `<?xml version="1.0" encoding="utf-8"?>\n${xml}`);
const roundtrip = readXml(Buffer.from(xml), { propertyBehavior: 'errorOnUnknown' });
console.log(`Skyhop.rbxlx: ${roundtrip.instanceCount} instances, ${data.islands.length} islands, ${data.pads.length} path pads, ${data.stars.length} stars, ${data.movers.length} movers, ${data.crumbles.length} crumble pads, ${data.spinners.length} spinners, ${data.fans.length} fans.`);
console.log(`Preview geometry: ${visuals.length} visible parts; XML: ${(Buffer.byteLength(xml) / 1024).toFixed(1)} KiB.`);
