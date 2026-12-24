--[[
	Карты. Сама геометрия лежит в ServerStorage.Maps — её можно править прямо в Studio.
	Dark — сколько участков на ночной карте остаются без света.
	Story — шаги миссии. At и Time — занять место и продержаться столько секунд, Bag и To — взять портфель
	здесь и донести туда. Do — задание мятежникам, Stop — правительству, Win — чем кончилось дело.
	Main — режим, под который карта строилась; остальные режимы тоже работают на каждой.
]]
local Maps = {}

local function rgb(r, g, b)
	return Color3.fromRGB(r, g, b)
end

--[[
	Режимы.
	Pool — из каких карт выбирают, Rule — по чьим правилам идёт раунд, Size — бойцов в команде,
	Swap — после какого раунда смена сторон, Wins — до скольких побед, Time — длина раунда.
	Open — матч уже идёт, и войти в него можно в любую минуту; остальные режимы собирают игроков и ждут.
	Waves — когда за раунд возвращаются павшие (секунды от начала), Drones — раздают ли FPV-дроны.
]]
Maps.Modes = {
	Bomb = { Id = "Bomb", Name = "Подрыв", Tag = "5 на 5", Info = "Мятежники закладывают заряд на точке А или Б. Правительство обезвреживает." },
	Hold = { Id = "Hold", Name = "Удержание", Tag = "5 на 5", Info = "Мятежники держат точку, пока шкала не заполнится. Правительство выбивает их." },
	Siege = { Id = "Siege", Name = "Штурм", Tag = "15 на 15", Pool = "Big", Open = true, Info = "Большие карты, заряд и FPV-дроны через раунд. Раунд идёт, пока одна команда не ляжет целиком или не выйдет время. Войти можно в любую минуту.", Rule = "Bomb", Size = 15, Wins = 6, Swap = 3, Time = 390, Drones = true },
	Case = { Id = "Case", Name = "Документы", Tag = "5 на 5", Info = "Посреди карты лежит портфель с бумагами. Обе команды хотят одного: унести его на свою базу." },
	Duel = { Id = "Duel", Name = "Дуэль", Tag = "1 на 1", Pool = "Duel", Info = "Один на один с другом: назовите ему слово, и вы встретитесь. До пяти побед.", Rule = "Elim", Size = 1, Wins = 5, Swap = 4, Time = 90 },
	War = { Id = "War", Name = "Война", Tag = "20 на 20", Pool = "War", Open = true, Info = "Раунд — полчаса, до трёх побед, карта остаётся разбитой. Павшие возвращаются каждые пять минут, после середины раунда — один раз, потом никого. Высота в центре решает, если никто не лёг.", Size = 20, Wins = 3, Swap = 2, Time = 1800, Waves = { 300, 600, 900, 1500 }, DroneEvery = 300, Drones = true },
	Story = { Id = "Story", Name = "Миссия", Tag = "5 на 5", Pool = "Film", Info = "Редкие карты по мотивам кино. Мятежники делают дело в три шага, правительство срывает. До последнего шага павшие возвращаются.", Wins = 3, Swap = 2, Time = 180 },
	Train = { Id = "Train", Name = "Обучение", Tag = "Один", Pool = "Range", Hidden = true, Info = "Полигон: всё, что умеет боец, по шагам и своими руками.", Size = 1, Wins = 1, Swap = 99, Time = 1800 },
	Elim = { Id = "Elim", Name = "Ликвидация", Tag = "5 на 5", Info = "Без точек. Раунд берёт команда, у которой остались живые." },
}
Maps.ModeOrder = { "Bomb", "Story", "Hold", "Elim", "Case", "Duel", "Siege", "War" }

Maps.Order = { "Yard", "Roadside", "Sandstone", "Foundry", "Metro", "Harbor", "Polar", "Caravan", "Depot", "School", "Market", "Hospital", "Dacha", "Mall", "Cottage" }
Maps.Big = { "District", "Airfield", "Village", "Plant" } -- 15 на 15
Maps.Duel = { "Parking", "Rooftop", "Courtyard" } -- один на один
Maps.War = { "Front" } -- 20 на 20
Maps.Range = { "Range" } -- обучение: в списках карт его нет
Maps.Film = { "Boomer", "Brat", "Brigada" } -- редкие карты по мотивам кино: появляются и пропадают сами, см. Films
Maps.All = table.clone(Maps.Order)
for _, id in Maps.Big do
	table.insert(Maps.All, id)
end

-- Карты режима. Кино открыто не всегда: кому и когда, решает Films
function Maps.pool(mode: string): { string }
	local def = Maps.Modes[mode]
	return if def and def.Pool then (Maps :: any)[def.Pool] else Maps.Order
end

Maps.List = {
	Cottage = {
		Name = "Захваченный дом", Info = "Мятежники заняли дом за кирпичным забором. Правительство подъезжает на автобусе и выходит у ворот.",
		Main = "Hold", Ambient = "Forest", Weather = "None", Reverb = "City", Ride = 16, -- закупка длится, пока едут и выходят
		Light = {
			ClockTime = 16.8, Brightness = 2.1, Ambient = rgb(92, 92, 92), OutdoorAmbient = rgb(128, 126, 124), Exposure = 0,
			Air = { Density = 0.3, Offset = 0.1, Color = rgb(204, 196, 184), Decay = rgb(140, 116, 94), Glare = 0.2, Haze = 1.8 },
			Grade = { Tint = rgb(255, 246, 234), Contrast = 0.14, Saturation = -0.14 },
		},
	},
	Range = {
		Name = "Полигон", Info = "Обучение: всё, что умеет боец, по шагам и своими руками.",
		Main = "Train", Ambient = "Forest", Weather = "None", Reverb = "City",
		Light = {
			ClockTime = 13.4, Brightness = 2.5, Ambient = rgb(104, 104, 104), OutdoorAmbient = rgb(140, 140, 140), Exposure = 0,
			Air = { Density = 0.26, Offset = 0.1, Color = rgb(206, 208, 206), Decay = rgb(130, 126, 118), Glare = 0.1, Haze = 1.4 },
			Grade = { Tint = rgb(255, 252, 246), Contrast = 0.12, Saturation = -0.1 },
		},
	},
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
		Main = "Hold", Ambient = "Metro", Weather = "None", Dark = 3, Reverb = "StoneCorridor",
		Light = {
			ClockTime = 0, Brightness = 0.5, Ambient = rgb(44, 47, 52), OutdoorAmbient = rgb(42, 45, 50), Exposure = 0.3,
			Air = { Density = 0.28, Offset = 0, Color = rgb(120, 128, 136), Decay = rgb(60, 66, 76), Glare = 0, Haze = 1.2 },
			Grade = { Tint = rgb(236, 246, 255), Contrast = 0.2, Saturation = -0.22 },
		},
	},
	Harbor = {
		Name = "Порт", Info = "Ночь, ливень, лабиринт контейнеров и склад у воды.",
		Main = "Bomb", Ambient = "Harbor", Weather = "Rain", Reverb = "City", Dark = 3,
		Light = {
			ClockTime = 2.5, Brightness = 0.7, Ambient = rgb(40, 46, 58), OutdoorAmbient = rgb(48, 56, 72), Exposure = 0.4,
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
	Caravan = {
		Name = "Караван-сарай", Info = "Пустыня на закате. Двор с фонтаном, терраса с башней и крытый базар.",
		Main = "Bomb", Ambient = "Desert", Weather = "Dust", Reverb = "City",
		Light = {
			ClockTime = 16.6, Brightness = 2.7, Ambient = rgb(118, 92, 84), OutdoorAmbient = rgb(150, 118, 104), Exposure = 0,
			Air = { Density = 0.31, Offset = 0.15, Color = rgb(236, 190, 146), Decay = rgb(180, 104, 78), Glare = 0.35, Haze = 2 },
			Grade = { Tint = rgb(255, 238, 220), Contrast = 0.15, Saturation = -0.06 },
		},
	},
	Yard = {
		Name = "Двор", Info = "Двор пятиэтажек осенним вечером: сквозные подъезды, парковка, площадка, гаражи и котельная.",
		Main = "Bomb", Ambient = "Harbor", Weather = "Rain", Reverb = "City",
		Light = {
			ClockTime = 17.4, Brightness = 1.5, Ambient = rgb(88, 90, 100), OutdoorAmbient = rgb(118, 120, 132), Exposure = 0.2,
			Air = { Density = 0.32, Offset = 0.05, Color = rgb(168, 166, 172), Decay = rgb(104, 98, 110), Glare = 0.1, Haze = 2 },
			Grade = { Tint = rgb(246, 242, 240), Contrast = 0.16, Saturation = -0.1 },
		},
	},
	Depot = {
		Name = "Депо", Info = "Туманное утро на запасных путях. Вагоны, ремонтный цех и нефтебаза.",
		Main = "Bomb", Ambient = "Factory", Weather = "None", Reverb = "City",
		Light = {
			ClockTime = 7.4, Brightness = 1.7, Ambient = rgb(98, 100, 102), OutdoorAmbient = rgb(130, 132, 134), Exposure = 0.1,
			Air = { Density = 0.4, Offset = 0.05, Color = rgb(196, 196, 190), Decay = rgb(140, 134, 124), Glare = 0.15, Haze = 2.6 },
			Grade = { Tint = rgb(250, 246, 236), Contrast = 0.14, Saturation = -0.18 },
		},
	},
	Roadside = {
		Name = "Заправка", Info = "Трасса за городом: АЗС с магазином, шиномонтаж, мотель и кафе. Дорогу перебегают под огнём.",
		Main = "Bomb", Ambient = "Harbor", Weather = "None", Reverb = "Plain",
		Light = {
			ClockTime = 18.1, Brightness = 1.7, Ambient = rgb(84, 82, 92), OutdoorAmbient = rgb(118, 112, 120), Exposure = 0.2,
			Air = { Density = 0.3, Offset = 0.1, Color = rgb(214, 172, 146), Decay = rgb(120, 92, 98), Glare = 0.3, Haze = 1.9 },
			Grade = { Tint = rgb(255, 240, 228), Contrast = 0.15, Saturation = -0.06 },
		},
	},
	District = {
		Name = "Микрорайон", Info = "Шесть жилых домов, универсам, поликлиника и хоккейная коробка посередине.",
		Main = "Siege", Ambient = "Harbor", Weather = "None", Reverb = "City", Big = true,
		Light = {
			ClockTime = 16.4, Brightness = 2.2, Ambient = rgb(98, 98, 104), OutdoorAmbient = rgb(130, 130, 138), Exposure = 0.05,
			Air = { Density = 0.27, Offset = 0.1, Color = rgb(196, 190, 186), Decay = rgb(120, 112, 112), Glare = 0.25, Haze = 1.7 },
			Grade = { Tint = rgb(255, 246, 234), Contrast = 0.14, Saturation = -0.1 },
		},
	},
	Airfield = {
		Name = "Аэродром", Info = "Военный аэродром: ангары, транспортные самолёты, казармы и вышка над полосой.",
		Main = "Siege", Ambient = "Arctic", Weather = "None", Reverb = "Plain", Big = true,
		Light = {
			ClockTime = 8.2, Brightness = 2.1, Ambient = rgb(102, 106, 112), OutdoorAmbient = rgb(136, 142, 150), Exposure = 0.05,
			Air = { Density = 0.3, Offset = 0.1, Color = rgb(198, 208, 216), Decay = rgb(130, 134, 142), Glare = 0.2, Haze = 1.9 },
			Grade = { Tint = rgb(246, 250, 255), Contrast = 0.14, Saturation = -0.14 },
		},
	},
	Village = {
		Name = "Село", Info = "Избы с дворами, ручей с мостами, ферма и элеватор. Сквозь дома можно пройти.",
		Main = "Siege", Ambient = "Desert", Weather = "None", Reverb = "Plain", Big = true,
		Light = {
			ClockTime = 17.2, Brightness = 2.3, Ambient = rgb(104, 96, 88), OutdoorAmbient = rgb(136, 126, 114), Exposure = 0.05,
			Air = { Density = 0.27, Offset = 0.12, Color = rgb(226, 196, 156), Decay = rgb(140, 108, 90), Glare = 0.35, Haze = 1.7 },
			Grade = { Tint = rgb(255, 242, 224), Contrast = 0.14, Saturation = -0.02 },
		},
	},
	School = {
		Name = "Школа", Info = "Сентябрьское утро: коридоры и классы, спортзал, столовая, стадион с трибуной.",
		Main = "Bomb", Ambient = "Harbor", Weather = "None", Reverb = "City",
		Light = {
			ClockTime = 8.6, Brightness = 2.3, Ambient = rgb(102, 102, 106), OutdoorAmbient = rgb(138, 138, 142), Exposure = 0.05,
			Air = { Density = 0.27, Offset = 0.1, Color = rgb(206, 206, 202), Decay = rgb(140, 132, 124), Glare = 0.25, Haze = 1.6 },
			Grade = { Tint = rgb(255, 250, 240), Contrast = 0.13, Saturation = -0.04 },
		},
	},
	Market = {
		Name = "Рынок", Info = "Ряды под цветными навесами, крытый павильон и контейнеры. Пули навес не держит.",
		Main = "Bomb", Ambient = "Desert", Weather = "Dust", Reverb = "City",
		Light = {
			ClockTime = 12.4, Brightness = 2.7, Ambient = rgb(112, 106, 98), OutdoorAmbient = rgb(146, 138, 126), Exposure = -0.05,
			Air = { Density = 0.27, Offset = 0.1, Color = rgb(220, 206, 184), Decay = rgb(160, 136, 110), Glare = 0.25, Haze = 1.7 },
			Grade = { Tint = rgb(255, 248, 234), Contrast = 0.14, Saturation = 0 },
		},
	},
	Hospital = {
		Name = "Больница", Info = "Заброшенный корпус в парке: длинный коридор, палаты, операционная и морг.",
		Main = "Hold", Ambient = "Arctic", Weather = "Rain", Reverb = "City", Dark = 3,
		Light = {
			ClockTime = 5.4, Brightness = 0.9, Ambient = rgb(56, 64, 72), OutdoorAmbient = rgb(72, 82, 92), Exposure = 0.35,
			Air = { Density = 0.38, Offset = 0.1, Color = rgb(138, 154, 164), Decay = rgb(74, 84, 96), Glare = 0, Haze = 2.3 },
			Grade = { Tint = rgb(228, 244, 242), Contrast = 0.18, Saturation = -0.2 },
		},
	},
	Dacha = {
		Name = "Дачи", Info = "Шесть участков, колодец, пруд и платформа электрички. Заборы простреливаются насквозь.",
		Main = "Bomb", Ambient = "Desert", Weather = "None", Reverb = "Plain",
		Light = {
			ClockTime = 18.2, Brightness = 2.2, Ambient = rgb(100, 90, 88), OutdoorAmbient = rgb(132, 118, 112), Exposure = 0.1,
			Air = { Density = 0.26, Offset = 0.1, Color = rgb(236, 188, 146), Decay = rgb(150, 104, 92), Glare = 0.4, Haze = 1.7 },
			Grade = { Tint = rgb(255, 240, 220), Contrast = 0.14, Saturation = 0.02 },
		},
	},
	Mall = {
		Name = "Торговый центр", Info = "Атриум с фонтаном, двенадцать магазинов, разгрузка и крытая стоянка.",
		Main = "Hold", Ambient = "Harbor", Weather = "None", Reverb = "Hangar",
		Light = {
			ClockTime = 20.6, Brightness = 0.9, Ambient = rgb(66, 68, 82), OutdoorAmbient = rgb(82, 84, 102), Exposure = 0.35,
			Air = { Density = 0.3, Offset = 0.1, Color = rgb(128, 126, 158), Decay = rgb(66, 60, 86), Glare = 0.1, Haze = 1.8 },
			Grade = { Tint = rgb(240, 242, 255), Contrast = 0.18, Saturation = -0.04 },
		},
	},
	Plant = {
		Name = "Комбинат", Info = "Четыре цеха, резервуары, эстакада с трубами, котельная и железная дорога.",
		Main = "Siege", Ambient = "Factory", Weather = "Embers", Reverb = "City", Big = true,
		Light = {
			ClockTime = 16.9, Brightness = 2, Ambient = rgb(94, 90, 90), OutdoorAmbient = rgb(126, 118, 114), Exposure = 0.08,
			Air = { Density = 0.3, Offset = 0.1, Color = rgb(206, 178, 152), Decay = rgb(126, 94, 80), Glare = 0.25, Haze = 2 },
			Grade = { Tint = rgb(255, 242, 226), Contrast = 0.16, Saturation = -0.1 },
		},
	},
	Front = {
		Name = "Передовая", Info = "Окопы, блиндажи, сожжённая деревня и высота с дотом. Воронки остаются до конца матча.",
		Main = "War", Ambient = "Arctic", Weather = "Dust", Reverb = "Plain", Big = true,
		Light = {
			ClockTime = 7.1, Brightness = 1.7, Ambient = rgb(92, 90, 88), OutdoorAmbient = rgb(122, 120, 116), Exposure = 0.12,
			Air = { Density = 0.38, Offset = 0.1, Color = rgb(178, 170, 156), Decay = rgb(112, 100, 90), Glare = 0.15, Haze = 2.6 },
			Grade = { Tint = rgb(246, 240, 226), Contrast = 0.17, Saturation = -0.26 },
		},
	},
	Parking = {
		Name = "Паркинг", Info = "Подземная стоянка: колонны, машины и две стены.",
		Main = "Duel", Ambient = "Metro", Weather = "None", Reverb = "StoneCorridor", Dark = 3,
		Light = {
			ClockTime = 0, Brightness = 0.6, Ambient = rgb(52, 56, 60), OutdoorAmbient = rgb(50, 54, 58), Exposure = 0.3,
			Air = { Density = 0.24, Offset = 0.1, Color = rgb(120, 130, 136), Decay = rgb(60, 66, 74), Glare = 0, Haze = 1.1 },
			Grade = { Tint = rgb(236, 248, 250), Contrast = 0.18, Saturation = -0.14 },
		},
	},
	Rooftop = {
		Name = "Крыша", Info = "Плоская крыша в вечернем городе: вентиляция, трубы и машинное отделение.",
		Main = "Duel", Ambient = "Arctic", Weather = "None", Reverb = "Plain",
		Light = {
			ClockTime = 18.4, Brightness = 1.8, Ambient = rgb(90, 82, 96), OutdoorAmbient = rgb(120, 108, 122), Exposure = 0.18,
			Air = { Density = 0.26, Offset = 0.1, Color = rgb(232, 170, 150), Decay = rgb(128, 86, 110), Glare = 0.4, Haze = 1.6 },
			Grade = { Tint = rgb(255, 238, 230), Contrast = 0.15, Saturation = 0.02 },
		},
	},
	Courtyard = {
		Name = "Дворик", Info = "Тесный двор: две постройки, дерево посередине и машины.",
		Main = "Duel", Ambient = "Harbor", Weather = "Rain", Reverb = "City",
		Light = {
			ClockTime = 9.4, Brightness = 1.7, Ambient = rgb(96, 100, 104), OutdoorAmbient = rgb(128, 132, 136), Exposure = 0.1,
			Air = { Density = 0.32, Offset = 0.1, Color = rgb(178, 186, 192), Decay = rgb(110, 116, 124), Glare = 0.1, Haze = 1.9 },
			Grade = { Tint = rgb(244, 248, 250), Contrast = 0.14, Saturation = -0.12 },
		},
	},
	Boomer = {
		Name = "Бумер", Info = "Ночная трасса, мокрый асфальт, придорожное кафе и пост. Чёрная машина стоит с включёнными фарами.",
		Main = "Story", Ambient = "Arctic", Weather = "Snow", Reverb = "Plain", Dark = 3, Film = true, Music = "Boomer",
		Story = { Win = "Бумер ушёл в ночь",
			{ At = "HoldZone", Time = 12, Do = "Заведите чёрную машину", Stop = "Не дайте завести чёрную машину" },
			{ Bag = "SiteA", To = "HoldZone", Do = "Заберите портфель на стоянке фур и несите в машину", Stop = "Не дайте донести портфель до машины" },
			{ At = "SiteB", Time = 10, Do = "Откройте дорогу: займите пост ДПС", Stop = "Удержите пост ДПС" },
		},
		Arms = { "KEDR", "MC21", "OBREZ", "AKM", "AK74", "SKS", "MOSIN", "RPK", "PM", "GLOCK", "TT", "APS" },
		Light = {
			ClockTime = 23.4, Brightness = 0.8, Ambient = rgb(46, 54, 70), OutdoorAmbient = rgb(56, 66, 88), Exposure = 0.4,
			Air = { Density = 0.34, Offset = 0.1, Color = rgb(96, 116, 150), Decay = rgb(36, 46, 68), Glare = 0, Haze = 1.9 },
			Grade = { Tint = rgb(214, 230, 255), Contrast = 0.22, Saturation = -0.3 },
		},
	},
	Brat = {
		Name = "Брат", Info = "Питер девяностых: канал в граните, дворы, трамвай, барахолка и клуб в бывшем цеху.",
		Main = "Story", Ambient = "Harbor", Weather = "Rain", Reverb = "City", Film = true, Music = "Brat",
		Story = { Win = "Свои отбились, долг закрыт",
			{ At = "SiteA", Time = 12, Do = "Перетряхните барахолку: ищите тайник", Stop = "Не подпускайте их к барахолке" },
			{ Bag = "SiteB", To = "SiteA", Do = "Заберите портфель в клубе и верните на барахолку", Stop = "Не дайте вынести портфель из клуба" },
			{ At = "HoldZone", Time = 10, Do = "Удержите мост, пока не подойдёт трамвай", Stop = "Перекройте мост" },
		},
		Arms = { "PPSH", "PPS", "MC21", "OBREZ", "AKM", "MOSIN", "SKS", "DP", "PM", "GLOCK", "TT", "M9" },
		Light = {
			ClockTime = 8.2, Brightness = 1.5, Ambient = rgb(88, 90, 86), OutdoorAmbient = rgb(116, 118, 112), Exposure = 0.15,
			Air = { Density = 0.36, Offset = 0.1, Color = rgb(176, 174, 156), Decay = rgb(108, 104, 90), Glare = 0.05, Haze = 2.2 },
			Grade = { Tint = rgb(248, 240, 212), Contrast = 0.17, Saturation = -0.34 },
		},
	},
	Brigada = {
		Name = "Бригада", Info = "Московская окраина: казино, качалка, автосалон, стройка и ларьки. Вечер, когда делят район.",
		Main = "Story", Ambient = "Harbor", Weather = "None", Reverb = "City", Film = true, Music = "Brigada",
		Story = { Win = "Район за бригадой",
			{ At = "SiteA", Time = 10, Do = "Соберите своих в качалке", Stop = "Разгоните сходку в качалке" },
			{ At = "HoldZone", Time = 14, Do = "Вскройте сейф в казино", Stop = "Защитите сейф в казино" },
			{ Bag = "HoldZone", To = "SiteB", Do = "Отвезите портфель из казино в автосалон", Stop = "Не пустите портфель в автосалон" },
		},
		Arms = { "KEDR", "MP5", "M870", "OBREZ", "AKM", "AK74", "VAL", "SVD", "SKS", "RPK", "PM", "GLOCK", "TT", "APS", "DEAGLE" },
		Light = {
			ClockTime = 17.9, Brightness = 1.9, Ambient = rgb(92, 78, 72), OutdoorAmbient = rgb(122, 100, 90), Exposure = 0.12,
			Air = { Density = 0.3, Offset = 0.1, Color = rgb(232, 160, 104), Decay = rgb(140, 78, 62), Glare = 0.45, Haze = 2 },
			Grade = { Tint = rgb(255, 226, 190), Contrast = 0.2, Saturation = -0.12 },
		},
	},
}

function Maps.get(id: string?): any
	return id and Maps.List[id] or nil
end

return Maps
