--[[
	ТУННЕЛИ КУТИ 1968 — ЧАСТЬ 2: СОЗДАНИЕ ПУСТЫХ СКРИПТОВ
	Запускать ПОСЛЕ 01_CommandBar_Build: вставить целиком в Command Bar (режим РЕДАКТИРОВАНИЯ) и нажать Enter.
	Создаёт пустые скрипты с правильными типами по точным путям Explorer.
	Код внутри существующих скриптов не трогается. Потом открой каждый скрипт, удали содержимое
	и вставь код из одноимённого .luau файла Части 2:
	  ServerScriptService/MapGenerator.luau        (ModuleScript)
	  ServerScriptService/LobbyManager.server.luau (Script)
	  ServerScriptService/TrapSystem.server.luau   (Script)
	  ServerScriptService/EnemyAI.server.luau      (Script)
	  ServerScriptService/JumpscareSystem.server.luau (Script)
	  ServerScriptService/EndingsSystem.server.luau   (Script)
	  StarterPlayer/StarterPlayerScripts/LobbyClient.client.luau   (LocalScript)
	  StarterPlayer/StarterPlayerScripts/JumpscareClient.client.luau (LocalScript)
	  StarterPlayer/StarterPlayerScripts/EndingClient.client.luau  (LocalScript)
	  StarterPlayer/StarterPlayerScripts/OxygenClient.client.luau  (LocalScript)
]]

local SSS = game:GetService("ServerScriptService")
local SP = game:GetService("StarterPlayer")
local CHS = game:GetService("ChangeHistoryService")

local SPS = SP:WaitForChild("StarterPlayerScripts")

local function new(className, props, parent)
	local o = Instance.new(className)
	for k, v in pairs(props or {}) do o[k] = v end
	o.Parent = parent
	return o
end

local function ensure(parent, className, name)
	local found = parent:FindFirstChild(name)
	if found and found.ClassName ~= className then
		warn("[Сборщик-2] " .. name .. " имеет тип " .. found.ClassName .. ", нужен " .. className)
	elseif not found then
		new(className, {Name = name}, parent)
	end
end

ensure(SSS, "ModuleScript", "MapGenerator")
ensure(SSS, "Script", "LobbyManager")
ensure(SSS, "Script", "TrapSystem")
ensure(SSS, "Script", "EnemyAI")
ensure(SSS, "Script", "JumpscareSystem")
ensure(SSS, "Script", "EndingsSystem")

ensure(SPS, "LocalScript", "LobbyClient")
ensure(SPS, "LocalScript", "JumpscareClient")
ensure(SPS, "LocalScript", "EndingClient")
ensure(SPS, "LocalScript", "OxygenClient")

CHS:SetWaypoint("Cu Chi tunnels part 2 scripts")
print("[Сборщик-2] Готово. Теперь вставь код Части 2 в 10 созданных скриптов (см. README) и нажми Play.")
