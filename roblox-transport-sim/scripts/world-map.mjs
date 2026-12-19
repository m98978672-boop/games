import { reflection, types } from "rbx-dom";

const materials = reflection.enumItems("Material");
const partTypes = reflection.enumItems("PartType");
const v3 = (x, y, z) => types.taggedVariant("Vector3", types.vector3(x, y, z));
const cframe = (x, y, z) => types.taggedVariant("CFrame", types.cframeFromPosition(types.vector3(x, y, z)));
const color = ([r, g, b]) => types.taggedVariant("Color3", types.color3(r / 255, g / 255, b / 255));
const enumValue = (enumName, valueName) => types.taggedVariant(
  "EnumItem",
  types.enumItem(enumName, reflection.enumItems(enumName)[valueName]),
);
const udim2 = (xScale, xOffset, yScale, yOffset) => types.taggedVariant(
  "UDim2",
  types.udim2(types.udim(xScale, xOffset), types.udim(yScale, yOffset)),
);

function part(name, size, position, tint, material = "Metal", options = {}) {
  const properties = {
    Anchored: options.anchored !== false,
    CanCollide: options.canCollide !== false,
    CFrame: cframe(position[0], position[1], position[2]),
    Color: color(tint),
    Material: enumValue("Material", material),
    Size: v3(size[0], size[1], size[2]),
  };
  if (options.transparency !== undefined) properties.Transparency = options.transparency;
  if (options.shape) properties.Shape = enumValue("PartType", options.shape);
  if (options.castShadow !== undefined) properties.CastShadow = options.castShadow;
  return { className: options.className || "Part", name, properties, children: options.children || [] };
}

function textLabel(name, text, size, tint, fontName, extra = {}) {
  const properties = {
    BackgroundTransparency: 1,
    Font: enumValue("Font", fontName),
    Position: extra.position || udim2(0, 10, 0, 6),
    Size: extra.size || udim2(1, -20, 0.45, 0),
    Text: text,
    TextColor3: color(tint),
    TextSize: size,
    TextWrapped: true,
    TextXAlignment: enumValue("TextXAlignment", extra.align || "Center"),
    TextYAlignment: enumValue("TextYAlignment", "Center"),
  };
  return { className: "TextLabel", name, properties };
}

function worldSign(name, position, heading, subtitle, accent) {
  const anchor = part(name + "Anchor", [0.6, 0.6, 0.6], position, [14, 23, 31], "SmoothPlastic", {
    canCollide: false,
    transparency: 1,
  });
  anchor.children = [{
    className: "BillboardGui",
    name: "WorldLabel",
    properties: {
      AlwaysOnTop: true,
      LightInfluence: 0,
      MaxDistance: 230,
      Size: udim2(0, 320, 0, 92),
      StudsOffsetWorldSpace: v3(0, 4.2, 0),
    },
    children: [
      {
        className: "Frame",
        name: "Panel",
        properties: {
          BackgroundColor3: color([13, 23, 32]),
          BackgroundTransparency: 0.08,
          BorderSizePixel: 0,
          Size: udim2(1, 0, 1, 0),
        },
        children: [
          textLabel("Heading", heading, 23, [246, 249, 250], "GothamBlack", {
            align: "Center",
          }),
          {
            className: "TextLabel",
            name: "Subtitle",
            properties: {
              BackgroundTransparency: 1,
              Font: enumValue("Font", "GothamMedium"),
              Position: udim2(0, 10, 0.56, 0),
              Size: udim2(1, -20, 0.35, 0),
              Text: subtitle,
              TextColor3: color(accent),
              TextSize: 13,
              TextWrapped: true,
              TextXAlignment: enumValue("TextXAlignment", "Center"),
              TextYAlignment: enumValue("TextYAlignment", "Center"),
            },
          },
        ],
      },
    ],
  }];
  return anchor;
}

function prompt(name, action, object) {
  return {
    className: "ProximityPrompt",
    name,
    properties: {
      ActionText: action,
      HoldDuration: 0,
      KeyboardKeyCode: enumValue("KeyCode", "E"),
      MaxActivationDistance: 12,
      ObjectText: object,
      RequiresLineOfSight: false,
    },
  };
}

function terminal(name, position, accent, promptName, pageAction, subtitle) {
  const [x, y, z] = position;
  const base = part("TerminalBase", [5, 3, 4], [x, y + 1.5, z], [31, 46, 57], "Metal");
  const face = part("Screen", [3.4, 1.8, 0.24], [x, y + 3.3, z - 1.35], [10, 25, 33], "SmoothPlastic", {
    canCollide: false,
    children: [prompt(promptName, pageAction, name)],
  });
  const glow = part("ScreenGlow", [2.8, 1.3, 0.08], [x, y + 3.32, z - 1.51], accent, "Neon", {
    canCollide: false,
    transparency: 0.18,
  });
  const light = part("StatusLight", [0.34, 0.34, 0.16], [x + 1.55, y + 2.05, z - 1.42], accent, "Neon", {
    canCollide: false,
  });
  return {
    className: "Model",
    name,
    children: [base, face, glow, light, worldSign("Label", [x, y + 3.4, z], name, subtitle, accent)],
  };
}

function officeModel() {
  const office = [];
  const wall = [42, 61, 72];
  const dark = [23, 35, 44];
  const teal = [64, 215, 196];
  const wood = [126, 91, 63];
  const glassOptions = { material: "Glass", transparency: 0.38, canCollide: false };

  office.push(part("OfficeFloor", [28, 0.2, 22], [32, 0.6, -27], [42, 55, 64], "Concrete"));
  office.push(part("OfficeBackWall", [28, 9, 0.7], [32, 5.2, -38], wall, "Metal"));
  office.push(part("OfficeLeftWall", [0.7, 9, 22], [18, 5.2, -27], wall, "Metal"));
  office.push(part("OfficeRightWall", [0.7, 9, 22], [46, 5.2, -27], wall, "Metal"));
  office.push(part("OfficeFrontWallLeft", [8, 3.2, 0.7], [22, 2.3, -16], wall, "Metal"));
  office.push(part("OfficeFrontWallRight", [8, 3.2, 0.7], [42, 2.3, -16], wall, "Metal"));
  office.push(part("OfficeFrontWindowLeft", [8, 4.7, 0.28], [22, 6.25, -16], [108, 187, 198], "Glass", glassOptions));
  office.push(part("OfficeFrontWindowRight", [8, 4.7, 0.28], [42, 6.25, -16], [108, 187, 198], "Glass", glassOptions));
  office.push(part("OfficeDoorLeft", [0.25, 7.8, 0.5], [27, 4.8, -16], teal, "Neon", { canCollide: false, transparency: 0.18 }));
  office.push(part("OfficeDoorRight", [0.25, 7.8, 0.5], [37, 4.8, -16], teal, "Neon", { canCollide: false, transparency: 0.18 }));
  office.push(part("OfficeRoof", [29, 0.8, 23], [32, 10.1, -27], dark, "Metal"));
  office.push(part("OfficeRoofGlow", [22, 0.12, 0.22], [32, 9.62, -16], teal, "Neon", { canCollide: false }));

  // Director's workstation: desk, monitor, chair, shelves and a planning board.
  office.push(part("DeskTop", [9, 0.38, 3.2], [33, 1.35, -30], wood, "WoodPlanks"));
  for (const x of [29.2, 36.8]) {
    office.push(part("DeskLeg", [0.35, 1.2, 0.35], [x, 0.78, -30], dark, "Metal"));
  }
  office.push(part("MonitorStand", [0.35, 0.8, 0.35], [33, 1.88, -31], [105, 124, 135], "Metal"));
  office.push(part("Monitor", [3.4, 2, 0.24], [33, 3.16, -31], [18, 40, 50], "SmoothPlastic"));
  office.push(part("MonitorScreen", [2.9, 1.5, 0.08], [33, 3.18, -31.18], teal, "Neon", { canCollide: false, transparency: 0.12 }));
  office.push(part("Keyboard", [2.4, 0.12, 0.72], [33, 1.62, -28.7], [38, 52, 60], "SmoothPlastic"));
  office.push(part("OfficeChairSeat", [2.2, 0.35, 2], [33, 1.25, -26.2], [32, 42, 49], "SmoothPlastic"));
  office.push(part("OfficeChairBack", [2.2, 2.4, 0.35], [33, 2.5, -25.4], [32, 42, 49], "SmoothPlastic"));
  office.push(part("OfficeChairStem", [0.35, 1, 0.35], [33, 0.72, -26.2], [116, 131, 140], "Metal"));
  office.push(part("MeetingTable", [6.5, 0.35, 2.8], [24, 1.3, -23], wood, "WoodPlanks"));
  office.push(part("PlanningBoard", [10, 3.6, 0.28], [32, 6.25, -37.4], [210, 224, 224], "SmoothPlastic"));
  office.push(part("BoardHeader", [8, 0.25, 0.1], [32, 7.2, -37.2], teal, "Neon", { canCollide: false }));

  office.push(part("FileCabinet", [2.4, 4.2, 2], [43.3, 2.8, -21.5], [55, 70, 78], "Metal"));
  for (const y of [1.8, 2.8, 3.8]) {
    office.push(part("CabinetHandle", [1, 0.08, 0.08], [43.3, y, -20.45], [156, 176, 181], "Metal", { canCollide: false }));
  }
  office.push(part("DocumentShelf", [2.2, 5.7, 1.5], [20.5, 3.55, -34.7], [47, 63, 72], "Metal"));
  for (const y of [1.5, 2.8, 4.1, 5.4]) {
    office.push(part("ShelfBoard", [2.4, 0.14, 1.7], [20.5, y, -34.7], [120, 145, 151], "Metal"));
  }
  office.push(part("OfficePlantPot", [1.4, 1.5, 1.4], [19.8, 1.55, -19], [181, 124, 77], "Concrete"));
  office.push(part("OfficePlant", [2.1, 3.3, 2.1], [19.8, 3.75, -19], [75, 158, 110], "LeafyGrass", { shape: "Ball", canCollide: false }));
  office.push(worldSign("OfficeTitle", [32, 8, -15.2], "ВАШ ОФИС", "Планирование · контроль производства · продажи", teal));
  return { className: "Model", name: "Офис владельца", children: office };
}

export function createStaticWorld() {
  const parts = [];
  const concrete = [49, 64, 69];
  const floor = [37, 47, 55];
  const wall = [33, 48, 59];
  const trim = [56, 78, 89];
  const asphalt = [34, 43, 50];
  const neon = [90, 232, 217];
  const gold = [239, 181, 84];

  parts.push(part("Island", [430, 4, 430], [0, -3, 0], concrete, "Concrete"));
  parts.push(part("FactoryFloor", [120, 1, 86], [0, 0, 0], floor, "Concrete"));
  parts.push(part("NorthWall", [120, 18, 2], [0, 9.5, -43], wall));
  parts.push(part("WestWall", [2, 18, 86], [-59, 9.5, 0], wall));
  parts.push(part("EastWall", [2, 18, 86], [59, 9.5, 0], wall));
  parts.push(part("SouthWallLeft", [39, 18, 2], [-40.5, 9.5, 43], wall));
  parts.push(part("SouthWallRight", [39, 18, 2], [40.5, 9.5, 43], wall));

  for (const x of [-54, -42, -30, 30, 42, 54]) parts.push(part("WallRib", [0.55, 17, 1], [x, 9.5, 41.8], trim));
  for (const z of [-31, -9, 13, 35]) parts.push(part("RoofTruss", [120, 0.9, 1.1], [0, 17.6, z], trim));
  for (const x of [-37, -12, 13, 38]) parts.push(part("CeilingLight", [0.35, 0.15, 17], [x, 16.8, 0], neon, "Neon", { canCollide: false, transparency: 0.08 }));
  parts.push(part("FactorySignPanel", [42, 5, 0.8], [0, 13.4, 41.7], [16, 29, 38], "Metal", { canCollide: false }));
  parts.push(worldSign("FactoryTitle", [0, 13.4, 40.9], "МОТОРНЫЙ ЦЕХ", "Инженерия · производство · испытания", [62, 217, 198]));

  parts.push(part("TrackExit", [24, 0.6, 75], [0, -0.15, 70], asphalt, "Asphalt"));
  parts.push(part("TrackSouth", [220, 0.6, 21], [0, -0.15, 101], asphalt, "Asphalt"));
  parts.push(part("TrackNorth", [220, 0.6, 21], [0, -0.15, -101], asphalt, "Asphalt"));
  parts.push(part("TrackWest", [21, 0.6, 202], [-99.5, -0.15, 0], asphalt, "Asphalt"));
  parts.push(part("TrackEast", [21, 0.6, 202], [99.5, -0.15, 0], asphalt, "Asphalt"));
  for (let z = 45; z <= 92; z += 16) parts.push(part("ExitLine", [0.6, 0.08, 7], [0, 0.22, z], [233, 198, 101], "Neon", { canCollide: false }));
  for (let x = -90; x <= 90; x += 18) parts.push(part("TrackMarker", [7, 0.08, 0.45], [x, 0.22, 101], [111, 194, 192], "Neon", { canCollide: false }));
  for (const position of [[-99.5, 1, -58], [99.5, 1, 58], [52, 1, 101], [-52, 1, -101]]) {
    parts.push(part("TrackPylon", [2.2, 2.2, 2.2], position, gold, "Neon", { shape: "Ball", canCollide: false }));
  }
  parts.push(worldSign("TrackTitle", [17, 7, 60], "ИСПЫТАТЕЛЬНЫЙ КОНТУР", "Проедь 120 м для бонуса к оценке", gold));

  parts.push(part("LineBase", [12, 0.8, 31], [0, 0.95, -8], [23, 34, 42], "Metal"));
  parts.push(part("ConveyorBelt", [9.5, 0.25, 27], [0, 1.48, -8], [25, 37, 43], "DiamondPlate"));
  for (let z = -20; z <= 4; z += 4) parts.push(part("ConveyorRoller", [10, 0.48, 0.48], [0, 1.36, z], [82, 105, 111], "Metal", { shape: "Cylinder" }));
  for (const x of [-7.5, 7.5]) {
    parts.push(part("LineStatusPost", [0.7, 8, 0.7], [x, 4.4, -8], [46, 63, 72], "Metal"));
    parts.push(part("LineStatusLight", [0.9, 0.9, 0.9], [x, 8.6, -8], [53, 221, 184], "Neon", { canCollide: false }));
  }
  parts.push(part("RobotBase", [3.2, 1.1, 3.2], [-16, 0.8, -12], [47, 67, 77], "Metal"));
  parts.push(part("RobotArmLower", [1.1, 7, 1.1], [-16, 4.4, -12], [63, 197, 185], "Metal"));
  parts.push(part("RobotArmUpper", [7, 1, 1], [-12.2, 7.6, -12], [63, 197, 185], "Metal"));
  parts.push(part("RobotTool", [1, 2.4, 1], [-8.8, 6.4, -12], gold, "Metal"));
  parts.push(part("RobotBase2", [3.2, 1.1, 3.2], [16, 0.8, -4], [47, 67, 77], "Metal"));
  parts.push(part("RobotArmLower2", [1.1, 7, 1.1], [16, 4.4, -4], [63, 197, 185], "Metal"));
  parts.push(part("RobotArmUpper2", [7, 1, 1], [12.2, 7.6, -4], [63, 197, 185], "Metal"));
  parts.push(part("RobotTool2", [1, 2.4, 1], [8.8, 6.4, -4], gold, "Metal"));

  parts.push(terminal("КОНСТРУКТОР", [-43, 0.5, 1], [67, 213, 198], "DesignPrompt", "Открыть проектирование", "Выбери кузов и комплектующие"));
  parts.push(terminal("АВТОЦЕХ", [0, 0.5, -30], [96, 174, 255], "AutomationPrompt", "Улучшить линию", "Автоматическая сборка"));
  parts.push(terminal("БЮРО ОЦЕНКИ", [43, 0.5, 1], [240, 177, 81], "MarketPrompt", "Оценить или продать", "Спрос меняется со временем"));
  parts.push(officeModel());

  parts.push({
    className: "SpawnLocation",
    name: "WorkshopSpawn",
    properties: {
      Anchored: true,
      CanCollide: true,
      CFrame: cframe(-44, 0.9, 24),
      Color: color([58, 199, 183]),
      Duration: 0,
      Material: enumValue("Material", "Neon"),
      Neutral: true,
      Size: v3(9, 1, 9),
      Transparency: 0.2,
    },
  });
  parts.push(worldSign("EntranceTitle", [0, 8, 50], "ВЫЕЗД НА ПОЛИГОН", "Собери машину · нажми E у терминала · испытай её", [239, 181, 84]));

  return {
    className: "Folder",
    name: "MotorWorksWorld",
    children: parts,
  };
}
