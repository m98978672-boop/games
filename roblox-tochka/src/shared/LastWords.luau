--[[
	Слова раненого, которого ещё можно спасти. Говорит, пока лежит; если его добили — замолкает.
	Звук появится, когда запись загружена в Roblox: впишите её номер в id (create.roblox.com → Audio).
	Пока id равен 0, фраза в игре не используется. len — длина записи в секундах.
]]
local LastWords = {}

LastWords.ru = { -- deliverables/voices/ru-1…3.mp3
	{ id = 0, len = 11.4, text = "Больно… как же больно… не уходи… не бросай меня…" },
	{ id = 0, len = 13.1, text = "Я не хочу… нет, нет… мне страшно… Господи, как страшно…" },
	{ id = 0, len = 11.7, text = "Руку… дай руку… пожалуйста… холодно… помоги мне!.." },
}
LastWords.en = { -- deliverables/voices/en-1…3.mp3
	{ id = 0, len = 14.1, text = "It hurts… it hurts so bad… don't go… please, don't leave me…" },
	{ id = 0, len = 15.1, text = "I don't want to… no, no… I'm scared… oh God, I'm so scared…" },
	{ id = 0, len = 12.1, text = "My hand… hold my hand… please… it's cold… help me!.." },
}
LastWords.ar = { -- deliverables/voices/ar-1…3.mp3
	{ id = 0, len = 13.7, text = "يؤلمني… يؤلمني كثيرًا… لا تذهب… أرجوك، لا تتركني…" },
	{ id = 0, len = 11.6, text = "أنا لا أريد… لا، لا… أنا خائف… يا رب، أنا خائف جدًا…" },
	{ id = 0, len = 15.8, text = "يدي… أمسك يدي… أرجوك… أشعر بالبرد… ساعدني!.." },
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
