--[[
	ТОЧКА — все настройки игры в одном месте.
	Сервер и клиент читают этот модуль, поэтому достаточно поменять число здесь.
]]
local Config = {}

Config.Title = "ТОЧКА"

-- Код игры опирается только на Id ("T" и "G"). Если модерации Roblox не понравится
-- название команды, поменяйте Name и Short — больше ничего трогать не нужно.
Config.Teams = {
	T = {
		Id = "T",
		Enemy = "G",
		Name = "Мятежники",
		Short = "МЯТ",
		Color = Color3.fromRGB(222, 134, 58),
		Skin = Color3.fromRGB(206, 160, 124),
		Uniforms = {
			{ Jacket = Color3.fromRGB(92, 80, 58), Pants = Color3.fromRGB(62, 62, 50), Mask = Color3.fromRGB(34, 34, 36), Gloves = Color3.fromRGB(48, 42, 36), Boots = Color3.fromRGB(36, 31, 27), Vest = Color3.fromRGB(78, 84, 56) },
			{ Jacket = Color3.fromRGB(74, 78, 56), Pants = Color3.fromRGB(72, 64, 50), Mask = Color3.fromRGB(116, 100, 74), Gloves = Color3.fromRGB(40, 38, 34), Boots = Color3.fromRGB(44, 36, 28), Vest = Color3.fromRGB(88, 78, 54) },
			{ Jacket = Color3.fromRGB(52, 52, 54), Pants = Color3.fromRGB(80, 74, 60), Mask = Color3.fromRGB(44, 40, 38), Gloves = Color3.fromRGB(58, 48, 38), Boots = Color3.fromRGB(30, 28, 26), Vest = Color3.fromRGB(70, 74, 52) },
		},
	},
	G = {
		Id = "G",
		Enemy = "T",
		Name = "Силы правительства",
		Short = "СПР",
		Color = Color3.fromRGB(88, 148, 214),
		Skin = Color3.fromRGB(222, 178, 144),
		Uniforms = {
			{ Jacket = Color3.fromRGB(60, 76, 88), Pants = Color3.fromRGB(48, 58, 68), Mask = Color3.fromRGB(42, 48, 54), Gloves = Color3.fromRGB(32, 34, 38), Boots = Color3.fromRGB(26, 27, 30), Vest = Color3.fromRGB(38, 46, 54) },
			{ Jacket = Color3.fromRGB(70, 82, 86), Pants = Color3.fromRGB(56, 64, 70), Mask = Color3.fromRGB(52, 58, 62), Gloves = Color3.fromRGB(36, 38, 40), Boots = Color3.fromRGB(28, 28, 30), Vest = Color3.fromRGB(44, 52, 58) },
		},
	},
}

Config.Match = {
	WinsToFinish = 8, -- матч идёт, пока одна из команд не возьмёт 8 раундов
	SearchTime = 60, -- сколько секунд после «Играть» собираются игроки
	SoloTime = 8, -- на сервере больше никого: ждать некого, старт с ботами
	QuietTime = 15, -- на других серверах люди есть, но этот режим никто не ждёт
	SwapAfter = 4, -- после этого раунда команды меняются сторонами
	LoadTime = 4,
	FreezeTime = 10,
	RoundTime = 135,
	RoundEndTime = 6,
	MatchEndTime = 14,
	PlantTime = 3.4,
	DefuseTime = 7,
	KitTime = 0.5, -- с набором сапёра вдвое быстрее
	BombTime = 40,
	HoldTime = 55, -- сколько секунд в сумме мятежники должны продержать точку
	BlastRadius = 62,
	StartMoney = 3000,
	WinMoney = 3200,
	LossMoney = 2100,
	KillMoney = 300,
	ObjectiveMoney = 500,
	MaxMoney = 16000,
	FriendlyFire = false,
}

-- Сколько матчей один сервер ведёт одновременно. Место в игре под 50 игроков: Штурм (30) и пара обычных
-- матчей (по 10) идут вместе. Fighters — предел бойцов вместе с ботами, чтобы сервер не захлебнулся
Config.Halls = {
	Max = 5,
	Fighters = 74,
	Gap = 3000, -- на столько карты разнесены
	Gather = 4, -- столько собираются игроки открытого матча
	Reveal = 420, -- при первом входе редкие карты видны семь минут
}

-- Раненые, бинты и переноска тел
Config.Care = {
	Fade = 45, -- столько секунд тяжелораненый ждёт перевязку
	Finish = 30, -- запас здоровья лежащего: столько урона его добьёт
	ReviveTime = 3.2,
	ReviveHp = 40,
	HealTime = 2.6,
	HealHp = 25, -- сколько возвращает бинт самому себе
	HealCap = 80,
	Reach = 7,
	Carry = 2, -- бинтов на бойца
	DragTime = 9, -- дольше тело не удержать
	DragRest = 3, -- отдых после переноски
	Aid = 4.2, -- сам себе перетягивает рану
	AidRest = 2.4, -- отдышаться после неудачи
	AidWait = 240, -- столько ждёт медика тот, кто остановил кровь
	CrawlDamage = 42, -- урон в ногу или от взрыва, после которого остаётся только ползти
}

-- Кому, кроме владельца игры, открыто всё: номера аккаунтов через запятую (UserId из адреса профиля)
Config.Developers = {} :: { number }

-- «Камикадзе»: редчайший класс с аукциона. On = false убирает его из игры целиком
Config.Kamikaze = {
	On = true,
	Every = 21, -- лот бывает в одном из стольких восьмичасовых розыгрышей: ровно раз в неделю
	Start = 60000, -- с чего начинается торг
	Fuse = 4.4, -- секунд от звонка до взрыва
	Radius = 34, Damage = 240,
}

-- Темнота на ночных картах: одинаковая для людей и ботов. 0 — как днём, 1 — ничего не видно
Config.Night = {
	Look = 0.4, -- насколько темнее картинка у игрока
	Sight = 0.55, -- насколько ближе видит бот
	Fade = 45, -- за сколько секунд после подготовки темнеет. На время подготовки светло везде
	Dusk = 0.45, -- до каких сумерек темнеет на дневных картах. 0 — день остаётся днём
}

Config.Bots = {
	Enabled = true,
	TeamSize = 5, -- каждая команда добирается ботами до этого числа
	Skill = 0.45, -- 0 — мажут, 1 — почти не ошибаются
	Names = {
		T = { "Шрам", "Кремень", "Барс", "Ворон", "Ржавый", "Гроза", "Молот", "Тень", "Сыч", "Дизель", "Карман", "Полоз", "Сапсан", "Туман", "Угрюмый" },
		G = { "Альфа-1", "Гранит", "Сокол", "Бастион", "Вектор", "Рубин", "Щит", "Маяк", "Кедр-5", "Полюс", "Гром", "Форпост", "Рысь", "Заслон", "Титан" },
	},
}

Config.Move = {
	Run = 12.5,
	Sprint = 18.5,
	Slow = 6.5, -- тихий шаг, почти без звука
	Crouch = 6,
	Aim = 7.5,
	Down = 2.2, -- сбит с ног
	Crawl = 3.4, -- ноги не держат: ползком
	Prone = 3.2, -- лёжа
	Fade = 1.1, -- тяжелораненый еле двигается
	JumpHeight = 4.4,
	StaminaDrain = 0.135,
	StaminaRegen = 0.12,
	StaminaJump = 0.07,
	StaminaBreath = 0.2, -- задержка дыхания в прицеле, в секунду
	LoadFree = 9, -- столько килограммов не мешают
	LoadSlow = 0.007, -- за каждый лишний килограмм бегает медленнее на эту долю
	LoadTire = 0.035, -- и настолько же быстрее устаёт
}

-- Кровь, лужи и оторванные конечности. Так игра уходит в рейтинг «Restricted» (18+): в анкете Roblox
-- это надо честно отметить, иначе игру снимут. Чтобы вернуться к рейтингу для всех, поставьте false
-- в Detach и Pools и верните кирпичный Color = 116, 52, 44.
Config.Gore = {
	Fluids = true,
	Detach = true, -- взрыв и крупный калибр отрывают конечности
	Pools = true, -- лужи под телами
	Pulp = 105, -- столько урона в одну часть тела, и от неё остаются клочья и кости
	DetachHead = false, -- вместо головы слетает шлем
	Color = Color3.fromRGB(112, 10, 8),
	SplatTime = 60,
	Corpses = 40, -- тела лежат до конца раунда; сверх этого числа убираются самые старые
	BleedTime = 16, -- сколько секунд из тела вытекает жидкость
}

-- Жетоны, магазин и аукцион. За настоящие деньги жетоны не продаются: иначе кейсы попадут под
-- правила Roblox о платных случайных предметах
Config.Shop = {
	Start = 500,
	Kill = 10, Head = 5, Assist = 5, Round = 30, Lost = 12, Match = 60, Win = 150, Objective = 35, Save = 20,
	First = 200, -- прибавка за первую победу дня
	Daily = 100, DailyStep = 50, DailyMax = 7, -- вход каждый день: растёт до седьмого подряд
	SoloShare = 0.5, -- доля наград, когда на сервере один человек
	Scrap = 0.25, -- доля цены при сдаче облика. Больше нельзя: сдавать содержимое кейсов станет выгоднее, чем играть
	Pity = 10, -- десятый кейс подряд без особого облика даёт его наверняка
	Auction = {
		HouseTime = 8 * 3600, HouseLots = 2, -- реликвии: два лота каждые восемь часов
		SaleTime = 12 * 3600, MaxSales = 5, Fee = 0.1, Step = 0.05, Extend = 60,
	},
}

-- Горючее в бочках и цистернах
Config.Fuel = {
	Spark = 0.17, -- шанс, что пуля автомата подожжёт уже текущую бочку
	Heat = { 5, 10 }, -- столько секунд огонь греет бочку до взрыва
	Vents = 4, -- столько дыр над уровнем топлива выпускают пары, и взрыва не будет
	Burn = { 13, 20 }, -- сколько горит земля после взрыва
	Fire = 15, -- урон в секунду тому, кто стоит в огне
	Damage = 150,
	Radius = 17, RadiusMax = 46,
}

-- FPV-дрон режима 15 на 15
Config.Drone = {
	Battery = 45, -- секунд в воздухе
	Speed = 58, -- стадов в секунду, около 60 км/ч
	Range = 420, -- с такого расстояния картинка почти пропадает
	Radius = 30,
	Damage = 210,
}

Config.Camera = {
	Fov = 84,
	Sensitivity = 0.42,
	EdgeDarkness = 0.75, -- затемнение по краям, 0…1
	Shake = 1,
}

Config.Optic = {
	Tire = 22, -- за сколько секунд непрерывного взгляда глаз устаёт совсем (мутнеть начинает на половине)
	Rest = 0.9, -- за сколько отдыхает
	Soot = 0.006, -- гарь на стекле от одного выстрела
	Sky = { Rain = 1 / 45, Snow = 1 / 55, Dust = 1 / 70, Embers = 1 / 110 }, -- доля грязи в секунду
}

-- Антиспам чата и рации
Config.Spam = {
	Burst = 4, -- столько сообщений можно отправить подряд
	Every = 2, -- потом одно раз в столько секунд
	Memory = 25, -- сколько секунд помнятся сказанное и нарушения
	Repeats = 2, -- столько раз за это время можно повторить одно и то же
	Run = 8, -- столько одинаковых знаков подряд ещё не спам
	Strikes = 3, -- после стольких нарушений чат закрывается
	Mute = 30, MuteMax = 600,
}

Config.AntiCheat = {
	Enabled = true,
	Kick = true,
	Ban = true, -- в Studio баны не выдаются
	BanSeconds = 60 * 60 * 24 * 7, -- второй бан вчетверо дольше, третий навсегда
	BanDelay = { 20, 70 }, -- через сколько секунд после поимки
	SetbackScore = 12, -- с этого уровня подозрений игрока возвращает назад
	KickScore = 100,
	BanScore = 170,
	Decay = 1.4, -- сколько очков подозрений уходит за секунду
	MaxRewind = 0.4, -- дальше этого сервер не откатывает хитбоксы
}

Config.Keys = {
	Reload = Enum.KeyCode.R,
	Use = Enum.KeyCode.F,
	LeanL = Enum.KeyCode.Q,
	LeanR = Enum.KeyCode.E,
	Sprint = Enum.KeyCode.LeftControl,
	Slow = Enum.KeyCode.LeftAlt,
	Crouch = Enum.KeyCode.LeftShift, -- держать
	Prone = Enum.KeyCode.C, -- лечь и встать
	Optic = Enum.KeyCode.T,
	Inspect = Enum.KeyCode.X, -- осмотр, протереть прицел, взять раненого
	Buy = Enum.KeyCode.B,
	Chat = Enum.KeyCode.V,
	Scores = Enum.KeyCode.Tab,
	Menu = Enum.KeyCode.M,
	Swap = Enum.KeyCode.Z, -- то же, что колесо мыши
	Drop = Enum.KeyCode.G,
	Heal = Enum.KeyCode.H,
	Yield = Enum.KeyCode.U,
	Drone = Enum.KeyCode.N,
	Torch = Enum.KeyCode.J, -- фонарик
	Bipod = Enum.KeyCode.L, -- разложить и сложить сошки
}

return Config
