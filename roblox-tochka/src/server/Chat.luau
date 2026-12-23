--[[
	Антиспам. Одно правило на печатный чат и на готовые фразы рации.
	Запас — несколько сообщений подряд, дальше одно раз в две секунды. Повтор того же текста
	и растянутые буквы не проходят. Кто продолжает, молчит полминуты,
	потом минуту, и так до десяти минут. Спам каналами игры ловит AntiCheat.bind.
]]
local TextChatService = game:GetService("TextChatService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Net = require(Shared.Net)
local Gate = require(script.Parent.Gate)

local Chat = {}
local S = Config.Spam
local people: { [Player]: any } = {}

local function warnOnce(player: Player, p, now: number, sub: string)
	if now > p.toldAt then
		p.toldAt = now + 3
		Net.to(player, "Announce", "Не так быстро", sub, "Deny")
	end
end

-- Для сравнения: без пробелов, знаков и регистра, повторы букв сжаты («ааааа» = «а»)
local function core(text: string): string
	text = utf8.nfcnormalize(text):lower():gsub("[%s%p]", "")
	local out, last = {}, nil
	for _, code in utf8.codes(text) do
		if code >= 0x410 and code <= 0x42F then -- string.lower знает только латиницу
			code += 32
		elseif code == 0x401 or code == 0x451 then
			code = 0x435
		end
		if code ~= last then
			table.insert(out, utf8.char(code))
		end
		last = code
	end
	return table.concat(out)
end

local function stretched(text: string): boolean
	local run, last = 0, nil
	for _, code in utf8.codes(text) do
		run = if code == last then run + 1 else 1
		last = code
		if run > S.Run then
			return true
		end
	end
	return false
end

-- Можно ли сказать это сейчас. Отказ игрок видит на экране
function Chat.allow(player: Player, text: string): boolean
	local now = os.clock()
	local p = people[player]
	if not p then
		p = { n = S.Burst, t = now, strikes = 0, strikeAt = 0, mutes = 0, mutedTill = 0, toldAt = 0, said = {} }
		people[player] = p
	end
	if now < p.mutedTill then
		warnOnce(player, p, now, "Чат временно закрыт за спам")
		return false
	end
	p.n = math.min(S.Burst, p.n + (now - p.t) / S.Every)
	p.t = now
	local ok, key = pcall(core, text)
	local long, drawn = pcall(stretched, text)
	if not ok or not long then
		return false -- битая строка: честный клиент такую не шлёт
	end
	local repeats = 0
	for i = #p.said, 1, -1 do
		if now - p.said[i].at > S.Memory then
			table.remove(p.said, i)
		elseif p.said[i].key == key then
			repeats += 1
		end
	end
	local why = if p.n < 1 then "Подождите пару секунд" elseif repeats >= S.Repeats + (if text:sub(1, 1) == "#" then 1 else 0) then "Вы это уже писали" elseif drawn then "Слишком много одинаковых знаков" else nil
	if not why then
		p.n -= 1
		table.insert(p.said, { key = key, at = now })
		return true
	end
	p.strikes = if now - p.strikeAt < S.Memory then p.strikes + 1 else 1
	p.strikeAt = now
	if p.strikes >= S.Strikes then
		p.strikes = 0
		p.mutes += 1
		p.mutedTill = now + math.min(S.MuteMax, S.Mute * 2 ^ (p.mutes - 1))
		p.toldAt = 0
		why = "Чат временно закрыт за спам"
	end
	warnOnce(player, p, now, why :: string)
	return false
end

function Chat.muted(player: Player): boolean
	local p = people[player]
	return p ~= nil and os.clock() < p.mutedTill
end

--[[
	Roblox спрашивает о каждом сообщении отдельно для каждого получателя,
	поэтому решение принимается один раз и запоминается по номеру сообщения.
]]
local verdicts: { [string]: boolean } = {}
local order: { string } = {}
local function deliver(message: TextChatMessage, to: TextSource): boolean
	local source = message.TextSource
	local player = source and Players:GetPlayerByUserId(source.UserId)
	if not player then
		return true
	end
	local id = message.MessageId
	local known = verdicts[id]
	if known == nil then
		known = Chat.allow(player, message.Text)
		verdicts[id] = known
		table.insert(order, id)
		if #order > 200 then
			verdicts[table.remove(order, 1) :: string] = nil
		end
	end
	-- чужой матч не слышен: ни подсказок, ни спойлеров
	local other = to and Players:GetPlayerByUserId(to.UserId)
	return known and (not other or Gate.mates(player, other))
end
Chat.deliver = deliver

function Chat.start()
	Players.PlayerRemoving:Connect(function(player)
		people[player] = nil
	end)
	task.spawn(function()
		local channels = TextChatService:WaitForChild("TextChannels", 20)
		local general = channels and channels:WaitForChild("RBXGeneral", 20) :: any
		if general then
			general.ShouldDeliverCallback = deliver
		end
	end)
end

return Chat
