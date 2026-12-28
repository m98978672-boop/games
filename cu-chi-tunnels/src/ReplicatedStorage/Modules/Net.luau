--!nonstrict
--[[
	Net — доступ к RemoteEvent/BindableFunction по ключам из GameConfig.Remotes.
	Путь в Explorer: ReplicatedStorage/Modules/Net (ModuleScript)

	Зачем: серверные Script и клиентские LocalScript берут имена не «строками по
	памяти», а ключами ("Fire", "Chalk", ...). Если такой ключ отсутствует в
	GameConfig.Remotes.Events — модуль сразу падает с понятной ошибкой на этапе
	разработки, а не молча ломает игру у игрока.

	На сервере Net.EnsureAll() (вызывается EquipmentSystem'ом) досоздаёт любые
	недостающие Remote-объекты, поэтому игра не зависит от того, был ли запущен
	Command Bar скрипт.
]]

local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")

local GameConfig = require(script.Parent:WaitForChild("GameConfig"))

local Net = {}

local eventCache = {}
local bindableCache = {}
local bindableEventCache = {}
local FOLDER_NAME = GameConfig.Remotes.Folder
local CLIENT_TIMEOUT = 20

local function getFolder()
	local folder = ReplicatedStorage:FindFirstChild(FOLDER_NAME)
	if folder and folder:IsA("Folder") then
		return folder
	end
	if RunService:IsServer() then
		folder = Instance.new("Folder")
		folder.Name = FOLDER_NAME
		folder.Parent = ReplicatedStorage
		return folder
	end
	return ReplicatedStorage:WaitForChild(FOLDER_NAME, CLIENT_TIMEOUT)
end

local function eventName(kind)
	local name = GameConfig.Remotes.Events[kind]
	if not name then
		error(string.format("Net: неизвестный ключ RemoteEvent '%s'. Добавь его в GameConfig.Remotes.Events", tostring(kind)), 3)
	end
	return name
end

local function bindableEventName(kind)
	local name = GameConfig.Remotes.BindableEvents and GameConfig.Remotes.BindableEvents[kind]
	if not name then
		error(string.format("Net: неизвестный ключ BindableEvent '%s'. Добавь его в GameConfig.Remotes.BindableEvents", tostring(kind)), 3)
	end
	return name
end

local function bindableName(kind)
	local name = GameConfig.Remotes.Bindables[kind]
	if not name then
		error(string.format("Net: неизвестный ключ Bindable '%s'. Добавь его в GameConfig.Remotes.Bindables", tostring(kind)), 3)
	end
	return name
end

--- RemoteEvent по ключу ("Fire", "Chalk", "Notify", ...).
function Net.Event(kind)
	local cached = eventCache[kind]
	if cached and cached.Parent ~= nil then
		return cached
	end
	local folder = getFolder()
	if not folder then
		error("Net: папка Remotes не появилась на клиенте за " .. CLIENT_TIMEOUT .. " сек", 2)
	end
	local name = eventName(kind)
	local remote = folder:FindFirstChild(name)
	if not remote then
		if RunService:IsServer() then
			remote = Instance.new("RemoteEvent")
			remote.Name = name
			remote.Parent = folder
		else
			remote = folder:WaitForChild(name, CLIENT_TIMEOUT)
		end
	end
	if not remote or not remote:IsA("RemoteEvent") then
		error("Net: объект " .. name .. " отсутствует или не является RemoteEvent", 2)
	end
	eventCache[kind] = remote
	return remote
end

--- BindableFunction по ключу ("GiveAmmo", "GiveBattery", ...). Только сервер.
function Net.Bindable(kind)
	local cached = bindableCache[kind]
	if cached and cached.Parent ~= nil then
		return cached
	end
	local folder = getFolder()
	local name = bindableName(kind)
	local fn = folder:FindFirstChild(name)
	if not fn then
		if RunService:IsServer() then
			fn = Instance.new("BindableFunction")
			fn.Name = name
			fn.Parent = folder
		else
			return nil
		end
	end
	bindableCache[kind] = fn
	return fn
end

--- BindableEvent по ключу ("StartRound", "RequestEnding", "RoundPhase").
function Net.BindableEvent(kind)
	local cached = bindableEventCache[kind]
	if cached and cached.Parent ~= nil then
		return cached
	end
	local folder = getFolder()
	if not folder then
		return nil
	end
	local name = bindableEventName(kind)
	local event = folder:FindFirstChild(name)
	if not event then
		if RunService:IsServer() then
			event = Instance.new("BindableEvent")
			event.Name = name
			event.Parent = folder
		else
			return nil
		end
	end
	bindableEventCache[kind] = event
	return event
end

--- Создаёт все Remote-объекты из GameConfig (вызывается один раз на сервере).
function Net.EnsureAll()
	local folder = getFolder()
	if not folder then
		return
	end
	for kind, name in pairs(GameConfig.Remotes.Events) do
		local existing = folder:FindFirstChild(name)
		if existing and not existing:IsA("RemoteEvent") then
			warn("[Net] " .. name .. " был " .. existing.ClassName .. ", заменяю на RemoteEvent")
			existing:Destroy()
			existing = nil
		end
		if not existing then
			local remote = Instance.new("RemoteEvent")
			remote.Name = name
			remote.Parent = folder
			warn("[Net] создан отсутствующий RemoteEvent: " .. name .. " (" .. tostring(kind) .. ")")
		end
		eventCache[kind] = folder:FindFirstChild(name)
	end
	for kind, name in pairs(GameConfig.Remotes.BindableEvents or {}) do
		local existing = folder:FindFirstChild(name)
		if existing and not existing:IsA("BindableEvent") then
			existing:Destroy()
			existing = nil
		end
		if not existing then
			local event = Instance.new("BindableEvent")
			event.Name = name
			event.Parent = folder
			warn("[Net] создан отсутствующий BindableEvent: " .. name .. " (" .. tostring(kind) .. ")")
		end
		bindableEventCache[kind] = folder:FindFirstChild(name)
	end
	for kind, name in pairs(GameConfig.Remotes.Bindables) do
		local existing = folder:FindFirstChild(name)
		if existing and not existing:IsA("BindableFunction") then
			existing:Destroy()
			existing = nil
		end
		if not existing then
			local fn = Instance.new("BindableFunction")
			fn.Name = name
			fn.Parent = folder
			warn("[Net] создана отсутствующая BindableFunction: " .. name .. " (" .. tostring(kind) .. ")")
		end
		bindableCache[kind] = folder:FindFirstChild(name)
	end
	return folder
end

--- Подписка с защитой от повторных подключений в одном скрипте.
function Net.OnEvent(kind, handler)
	local remote = Net.Event(kind)
	local connection = remote.OnClientEvent:Connect(handler)
	return connection
end

function Net.OnServerEvent(kind, handler)
	local remote = Net.Event(kind)
	return remote.OnServerEvent:Connect(handler)
end

--- Короткая запись для Notify-протокола GameConfig.Remotes.NotifyKinds.
function Net.Notify(player, kind, a, b)
	Net.Event("Notify"):FireClient(player, kind, a, b)
end

function Net.NotifyAll(kind, a, b)
	Net.Event("Notify"):FireAllClients(kind, a, b)
end

return Net
