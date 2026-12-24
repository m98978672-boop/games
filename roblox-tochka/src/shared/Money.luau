--[[
	Уровень цен. Один на все серверы, считает его server/Market и кладёт в атрибут Market у ReplicatedStorage.
	Цены и награды растут вместе, поэтому новичку дорога до облика всегда одинаковая.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Money = {}

function Money.level(): number
	return math.max(1, ReplicatedStorage:GetAttribute("Market") or 1)
end

-- Цена на сегодня. Округлена до десятков, чтобы не было 713 жетонов
function Money.price(base: number): number
	local n = base * Money.level()
	return if base < 100 then math.floor(n + 0.5) else math.floor(n / 10 + 0.5) * 10
end

return Money
