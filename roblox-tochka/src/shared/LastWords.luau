--[[
	Слова раненого, которого ещё можно спасти. Говорит, пока лежит; если его добили — замолкает.
	Звук появится, когда запись загружена в Roblox: впишите её номер в id (create.roblox.com → Audio).
	Пока id равен 0, фраза в игре не используется. len — длина записи в секундах.
]]
local LastWords = {}

LastWords.ru = {
	{ id = 0, text = "Холодно… почему так холодно…" },
	{ id = 0, text = "Скажи моим… что я не бежал." },
	{ id = 0, text = "Всё… отвоевался я, браток." },
}
LastWords.en = {
	{ id = 0, text = "I can't feel my hands… is it bad?" },
	{ id = 0, text = "Tell them… I held the door." },
	{ id = 0, text = "So that's it, then… quiet at last." },
}
LastWords.ar = {
	{ id = 0, text = "أشعر بالبرد… لا تتركني وحدي." },
	{ id = 0, text = "قل لأمي إنني لم أخف." },
	{ id = 0, text = "انتهى كل شيء… دعني أرتاح." },
}
LastWords.Order = { "ru", "en", "ar" }

-- Случайная озвученная фраза: язык и номер
function LastWords.pick(seed: number): (string?, number?)
	for i = 0, 2 do -- у каждого бойца свой язык
		local lang = LastWords.Order[(seed + i) % 3 + 1]
		local ready = {}
		for n, line in (LastWords :: any)[lang] do
			if line.id > 0 then
				table.insert(ready, n)
			end
		end
		if #ready > 0 then
			return lang, ready[math.random(1, #ready)]
		end
	end
	return nil, nil
end

return LastWords
