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

Config.Raw = {
	wood = { Name = "Дерево", Price = 7, Color = Color3.fromRGB(184, 135, 88), City = "forest" },
	steel = { Name = "Сталь", Price = 9, Color = Color3.fromRGB(127, 153, 177), City = "steel" },
	plastic = { Name = "Пластик", Price = 8, Color = Color3.fromRGB(86, 214, 195), City = "port" },
}
Config.RawOrder = { "wood", "steel", "plastic" }
Config.CityNames = { hub = "Центральный", forest = "Лесной", steel = "Стальград", port = "Портовый", sun = "Солнечный", east = "Восточный" }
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
