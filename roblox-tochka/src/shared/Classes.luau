--[[
	Классы бойцов. Покупаются за жетоны один раз и насовсем, выбираются в магазине.
	Класс действует с ближайшего раунда. Каждый сильнее только в своём деле: в лоб перестрелять
	штурмовика медик не может, зато его команда дольше стоит на ногах.
]]
local Classes = {}

Classes.List = {
	{ Id = "Assault", Name = "Штурмовик", Price = 0, Color = Color3.fromRGB(222, 134, 58),
		Info = "Боезапас в полтора раза больше, перезарядка быстрее, устаёт меньше. После каждого выбывшего врага успокаивается и переводит дух." },
	{ Id = "Medic", Name = "Медик", Price = 2500, Color = Color3.fromRGB(206, 74, 66),
		Info = "Три бинта каждый раунд. Поднимает раненых вдвое быстрее, зашивает раны стоящим (F). За первых двух в раунде — 40 жетонов и $500." },
	{ Id = "Operator", Name = "Оператор", Price = 3500, Color = Color3.fromRGB(110, 170, 96),
		Info = "FPV-дрон с зарядом в каждом втором раунде, в любом режиме. Взлёт — N, под открытым небом." },
	{ Id = "Jammer", Name = "Глушитель", Price = 3000, Color = Color3.fromRGB(98, 156, 220), Price2 = 4000,
		Info = "Станция за спиной глушит чужие дроны в 25 метрах. Очки показывают дрон в небе, пока вы его видите.",
		Info2 = "Очки второго уровня метят чужой дрон всей команде, даже за стеной." },
	{ Id = "Demo", Name = "Подрывник", Price = 4500, Color = Color3.fromRGB(196, 160, 72),
		Info = "Две растяжки каждый раунд (Y) и тротил (K). Тротил лежит хоть весь матч: взрываете звонком с телефона, когда решите сами. Новый дадут через раунд после взрыва. Чужие закладки снимает вдвое быстрее (F)." },
	{ Id = "Kamikaze", Name = "Камикадзе", Rare = true, Price = 60000, Color = Color3.fromRGB(214, 58, 44),
		Info = "На груди снаряд, на теле сверхкрепкая, но лёгкая броня: бежит быстрее всех, но и выдыхается раньше всех. В кармане кнопочный телефон, в руках бесплатный автомат. Один звонок — и взрывается всё вокруг, даже если звонивший уже убит. Не продаётся: лот бывает на аукционе раз в неделю." },
}

Classes.Lot = "@Kamikaze" -- так лот записан в аукционе

Classes.Medic = { Start = 3, Carry = 5, Revive = 1.7, ReviveHp = 65, Treat = 3, TreatHp = 45, Cap = 90, Paid = 2, Money = 500, Coins = 40, Reach = 6.5 }
Classes.Assault = { Ammo = 1.5, Reload = 0.88, Tire = 0.72, Calm = 0.3 }
-- Pace — во сколько раз быстрее ноги, Tire — во сколько раз быстрее кончается дыхание
Classes.Kamikaze = { Pace = 1.08, Tire = 2.3 }
Classes.Jammer = { Radius = 82, Time = 1.7, See = 260, Mark = 420 }

function Classes.get(id: string?): any
	for _, class in Classes.List do
		if class.Id == id then
			return class
		end
	end
	return nil
end


-- Насколько быстро выдыхается и бегает боец этого класса
function Classes.tire(id: string?): number
	local own = id and (Classes :: any)[id]
	return type(own) == "table" and own.Tire or 1
end
function Classes.pace(id: string?): number
	local own = id and (Classes :: any)[id]
	return type(own) == "table" and own.Pace or 1
end

return Classes
