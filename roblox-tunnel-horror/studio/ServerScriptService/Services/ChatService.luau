--!strict
--[[\
	ChatService — быстрый чат и антиспам.

	Куда положить: ServerScriptService/Services/ChatService  (ModuleScript)
	Зачем: игрок с заблокированным чатом (ChatService:SetEnabled(false) на уровне
	Roblox или бан) не может написать ни слова. Быстрый чат даёт готовые фразы:
        клиент отправляет только ИНДЕКС фразы (Remotes/QuickChat), сервер
        проверяет его, считает антиспам и раздаёт всем игрокам пакет —
        каждый клиент переводит текст на свой язык (Localization).

	Антиспам:
        • token bucket на игрока (Config.RATE_LIMIT.chat.capacity/refillPerSecond);
        • минимальный интервал между сообщениями (cooldown);
        • страйки: после maxStrikes быстрый чат блокируется на muteSeconds.

	Текст фразы сервер не принимает — только индекс, поэтому клиент не может
	прислать спам или оскорбительные сообщения.
]]

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Chat = game:GetService("Chat")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))
local Net = require(Shared:WaitForChild("Net"))
local Localization = require(Shared:WaitForChild("Localization"))

local AntiExploit = require(script.Parent:WaitForChild("AntiExploit"))

local ChatService = {}

local CHAT = Config.RATE_LIMIT.chat

-- Последний момент, когда игрок отправил сообщение (особый лимит cooldown).
local lastSent: { [Player]: number } = {}
-- Время, до которого быстрый чат заблокирован (страйки / админ-бан).
local mutedUntil: { [Player]: number } = {}
-- Страйки в текущем окне (сбрасываются после мута или успешного сообщения).
local strikes: { [Player]: number } = {}

local function nowSeconds(): number
	return os.clock()
end

-- Проверка антиспама: true — можно отправлять.
local function allowSend(player: Player): boolean
	local untilMute = mutedUntil[player]
	if untilMute ~= nil and untilMute > nowSeconds() then
		return false
	end
	if not AntiExploit.consume(player, "chat", 1) then
		return false
	end
	local last = lastSent[player]
	if last ~= nil and nowSeconds() - last < CHAT.cooldown then
		return false
	end
	return true
end

-- Сложи страйк и, если накопилось maxStrikes, заблокируй чат на muteSeconds.
local function addStrike(player: Player): ()
	local count = (strikes[player] or 0) + 1
	strikes[player] = count
	if count >= CHAT.maxStrikes then
		mutedUntil[player] = nowSeconds() + CHAT.muteSeconds
		strikes[player] = 0
		AntiExploit.forget(player) -- сбросить bucket, чтобы после мута был чистый старт
		Net.notify(player, Localization.t("chatMutedNotice"), "warn", "chatMutedNotice")
		warn("[ChatService] " .. player.Name .. " («" .. player.UserId .. ") — быстрый чат заблокирован на "
			.. CHAT.muteSeconds .. " c (страйков: " .. count .. ")")
	else
		warn("[ChatService] " .. player.Name .. ": страйк быстрый чат (" .. count .. "/" .. CHAT.maxStrikes .. ")")
	end
end

local function phraseKey(index: number): string?
	local phrases = Config.QUICK_CHAT.phrases
	if index < 1 or index > #phrases then
		return nil
	end
	return phrases[index]
end

-- Клиент → сервер: индекс фразы. Сервер сам валидирует и раздаёт текст.
function ChatService.handleQuickChat(player: Player, payload: unknown): ()
	if player.Parent ~= Players then
		return
	end
	local data = AntiExploit.table(payload)
	if data == nil then
		return
	end
	local index = AntiExploit.integer(data.index, 1, CHAT.maxPhraseIndex)
	if index == nil then
		return
	end
	local key = phraseKey(index)
	if key == nil then
		return
	end
	if not allowSend(player) then
		addStrike(player)
		return
	end
	lastSent[player] = nowSeconds()
	strikes[player] = 0 -- успешно отправил — страйки сбрасываем

	--Текст формируется сервером; клиент только переводит на свой язык.
	local text = Localization.phrase(key)
	local name = player.DisplayName
	for _, target in ipairs(Players:GetPlayers()) do
		Net.quickChat():FireClient(target, {
			kind = "quickChat",
			userId = player.UserId,
			name = name,
			text = text,
			key = key,
		})
	end
	-- Чтобы игроки с включённым общим чатом тоже видели сообщение в Chat.
	pcall(function()
		Chat:AddMessage(text, name, "Color(0, 0, 0)", Enum.ChatColor.White)
	end)
end

function ChatService.isMuted(player: Player): boolean
	local untilMute = mutedUntil[player]
	return untilMute ~= nil and untilMute > nowSeconds()
end

-- Админ-блок/сброс мута (для интеграций с банами или ручного управления).
function ChatService.setMuted(player: Player, seconds: number?): ()
	if seconds == nil or seconds <= 0 then
		mutedUntil[player] = nil
	else
		mutedUntil[player] = nowSeconds() + seconds
	end
end

function ChatService.init(): ()
	Net.quickChat().OnServerEvent:Connect(ChatService.handleQuickChat)
	Players.PlayerRemoving:Connect(function(player: Player)
		lastSent[player] = nil
		mutedUntil[player] = nil
		strikes[player] = nil
	end)
	print("[ChatService] готов: быстрый чат " .. #Config.QUICK_CHAT.phrases .. " фраз, антиспам "
		.. CHAT.capacity .. " tokens / " .. CHAT.refillPerSecond .. " в секунду, мут "
		.. CHAT.maxStrikes .. " страйков на " .. CHAT.muteSeconds .. " c")
end

return ChatService
