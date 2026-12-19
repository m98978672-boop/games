import { reflection, types } from "rbx-dom";
import { createGlbModel } from "./glb-to-parts.mjs";

const v3 = (x, y, z) => types.taggedVariant("Vector3", types.vector3(x, y, z));
const cf = (x, y, z, yaw = 0, roll = 0) => {
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cr = Math.cos(roll), sr = Math.sin(roll);
  const right = types.vector3(cy * cr, sr, -sy * cr);
  const up = types.vector3(-cy * sr, cr, sy * sr);
  const back = types.vector3(sy, 0, cy);
  return types.taggedVariant("CFrame", types.cframeFromMatrix(types.vector3(x, y, z), right, up, back));
};
const color = ([r, g, b]) => types.taggedVariant("Color3", types.color3(r / 255, g / 255, b / 255));
const enumValue = (enumName, name) => types.taggedVariant(
  "EnumItem",
  types.enumItem(enumName, reflection.enumItems(enumName)[name]),
);
const udim2 = (xs, xo, ys, yo) => types.taggedVariant(
  "UDim2",
  types.udim2(types.udim(xs, xo), types.udim(ys, yo)),
);

function part(name, size, position, tint, material = "Metal", options = {}) {
  const properties = {
    Anchored: true,
    CanCollide: options.canCollide !== false,
    CFrame: cf(position[0], position[1], position[2], options.yaw || 0, options.roll || 0),
    Color: color(tint),
    Material: enumValue("Material", material),
    Size: v3(size[0], size[1], size[2]),
  };
  if (options.transparency !== undefined) properties.Transparency = options.transparency;
  if (options.shape) properties.Shape = enumValue("PartType", options.shape);
  return { className: options.className || "Part", name, properties, children: options.children || [] };
}

function label(name, text, textSize, tint, font = "GothamBold", extra = {}) {
  return {
    className: "TextLabel",
    name,
    properties: {
      BackgroundTransparency: 1,
      Font: enumValue("Font", font),
      Position: extra.position || udim2(0, 8, 0, 5),
      Size: extra.size || udim2(1, -16, 0.46, 0),
      Text: text,
      TextColor3: color(tint),
      TextSize: textSize,
      TextWrapped: true,
      TextXAlignment: enumValue("TextXAlignment", "Center"),
      TextYAlignment: enumValue("TextYAlignment", "Center"),
    },
  };
}

function sign(name, position, title, subtitle, accent) {
  const anchor = part(name + "Anchor", [0.5, 0.5, 0.5], position, [10, 20, 28], "SmoothPlastic", {
    canCollide: false,
    transparency: 1,
  });
  anchor.children = [{
    className: "BillboardGui",
    name: "SignGui",
    properties: {
      AlwaysOnTop: true,
      LightInfluence: 0,
      MaxDistance: 260,
      Size: udim2(0, 330, 0, 88),
      StudsOffsetWorldSpace: v3(0, 3.8, 0),
    },
    children: [{
      className: "Frame",
      name: "SignPanel",
      properties: {
        BackgroundColor3: color([11, 21, 30]),
        BackgroundTransparency: 0.07,
        BorderSizePixel: 0,
        Size: udim2(1, 0, 1, 0),
      },
      children: [
        label("Title", title, 22, [244, 248, 249], "GothamBlack"),
        label("Subtitle", subtitle, 12, accent, "GothamMedium", {
          position: udim2(0, 10, 0.53, 0),
          size: udim2(1, -20, 0.36, 0),
        }),
      ],
    }],
  }];
  return anchor;
}

function interactionPrompt(name, actionText, objectText) {
  return {
    className: "ProximityPrompt",
    name,
    properties: {
      ActionText: actionText,
      HoldDuration: 0,
      KeyboardKeyCode: enumValue("KeyCode", "E"),
      MaxActivationDistance: 13,
      ObjectText: objectText,
      RequiresLineOfSight: false,
    },
  };
}

function terminal(name, position, accent, promptName, action, subtitle) {
  const [x, y, z] = position;
  const base = part("TerminalBase", [5, 3, 4], [x, y + 1.5, z], [31, 45, 56]);
  const screen = part("TerminalScreen", [3.4, 1.8, 0.25], [x, y + 3.3, z - 1.35], [9, 22, 31], "SmoothPlastic", {
    canCollide: false,
    children: [interactionPrompt(promptName, action, name)],
  });
  const glow = part("TerminalGlow", [2.7, 1.15, 0.08], [x, y + 3.32, z - 1.52], accent, "Neon", {
    canCollide: false,
    transparency: 0.16,
  });
  const model = {
    className: "Model",
    name,
    children: [base, screen, glow, sign("TerminalSign", [x, y + 3.2, z], name, subtitle, accent)],
  };
  return model;
}

function office() {
  const items = [];
  const wall = [41, 59, 69];
  const dark = [20, 31, 39];
  const teal = [63, 218, 201];
  const wood = [131, 94, 62];
  const glass = { material: "Glass", canCollide: false, transparency: 0.38 };

  items.push(part("OfficeFloor", [27, 0.24, 21], [39, 0.62, -9], [42, 56, 64], "Concrete"));
  items.push(part("OfficeBackWall", [27, 8.5, 0.7], [39, 5, -19.5], wall));
  items.push(part("OfficeLeftWall", [0.7, 8.5, 21], [25.5, 5, -9], wall));
  items.push(part("OfficeRightWall", [0.7, 8.5, 21], [52.5, 5, -9], wall));
  items.push(part("OfficeFrontWallLeft", [7, 3.1, 0.65], [30.5, 2.25, 1.5], wall));
  items.push(part("OfficeFrontWallRight", [7, 3.1, 0.65], [47.5, 2.25, 1.5], wall));
  items.push(part("OfficeFrontWindowLeft", [7, 4.4, 0.25], [30.5, 6, 1.5], [109, 188, 201], "Glass", glass));
  items.push(part("OfficeFrontWindowRight", [7, 4.4, 0.25], [47.5, 6, 1.5], [109, 188, 201], "Glass", glass));
  items.push(part("OfficeDoorFrameLeft", [0.22, 7.3, 0.45], [34.5, 4.55, 1.5], teal, "Neon", { canCollide: false, transparency: 0.15 }));
  items.push(part("OfficeDoorFrameRight", [0.22, 7.3, 0.45], [43.5, 4.55, 1.5], teal, "Neon", { canCollide: false, transparency: 0.15 }));
  items.push(part("OfficeRoof", [28, 0.8, 22], [39, 9.65, -9], dark));
  items.push(part("OfficeRoofLight", [21, 0.12, 0.22], [39, 9.18, 1.45], teal, "Neon", { canCollide: false }));

  items.push(part("DeskTop", [8, 0.36, 3], [40, 1.25, -11], wood, "WoodPlanks"));
  for (const x of [36.8, 43.2]) items.push(part("DeskLeg", [0.35, 1.1, 0.35], [x, 0.75, -11], dark));
  items.push(part("MonitorStand", [0.35, 0.7, 0.35], [40, 1.75, -12], [116, 135, 143]));
  items.push(part("OfficeMonitor", [3.2, 1.8, 0.25], [40, 2.9, -12], [16, 39, 49]));
  items.push(part("MonitorGlow", [2.7, 1.35, 0.08], [40, 2.92, -12.17], teal, "Neon", { canCollide: false, transparency: 0.12 }));
  items.push(part("Keyboard", [2.5, 0.1, 0.7], [40, 1.5, -9.8], [39, 54, 62]));
  items.push(part("ChairSeat", [2, 0.35, 1.8], [40, 1.1, -7.2], [31, 43, 51]));
  items.push(part("ChairBack", [2, 2.2, 0.3], [40, 2.25, -6.5], [31, 43, 51]));
  items.push(part("MeetingTable", [6, 0.35, 2.5], [29.5, 1.2, -3.7], wood, "WoodPlanks"));
  items.push(part("PlanningBoard", [10, 3.3, 0.25], [39, 6.1, -19.1], [215, 227, 228], "SmoothPlastic"));
  items.push(part("BoardAccent", [7.8, 0.22, 0.1], [39, 6.95, -18.9], teal, "Neon", { canCollide: false }));
  items.push(part("FileCabinet", [2.2, 4, 1.8], [50, 2.7, -4], [54, 69, 77]));
  items.push(part("Shelf", [2, 5.1, 1.6], [27.5, 3.25, -16.5], [50, 67, 77]));
  for (const y of [1.4, 2.7, 4, 5.1]) items.push(part("ShelfBoard", [2.2, 0.12, 1.8], [27.5, y, -16.5], [132, 150, 156]));
  items.push(sign("OfficeSign", [39, 8, 2.8], "ВАШ КОМАНДНЫЙ ОФИС", "Планирование · развитие · снабжение", teal));
  return { className: "Model", name: "Командный офис", children: items };
}

function radarSite() {
  const items = [];
  const metal = [56, 75, 84];
  const cyan = [61, 220, 205];
  items.push(part("RadarPad", [25, 1, 25], [0, 0.5, -65], [37, 53, 62], "Concrete"));
  items.push(part("RadarBase", [8, 2, 8], [0, 2, -65], [27, 42, 51]));
  items.push(part("RadarMast", [1.4, 20, 1.4], [0, 12, -65], metal));
  items.push(part("RadarHub", [4, 2, 4], [0, 21.5, -65], cyan, "Neon", { shape: "Ball", canCollide: false }));
  items.push(part("RadarDish", [12, 2.4, 1], [0, 24, -65], [121, 157, 165], "Metal", { roll: Math.PI / 10 }));
  items.push(part("RadarDishRim", [13.5, 0.4, 0.45], [0, 24.5, -65], cyan, "Neon", { canCollide: false, roll: Math.PI / 10 }));
  items.push(part("RadarBeacon", [1.2, 1.2, 1.2], [0, 26.2, -65], [255, 120, 83], "Neon", { shape: "Ball", canCollide: false }));
  items.push(sign("RadarSign", [0, 6, -52], "РАДАРНЫЙ ПОСТ", "Сопровождение целей и раннее предупреждение", cyan));
  return { className: "Model", name: "Радарный пост", children: items };
}

function launcherSite(x, side) {
  const name = side === "left" ? "ЛЕВАЯ ПУСКОВАЯ" : "ПРАВАЯ ПУСКОВАЯ";
  const items = [];
  items.push(part("LauncherPad", [22, 1, 18], [x, 0.5, 25], [36, 53, 62], "Concrete"));
  items.push(part("LauncherBase", [10, 2, 8], [x, 2, 25], [27, 40, 49], "Metal"));
  items.push(part("LauncherHousing", [6, 3, 6], [x, 4.2, 25], [48, 67, 78], "Metal"));
  for (const dx of [-2.1, 2.1]) {
    items.push(part("InterceptorTube", [1.25, 7.5, 1.25], [x + dx, 8.8, 24.3], [96, 119, 129], "Metal"));
    items.push(part("TubeTip", [1.38, 0.3, 1.38], [x + dx, 12.65, 24.3], [63, 219, 201], "Neon", { canCollide: false }));
  }
  items.push(part("LauncherStatus", [0.8, 0.8, 0.8], [x, 6.2, 21.1], [63, 219, 201], "Neon", { shape: "Ball", canCollide: false }));
  items.push(sign("LauncherSign", [x, 7, 36], name, "Учебная установка перехвата", [63, 219, 201]));
  return { className: "Model", name: side === "left" ? "Пусковая установка A" : "Пусковая установка B", children: items };
}

function factoryPlot(x, z, index) {
  const items = [];
  items.push(part("PlotFoundation", [17, 0.7, 19], [x, 0.35, z], [43, 57, 63], "Concrete"));
  items.push(part("PlotOutlineFront", [17, 0.3, 0.35], [x, 0.88, z + 9.3], [238, 176, 74], "Neon", { canCollide: false }));
  items.push(part("PlotOutlineBack", [17, 0.3, 0.35], [x, 0.88, z - 9.3], [238, 176, 74], "Neon", { canCollide: false }));
  items.push(part("PlotMarker", [1, 1.2, 1], [x, 1.3, z], [238, 176, 74], "Neon", { shape: "Ball", canCollide: false }));
  return { className: "Model", name: "FactoryPlot_" + String(index), children: items };
}

function kenneyAssetDistrict() {
  const assets = [];
  const place = (name, assetPath, position, scale, yaw = 0, subdivisions = 1) => {
    assets.push(createGlbModel({ name, assetPath, position, scale, yaw, subdivisions }));
  };
  const cityGround = -0.96;

  // A low-poly skyline creates a visible context beyond the northern perimeter.
  const buildings = [
    ["A", "low-detail-building-a.glb", -92, 14, 0.08],
    ["B", "low-detail-building-b.glb", -62, 13, -0.12],
    ["F", "low-detail-building-f.glb", -32, 15, 0.05],
    ["N", "low-detail-building-n.glb", -2, 19, -0.18],
    ["A", "low-detail-building-a.glb", 28, 13, 0.16],
    ["B", "low-detail-building-b.glb", 58, 13, -0.07],
    ["F", "low-detail-building-f.glb", 88, 15, 0.12],
    ["N", "low-detail-building-n.glb", 118, 18, -0.1],
  ];
  buildings.forEach(([variant, file, x, scale, yaw], index) => {
    place(
      `KenneyCity_${variant}_${String(index + 1).padStart(2, "0")}`,
      `city-kit-commercial/${file}`,
      [x, cityGround, -177 + (index % 2) * 4],
      scale,
      yaw,
    );
  });

  // Trees frame the outer edge while leaving the base, radar and factory plots clear.
  const trees = [
    ["tree-default.glb", -189, -112, 8], ["tree-fat.glb", -189, 108, 9],
    ["tree-default.glb", 189, -112, 8], ["tree-fat.glb", 189, 108, 9],
    ["tree-default.glb", -178, 8, 7.5], ["tree-default.glb", 178, 8, 7.5],
  ];
  trees.forEach(([file, x, z, scale], index) => {
    place(
      `KenneyTree_${String(index + 1).padStart(2, "0")}`,
      `nature-kit/${file}`,
      [x, cityGround, z],
      scale,
      index % 2 ? Math.PI / 5 : -Math.PI / 7,
    );
  });

  // Street furniture and safety props are placed away from gameplay interaction points.
  for (const [index, [x, z, yaw]] of [
    [-82, -68, Math.PI / 2], [82, -68, -Math.PI / 2],
    [-82, 68, Math.PI / 2], [82, 68, -Math.PI / 2],
  ].entries()) {
    place(`KenneyRoadLight_${index + 1}`, "city-kit-roads/light-curved.glb", [x, 0.51, z], 9.5, yaw);
  }
  for (const [index, [x, z, yaw]] of [
    [-66, 53, Math.PI / 2], [66, 53, -Math.PI / 2],
  ].entries()) {
    place(`KenneyWarningSign_${index + 1}`, "city-kit-roads/road-sign-warning.glb", [x, 0.51, z], 10, yaw);
  }
  for (const [index, x] of [-21, 21].entries()) {
    place(`KenneyBarrier_${index + 1}`, "city-kit-roads/construction-barrier.glb", [x, 0.81, 70], 12, Math.PI / 2);
  }
  for (const [index, x] of [-18, -12, 12, 18].entries()) {
    place(`KenneyCone_${index + 1}`, "city-kit-roads/construction-cone.glb", [x, 0.81, 59], 12.5, index % 2 ? Math.PI / 8 : -Math.PI / 8);
  }

  // Kenney furniture is embedded as static geometry inside the office and supply zone.
  for (const [index, x] of [27.4, 50.1].entries()) {
    place(`KenneyOfficePlant_${index + 1}`, "furniture-kit/pottedplant.glb", [x, 0.74, -15.7], 20, index ? Math.PI / 5 : -Math.PI / 6);
  }
  place("KenneyOfficeBin", "furniture-kit/trashcan.glb", [49.2, 0.74, -6.6], 3.5, Math.PI / 8);
  place("KenneySupplyCrate_01", "furniture-kit/cardboardboxopen.glb", [-14, 0.81, 78], 3.1, 0);
  place("KenneySupplyCrate_02", "furniture-kit/cardboardboxopen.glb", [-10, 0.81, 78], 3.1, Math.PI / 7);

  return { className: "Folder", name: "Kenney PolyCity — CC0", children: assets };
}

export function createPvoWorld(factorySlots) {
  const items = [];
  const ground = [47, 62, 68];
  const asphalt = [34, 43, 49];
  const teal = [62, 218, 201];
  const wall = [32, 47, 57];

  items.push(part("Island", [440, 4, 440], [0, -3, 0], ground, "Concrete"));
  items.push(part("BaseApron", [190, 1, 170], [0, 0, 0], [54, 67, 70], "Concrete"));
  items.push(part("HQFloor", [58, 1, 48], [0, 0.8, 0], [37, 48, 57], "Concrete"));
  items.push(part("HQBackWall", [58, 15, 1.2], [0, 8.3, -23.4], wall));
  items.push(part("HQLeftWall", [1.2, 15, 48], [-28.4, 8.3, 0], wall));
  items.push(part("HQRightWall", [1.2, 15, 48], [28.4, 8.3, 0], wall));
  items.push(part("HQFrontLeft", [19, 15, 1.2], [-19.5, 8.3, 23.4], wall));
  items.push(part("HQFrontRight", [19, 15, 1.2], [19.5, 8.3, 23.4], wall));
  for (const z of [-16, -3, 10]) items.push(part("HQRoofBeam", [58, 0.8, 1], [0, 16, z], [65, 84, 94]));
  items.push(part("HQFrontHeader", [20, 3.5, 1], [0, 13.3, 23.4], [13, 26, 34], "Metal"));
  items.push(sign("HQTitle", [0, 14, 24.5], "ШТАБ «НЕБОЩИТ»", "Симулятор ПВО · учебная зона", teal));

  // Bunkers and perimeter access routes.
  items.push(part("ServiceRoadNorth", [160, 0.55, 14], [0, -0.15, -49], asphalt, "Asphalt"));
  items.push(part("ServiceRoadSouth", [160, 0.55, 14], [0, -0.15, 52], asphalt, "Asphalt"));
  items.push(part("ServiceRoadWest", [14, 0.55, 115], [-75, -0.15, 0], asphalt, "Asphalt"));
  items.push(part("ServiceRoadEast", [14, 0.55, 115], [75, -0.15, 0], asphalt, "Asphalt"));
  for (let x = -65; x <= 65; x += 20) items.push(part("RoadMarker", [0.7, 0.08, 5], [x, 0.18, 52], [239, 196, 104], "Neon", { canCollide: false }));
  for (const x of [-88, 88]) {
    items.push(part("PerimeterLightPost", [0.8, 10, 0.8], [x, 5, 0], [72, 90, 98], "Metal"));
    items.push(part("PerimeterLight", [1.4, 1.4, 1.4], [x, 10.8, 0], teal, "Neon", { shape: "Ball", canCollide: false }));
  }

  // Visible command office attached to the headquarters.
  items.push(office());
  items.push(radarSite());
  items.push(launcherSite(-43, "left"));
  items.push(launcherSite(43, "right"));

  // Basic command console and research/delivery stations are present from the start.
  items.push(terminal("ПУНКТ УПРАВЛЕНИЯ", [-22, 0.5, 4], [65, 219, 203], "DefensePrompt", "Открыть оборону", "Выбор цели и запуск перехвата"));
  items.push(terminal("СНАБЖЕНИЕ", [22, 0.5, 4], [102, 178, 255], "SupplyPrompt", "Заказать доставку", "Ракеты-перехватчики на склад"));
  items.push(terminal("ЦЕНТР РАЗВИТИЯ", [0, 0.5, -18], [244, 183, 88], "ResearchPrompt", "Открыть ветку", "Радар · пусковые · завод"));

  // Supply landing pad with clear visual markings.
  items.push(part("SupplyPad", [42, 0.8, 28], [0, 0.4, 71], [50, 65, 69], "Concrete"));
  for (const x of [-20, 20]) items.push(part("SupplyPadStripe", [0.5, 0.15, 25], [x, 0.9, 71], [87, 181, 255], "Neon", { canCollide: false }));
  items.push(sign("SupplyPadSign", [0, 7, 86], "ПЛОЩАДКА ДОСТАВКИ", "Заказанный груз появится здесь", [102, 178, 255]));

  // Future factory district: empty plots are intentionally visible in the editor.
  items.push(part("FactoryDistrict", [150, 0.8, 72], [113, 0.2, 110], [43, 58, 64], "Concrete"));
  items.push(sign("FactoryDistrictSign", [113, 8, 72], "ЗОНА БУДУЩИХ ЗАВОДОВ", "Открой промышленную ветку развития", [244, 183, 88]));
  for (let index = 0; index < factorySlots.length; index += 1) {
    const slot = factorySlots[index];
    items.push(factoryPlot(slot.x, slot.z, index + 1));
  }

  items.push(kenneyAssetDistrict());

  const spawn = {
    className: "SpawnLocation",
    name: "HQSpawn",
    properties: {
      Anchored: true,
      CanCollide: true,
      CFrame: cf(-62, 1, 54),
      Color: color([63, 218, 201]),
      Duration: 0,
      Material: enumValue("Material", "Neon"),
      Neutral: true,
      Size: v3(10, 1, 10),
      Transparency: 0.12,
    },
  };
  items.push(spawn);
  items.push(sign("WelcomeSign", [-61, 8, 62], "ДОБРО ПОЖАЛОВАТЬ", "Защищай штаб, заказывай снабжение, развивай завод", teal));

  return { className: "Folder", name: "PvoWorld", children: items };
}
