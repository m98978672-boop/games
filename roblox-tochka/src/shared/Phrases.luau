-- Быстрый чат на V. Фразы заранее написаны, поэтому фильтр Roblox им не нужен.
local Phrases = {}

Phrases.List = {
	{ Text = "Вижу врага!", Icon = "!" },
	{ Text = "Нужна помощь!", Icon = "+" },
	{ Text = "Прикрой меня", Icon = "П" },
	{ Text = "Иду на точку А", Icon = "А" },
	{ Text = "Иду на точку Б", Icon = "Б" },
	{ Text = "Держим позицию", Icon = "=" },
	{ Text = "Отходим!", Icon = "<" },
	{ Text = "Тихо, слушаю шаги", Icon = "…" },
	{ Text = "Отлично сработано", Icon = "*" },
}

function Phrases.get(i: number)
	return Phrases.List[i]
end

return Phrases
