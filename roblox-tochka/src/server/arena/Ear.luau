--[[
	Бот читает сообщение и понимает просьбу. Ни нейросети, ни внешних сервисов: слова сводятся
	к корням, корни — к делу. Порядок важен: «не стреляй» проверяется раньше, чем «стреляй».
	Понимает русский и английский, самые частые слова других языков и имя бота в начале фразы.
]]
local Ear = {}

local UPPER = { [0x401] = "е", [0x451] = "е" }
function Ear.low(text: string): string
	local ok, out = pcall(function()
		local t = {}
		for _, code in utf8.codes(text) do
			if UPPER[code] then
				table.insert(t, UPPER[code])
			elseif code >= 0x410 and code <= 0x42F then
				table.insert(t, utf8.char(code + 32))
			elseif code < 128 then
				local c = string.char(code):lower()
				table.insert(t, if c:match("[%w%-%?]") then c else " ")
			else
				table.insert(t, utf8.char(code))
			end
		end
		return " " .. table.concat(t):gsub("%s+", " ") .. " "
	end)
	return if ok then out else " "
end

-- Пробел в начале корня — слово начинается с него, в конце — слово на этом кончается
local INTENTS: { { any } } = {
	{ "CeaseFire", " не стреля", "огонь прекрат", "прекрати огонь", "прекратить огонь", " cease fire", "hold fire", "don t shoot", "dont shoot", "stop shooting" },
	{ "Defuse", "обезвре", "разминир", " дефуз", "defuse" },
	{ "Plant", " ставь", " ставьте", "поставь бомб", "поставь заряд", "заклады", "заложи", " plant", "ставим" },
	{ "Heal", " лечи", "полечи", "вылечи", "перевяж", "перебинт", " хил", "подлат", "зашей", " heal", " medic ", " медик ", "подними", "подымай", "revive", "pick me up", "мне плохо", "спаси", " cura", " heile", "soigne" },
	{ "Ammo", "сколько патрон", "патроны есть", "есть патрон", "ammo" },
	{ "Gun", " дай оруж", " дай автомат", " дай ствол", " дай пушк", " дай винт", "брось оруж", "кинь оруж", "скинь", "give me a gun", "give gun", "drop weapon", "drop gun", "drop me" },
	{ "Smoke", " дым", "задым", "smoke", "humo", "rauch" },
	{ "Flash", " флеш", "ослепи", "светошум", "flash" },
	{ "Grenade", "гранат", "закинь", "grenade", " nade", " frag" },
	{ "Where", "где враг", "где они", "где противник", "видишь кого", "видите кого", "кого видишь", "враги есть", "где мятеж", "where are they", "where is the enemy", "where enemy", "see anyone", "see anything" },
	{ "Status", "как ты", "как дела", "ты как", "живой?", "ты жив", "все живы", "сколько здоров", "ранен?", "status", "how are you", "you ok", "are you alive" },
	{ "Position", "где ты", "ты где", "вы где", "где вы", "where are you" },
	{ "Follow", " за мной", " ко мне", "следуй", "иди сюда", "идите сюда", " сюда ", "прикрой", "прикрыв", "помоги", "помощь", "со мной", "follow", "come here", "come to me", "on me", "cover me", "help", "ayuda", "ajuda", "hilf", "aide", "sigue", "yardım", "pomoc" },
	{ "Retreat", "отход", "отступ", " назад", " бежим", "уходим", "retreat", "fall back", "back up", "get out" },
	{ "Quiet", " тихо", " тише", "не шуми", "без шума", "шепотом", "quiet", "silent", "sneak", "shh" },
	{ "Down", "ложись", " лечь", " ляг", "пригн", "присяд", "сядь", "get down", " duck", "crouch", " prone" },
	{ "Stay", " стой", " стоять", " стойте", " жди", " ждите", "подожди", "останься", "на месте", "держи поз", "держим", "держите", "охраняй", "карауль", " stay", " wait", " hold", " stop", " espera", " warte" },
	{ "Spread", "разойд", "рассред", "не толп", "не ходи за мной", "отстань", "отвали", "иди сам", "spread", "split", "leave me", "go away" },
	{ "SiteA", " на а ", "точку а", "точка а", "точке а", " а точк", "site a", " a site", " to a ", " go a ", "rush a ", " на a ", "point a" },
	{ "SiteB", " на б ", "точку б", "точка б", "точке б", " на в ", " на b ", "site b", " b site", " to b ", " go b ", "rush b ", "point b" },
	{ "Attack", "вперед", "атак", "штурм", "в бой", "погнали", "пошли", "врыв", " раш", "мочи", "убей", "стреляй", "attack", " rush", " push", " go go", "let s go", "lets go", "charge", "kill", "shoot", "fire" },
	{ "Thanks", "спасибо", "спс", "молод", "красав", "хорош", "отлично", "класс", "круто", "thanks", "thank you", " ty ", "good job", "nice", " gg", "well done", "gracias", "danke", "merci" },
	{ "Hello", "привет", "здаров", "здоров", "здрав", "салам", " ку ", "hello", " hi ", " hey ", "hola", "hallo", "salut", "merhaba", "czesc" },
	{ "Rude", "тупой", "тупые", "дурак", "идиот", "бездар", " нуб", " бот", "stupid", "idiot", " noob", "useless", " bot" },
}

-- names — имена ботов рядом. Возвращает дело и к кому обращаются: имя, "all" или nil (ближайший)
function Ear.parse(text: string, names: { string }): (string?, string?)
	local s = Ear.low(text)
	local who: string? = nil
	for _, name in names do
		local low = Ear.low(name):gsub("%s", "")
		local at, stop = s:find(low, 1, true)
		if at and stop and #low >= 4 then
			who = name
			s = " " .. s:sub(1, at - 1) .. " " .. s:sub(stop + 1) .. " " -- имя не должно сойти за просьбу («Щит», «Гранит»)
			s = s:gsub("%s+", " ")
			break
		end
	end
	if not who and (s:find(" все ", 1, true) or s:find("ребят", 1, true) or s:find("парни", 1, true) or s:find("отряд", 1, true) or s:find("команда", 1, true) or s:find(" all ", 1, true) or s:find("everyone", 1, true) or s:find(" team ", 1, true) or s:find(" guys ", 1, true)) then
		who = "all"
	end
	for _, row in INTENTS do
		for i = 2, #row do
			if s:find(row[i], 1, true) then
				return row[1], who
			end
		end
	end
	return if who or s:find("?", 1, true) then "What" else nil, who
end

return Ear
