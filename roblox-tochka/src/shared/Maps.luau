--[[
	Пять карт. Сама геометрия лежит в ServerStorage.Maps — её можно править прямо в Studio.
	Main — режим, под который карта строилась; остальные режимы тоже работают на каждой.
]]
local Maps = {}

local function rgb(r, g, b)
	return Color3.fromRGB(r, g, b)
end

Maps.Modes = {
	Bomb = { Id = "Bomb", Name = "Подрыв", Info = "Террористы закладывают заряд на точке А или Б. Правительство обезвреживает." },
	Hold = { Id = "Hold", Name = "Удержание", Info = "Террористы держат точку, пока шкала не заполнится. Правительство выбивает их." },
	Elim = { Id = "Elim", Name = "Ликвидация", Info = "Без точек. Раунд берёт команда, у которой остались живые." },
}
Maps.ModeOrder = { "Bomb", "Hold", "Elim" }

Maps.Order = { "Sandstone", "Foundry", "Metro", "Harbor", "Polar" }

Maps.List = {
	Sandstone = {
		Name = "Песчаник", Info = "Южный городок, полдень. Длинная улица, крытый проход и две открытые точки.",
		Main = "Bomb", Ambient = "Desert", Weather = "Dust", Reverb = "City",
		Light = {
			ClockTime = 14.2, Brightness = 3, Ambient = rgb(120, 104, 86), OutdoorAmbient = rgb(150, 134, 112), Exposure = -0.1,
			Air = { Density = 0.3, Offset = 0.2, Color = rgb(226, 200, 160), Decay = rgb(180, 140, 100), Glare = 0.3, Haze = 2 },
			Grade = { Tint = rgb(255, 244, 226), Contrast = 0.14, Saturation = -0.12 },
		},
	},
	Foundry = {
		Name = "Завод", Info = "Литейный цех под вечер. Точка — пульт управления над потоком металла.",
		Main = "Hold", Ambient = "Factory", Weather = "Embers", Reverb = "Hangar",
		Light = {
			ClockTime = 17.7, Brightness = 1.6, Ambient = rgb(78, 74, 74), OutdoorAmbient = rgb(112, 98, 92), Exposure = 0.15,
			Air = { Density = 0.34, Offset = 0, Color = rgb(190, 160, 140), Decay = rgb(120, 80, 60), Glare = 0.2, Haze = 2.2 },
			Grade = { Tint = rgb(255, 236, 220), Contrast = 0.18, Saturation = -0.16 },
		},
	},
	Metro = {
		Name = "Метро", Info = "Закрытая станция. Колонны, пути и вагоны: ближний бой в полутьме.",
		Main = "Hold", Ambient = "Metro", Weather = "None", Reverb = "StoneCorridor",
		Light = {
			ClockTime = 0, Brightness = 0.6, Ambient = rgb(70, 74, 80), OutdoorAmbient = rgb(66, 70, 76), Exposure = 0.3,
			Air = { Density = 0.28, Offset = 0, Color = rgb(120, 128, 136), Decay = rgb(60, 66, 76), Glare = 0, Haze = 1.2 },
			Grade = { Tint = rgb(236, 246, 255), Contrast = 0.2, Saturation = -0.22 },
		},
	},
	Harbor = {
		Name = "Порт", Info = "Ночь, ливень, лабиринт контейнеров и склад у воды.",
		Main = "Bomb", Ambient = "Harbor", Weather = "Rain", Reverb = "City",
		Light = {
			ClockTime = 2.5, Brightness = 1, Ambient = rgb(62, 70, 84), OutdoorAmbient = rgb(74, 86, 104), Exposure = 0.45,
			Air = { Density = 0.36, Offset = 0, Color = rgb(110, 126, 148), Decay = rgb(50, 60, 80), Glare = 0, Haze = 2 },
			Grade = { Tint = rgb(226, 238, 255), Contrast = 0.2, Saturation = -0.2 },
		},
	},
	Polar = {
		Name = "Полярная станция", Info = "Метель, бункеры и радар в центре. На открытом снегу долго не живут.",
		Main = "Hold", Ambient = "Arctic", Weather = "Snow", Reverb = "Plain",
		Light = {
			ClockTime = 9.6, Brightness = 1.9, Ambient = rgb(118, 128, 140), OutdoorAmbient = rgb(150, 162, 176), Exposure = -0.15,
			Air = { Density = 0.42, Offset = 0.1, Color = rgb(214, 224, 234), Decay = rgb(150, 166, 184), Glare = 0.1, Haze = 2.6 },
			Grade = { Tint = rgb(238, 246, 255), Contrast = 0.12, Saturation = -0.26 },
		},
	},
}

function Maps.get(id: string?): any
	return id and Maps.List[id] or nil
end

return Maps
