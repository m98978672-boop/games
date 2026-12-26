-- Грузовой тайкун: баланс, продукты и дерево прокачек.
local Config = {}
Config.Version = "2.0.0"
Config.Title = "ГРУЗОВОЙ ТАЙКУН"
Config.Subtitle = "ЛОГИСТИКА"
Config.MaxPlayers = 4
Config.StartMoney = 1000
Config.WalkSpeed = 18
Config.JumpPower = 45
Config.RawCapacity = 60
Config.GoodsCapacity = 30
Config.TruckCapacity = 12
Config.TruckSpeed = 28
Config.LoadTime = 2
Config.OrderRefresh = 75
Config.OrderTTL = 210
Config.MarketInterval = 120
Config.SaveInterval = 45
Config.DailyReward = 150
Config.AllowStudioDataStore = false
Config.DataStoreName = "CargoTycoon_Profile_v2"
Config.CampaignSeconds = 3600

Config.Raw = {
	wood = { Name = "Дерево", Price = 7, Color = Color3.fromRGB(184, 135, 88), City = "forest" },
	steel = { Name = "Сталь", Price = 9, Color = Color3.fromRGB(127, 153, 177), City = "steel" },
	plastic = { Name = "Пластик", Price = 8, Color = Color3.fromRGB(86, 214, 195), City = "port" },
}
Config.RawOrder = { "wood", "steel", "plastic" }
Config.CityNames = { hub = "Центральный", forest = "Лесной", steel = "Стальград", port = "Портовый", sun = "Солнечный", east = "Восточный" }
Config.CityOrder = { "hub", "forest", "steel", "port", "sun", "east" }
Config.Products = {
	crates = { Name = "Ящики", Recipe = { wood = 2, plastic = 1 }, Time = 6, Price = 55, Color = Color3.fromRGB(255, 179, 71) },
	furniture = { Name = "Мебель", Recipe = { wood = 3, steel = 2 }, Time = 10, Price = 125, Color = Color3.fromRGB(136, 181, 218) },
	electronics = { Name = "Электроника", Recipe = { steel = 2, plastic = 3 }, Time = 14, Price = 190, Color = Color3.fromRGB(143, 126, 255) },
}
Config.ProductOrder = { "crates", "furniture", "electronics" }

Config.Tech = {
	{ Id = "warehouse1", Name = "Склад I", Branch = "БАЗА", Cost = 220, Requires = {}, X = 1, Y = 0, Description = "+40 сырья и +20 готовых товаров. Открывает основные ветки." },
	{ Id = "furniture", Name = "Мебель", Branch = "ПРОИЗВОДСТВО", Cost = 300, Requires = { "warehouse1" }, X = 0, Y = 1, Description = "Открывает линию мебели: 3 дерева + 2 стали." },
	{ Id = "electronics", Name = "Электроника", Branch = "ПРОИЗВОДСТВО", Cost = 600, Requires = { "furniture" }, X = 0, Y = 2, Description = "Открывает электронику: 2 стали + 3 пластика." },
	{ Id = "automation", Name = "Автопроизводство", Branch = "ПРОИЗВОДСТВО", Cost = 650, Requires = { "furniture" }, X = 0, Y = 3, Description = "Линии сами ставят в очередь новые товары, пока хватает сырья." },
	{ Id = "production2", Name = "Скорость линий", Branch = "ПРОИЗВОДСТВО", Cost = 550, Requires = { "automation" }, X = 0, Y = 4, Description = "Все линии работают на 25% быстрее." },
	{ Id = "autoSupply", Name = "Автозакупка", Branch = "ПРОИЗВОДСТВО", Cost = 700, Requires = { "automation", "fleet2" }, X = 0, Y = 5, Description = "При нехватке сырья свободный грузовик сам заказывает 8 единиц." },
	{ Id = "fleet2", Name = "Второй грузовик", Branch = "ЛОГИСТИКА", Cost = 450, Requires = { "warehouse1" }, X = 1, Y = 1, Description = "Добавляет второй грузовик и позволяет вести два рейса одновременно." },
	{ Id = "fleet3", Name = "Третий грузовик", Branch = "ЛОГИСТИКА", Cost = 900, Requires = { "fleet2" }, X = 1, Y = 2, Description = "Добавляет третий грузовик для параллельных поставок и продаж." },
	{ Id = "speed1", Name = "Мощный мотор", Branch = "ЛОГИСТИКА", Cost = 400, Requires = { "fleet2" }, X = 1, Y = 3, Description = "Скорость всех грузовиков +25%." },
	{ Id = "capacity1", Name = "Большой кузов", Branch = "ЛОГИСТИКА", Cost = 450, Requires = { "fleet2" }, X = 1, Y = 4, Description = "Грузоподъёмность каждого грузовика +12 единиц." },
	{ Id = "warehouse2", Name = "Склад II", Branch = "ПРОДАЖИ", Cost = 650, Requires = { "warehouse1" }, X = 2, Y = 1, Description = "+80 сырья и +40 готовых товаров." },
	{ Id = "expansion", Name = "Расширение базы", Branch = "ПРОДАЖИ", Cost = 1100, Requires = { "warehouse2" }, X = 2, Y = 2, Description = "Открывает ангар и добавляет ещё +60 сырья и +30 товаров." },
	{ Id = "market1", Name = "Маркетплейс", Branch = "ПРОДАЖИ", Cost = 350, Requires = { "warehouse2" }, X = 2, Y = 3, Description = "Интернет-заказы оплачиваются на 10% выше." },
	{ Id = "officeRemote", Name = "Удалённый офис", Branch = "ПРОДАЖИ", Cost = 300, Requires = { "market1" }, X = 2, Y = 4, Description = "Можно продавать из офиса через HUD, находясь в любой точке карты." },
	{ Id = "contracts", Name = "Премиум-контракты", Branch = "ПРОДАЖИ", Cost = 800, Requires = { "market1", "electronics" }, X = 2, Y = 5, Description = "Открывает крупные интернет-заказы с повышенной оплатой." },
	{ Id = "logistics", Name = "Логистический штаб", Branch = "ФИНАЛ", Cost = 1800, Requires = { "fleet3", "expansion", "contracts" }, X = 1, Y = 5, Description = "+15% ко всем продажам. Финальная ветка развития." },
}
Config.TechById = {}
for _, tech in ipairs(Config.Tech) do Config.TechById[tech.Id] = tech end

Config.Chapters = {
	{ Name = "Первый рейс", Subtitle = "Ящики уже на складе. Отправь их в Центральный.", Reward = 180, Goals = { { Type = "deliver", Target = 2, City = "hub", Label = "Доставь 2 заказа в Центральный" }, { Type = "produce", Target = 3, Label = "Произведи 3 товара" } } },
	{ Name = "Склад и сырьё", Subtitle = "Расширь склад и наладь поставки.", Reward = 260, Goals = { { Type = "tech", Id = "warehouse1", Label = "Купи «Склад I»" }, { Type = "supply", Target = 2, Label = "Получи 2 поставки сырья" }, { Type = "produce", Target = 6, Label = "Произведи 6 товаров" } } },
	{ Name = "Новый маршрут", Subtitle = "Лесной и Стальград ждут твои грузы.", Reward = 420, Goals = { { Type = "deliver", Target = 3, City = "forest", Label = "Доставь 3 заказа в Лесной" }, { Type = "deliver", Target = 2, City = "steel", Label = "Доставь 2 заказа в Стальград" }, { Type = "tech", Id = "fleet2", Label = "Купи второй грузовик" } } },
	{ Name = "Мебельный цех", Subtitle = "Открой мебель и отправь её в Солнечный.", Reward = 520, Goals = { { Type = "tech", Id = "furniture", Label = "Открой линию мебели" }, { Type = "produce", Product = "furniture", Target = 5, Label = "Произведи 5 единиц мебели" }, { Type = "deliver", Target = 3, City = "sun", Label = "Доставь 3 заказа в Солнечный" } } },
	{ Name = "Портовый контракт", Subtitle = "Наладь пластик и большие поставки.", Reward = 650, Goals = { { Type = "deliver", Target = 4, City = "port", Label = "Доставь 4 заказа в Портовый" }, { Type = "supply", Target = 3, Label = "Получи 3 поставки сырья" }, { Type = "tech", Id = "capacity1", Label = "Купи большой кузов" } } },
	{ Name = "Электроника", Subtitle = "Новый продукт открывает дорогие контракты.", Reward = 780, Goals = { { Type = "tech", Id = "electronics", Label = "Открой электронику" }, { Type = "produce", Product = "electronics", Target = 4, Label = "Произведи 4 единицы электроники" }, { Type = "deliver", Target = 3, City = "hub", Label = "Доставь 3 заказа в Центральный" } } },
	{ Name = "Автоматизация", Subtitle = "Пусть линии работают, пока грузовики в пути.", Reward = 900, Goals = { { Type = "tech", Id = "automation", Label = "Купи автопроизводство" }, { Type = "produce", Target = 12, Label = "Произведи 12 товаров" }, { Type = "deliver", Target = 4, Label = "Доставь 4 интернет-заказа" } } },
	{ Name = "Третий грузовик", Subtitle = "Три рейса одновременно — три источника дохода.", Reward = 1050, Goals = { { Type = "tech", Id = "fleet3", Label = "Купи третий грузовик" }, { Type = "deliver", Target = 5, Label = "Доставь 5 интернет-заказов" }, { Type = "tech", Id = "warehouse2", Label = "Купи «Склад II»" } } },
	{ Name = "Междугородняя сеть", Subtitle = "Соедини все шесть городов регулярными рейсами.", Reward = 1250, Goals = { { Type = "cities", Target = 6, Label = "Доставь хотя бы по одному заказу во все 6 городов" }, { Type = "deliver", Target = 6, Label = "Доставь 6 интернет-заказов" }, { Type = "tech", Id = "market1", Label = "Купи маркетплейс" } } },
	{ Name = "Премиум-контракты", Subtitle = "Крупные партии дают большую прибыль.", Reward = 1450, Goals = { { Type = "tech", Id = "contracts", Label = "Открой премиум-контракты" }, { Type = "deliver", Target = 5, Label = "Доставь 5 интернет-заказов" }, { Type = "produce", Target = 15, Label = "Произведи 15 товаров" } } },
	{ Name = "Логистический штаб", Subtitle = "Собери финальную инфраструктуру компании.", Reward = 1800, Goals = { { Type = "tech", Id = "expansion", Label = "Расширь базу" }, { Type = "tech", Id = "logistics", Label = "Построй логистический штаб" }, { Type = "deliver", Target = 6, Label = "Доставь 6 интернет-заказов" } } },
	{ Name = "Большой финал", Subtitle = "Последняя серия рейсов и итог компании.", Reward = 3000, Goals = { { Type = "deliver", Target = 8, Label = "Доставь 8 интернет-заказов" }, { Type = "produce", Target = 20, Label = "Произведи 20 товаров" }, { Type = "time", Target = 3600, Label = "Проведи в активной игре не меньше 60 минут" } } },
}

-- Совместимость со старыми сохранениями; в новом интерфейсе используется кампания.
Config.Goals = {
	{ Id = "produce", Name = "Первый выпуск", Description = "Произведи 5 товаров.", Stat = "produced", Target = 5, Reward = 120, XP = 15 },
	{ Id = "office", Name = "Офис открыт", Description = "Продай 3 товара в офисе.", Stat = "officeSold", Target = 3, Reward = 150, XP = 20 },
	{ Id = "supply", Name = "Первая поставка", Description = "Получи 1 доставку сырья.", Stat = "supplyReceived", Target = 1, Reward = 180, XP = 20 },
	{ Id = "online", Name = "Первый интернет-заказ", Description = "Доставь 1 интернет-заказ.", Stat = "onlineDelivered", Target = 1, Reward = 250, XP = 30 },
	{ Id = "upgrade", Name = "Инвестор", Description = "Купи 2 улучшения.", Stat = "upgrades", Target = 2, Reward = 220, XP = 25 },
	{ Id = "shipments", Name = "Надёжная логистика", Description = "Доставь 5 интернет-заказов.", Stat = "onlineDelivered", Target = 5, Reward = 500, XP = 50 },
}

Config.Palette = {
	Background = Color3.fromRGB(13, 20, 30), Panel = Color3.fromRGB(22, 33, 47), PanelLight = Color3.fromRGB(33, 48, 65),
	Stroke = Color3.fromRGB(65, 88, 107), Text = Color3.fromRGB(241, 245, 240), Muted = Color3.fromRGB(156, 177, 190),
	Amber = Color3.fromRGB(255, 179, 71), Teal = Color3.fromRGB(86, 214, 195), Red = Color3.fromRGB(255, 105, 112),
	Blue = Color3.fromRGB(136, 181, 218), Purple = Color3.fromRGB(143, 126, 255), Green = Color3.fromRGB(133, 214, 139),
}
return Config
