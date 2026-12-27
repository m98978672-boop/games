--!strict
--[[\
	Settings — тонкая настройка игрока (интерфейс, звук, камера).

	Куда положить: ReplicatedStorage/Shared/Settings  (ModuleScript)
	Зачем: настройки хранятся локально на клиенте в UserSettings
	(Config.SETTINGS.storageKey) и применяются сразу. Сервер настройки
	не читает — баланс остаётся серверным (Config), а предпочтения игрока
	(громкости, FOV, включённые подсказки) — чистый клиент.

	Обращение: Settings.init() → Settings.get() / Settings.set(key, value) /
	Settings.onChange(callback). Ключи ограничены Config.SETTINGS.
]]

local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))

local Settings = {}

export type SettingKey = "masterVolume"
    | "ambienceVolume"
    | "sfxVolume"
    | "jumpscareVolume"
    | "cameraFovScale"
    | "hintsEnabled"
    | "subtitlesEnabled"
    | "screenShakeEnabled"
    | "lobbyHighlightsEnabled"

local DEFAULTS: { [SettingKey]: any } = {
	masterVolume = Config.SETTINGS.masterVolume,
	ambienceVolume = Config.SETTINGS.ambienceVolume,
	sfxVolume = Config.SETTINGS.sfxVolume,
	jumpscareVolume = Config.SETTINGS.jumpscareVolume,
	cameraFovScale = Config.SETTINGS.cameraFovScale,
	hintsEnabled = Config.SETTINGS.hintsEnabled,
	subtitlesEnabled = Config.SETTINGS.subtitlesEnabled,
	screenShakeEnabled = Config.SETTINGS.screenShakeEnabled,
	lobbyHighlightsEnabled = Config.SETTINGS.lobbyHighlightsEnabled,
}

local NUMERIC: { [string]: { min: number, max: number, step: number } } = {
	masterVolume = { min = 0, max = 1, step = 0.05 },
	ambienceVolume = { min = 0, max = 1, step = 0.05 },
	sfxVolume = { min = 0, max = 1, step = 0.05 },
	jumpscareVolume = { min = 0, max = 1, step = 0.05 },
	cameraFovScale = { min = 0.8, max = 1.3, step = 0.05 },
}

local BOOLEAN_KEYS: { string } = {
	"hintsEnabled",
	"subtitlesEnabled",
	"screenShakeEnabled",
	"lobbyHighlightsEnabled",
}

local KEYS: { SettingKey } = {
	"masterVolume",
	"ambienceVolume",
	"sfxVolume",
	"jumpscareVolume",
	"cameraFovScale",
	"hintsEnabled",
	"subtitlesEnabled",
	"screenShakeEnabled",
	"lobbyHighlightsEnabled",
}

local values: { [SettingKey]: any } = {}
local loaded = false
local listeners: { (key: SettingKey, value: any) -> () } = {}

local function readStored(): { [string]: any }?
	local ok, raw = pcall(function()
		return game:GetService("UserSettings"):GetUserSetting(Config.SETTINGS.storageKey)
	end)
	if not ok or typeof(raw) ~= "table" then
		return nil
	end
	return raw :: { [string]: any }
end

local function writeStored(): ()
	pcall(function()
		game:GetService("UserSettings"):SetUserSetting(Config.SETTINGS.storageKey, values)
	end)
end

local function clampNumber(key: SettingKey, value: number): number
	local rule = NUMERIC[key]
	if rule == nil then
		return value
	end
	local clamped = math.clamp(value, rule.min, rule.max)
	-- округляем до шага, чтобы не накапливать ошибок числа
	return math.floor((clamped / rule.step) + 0.5) * rule.step
end

local function normalize(key: SettingKey, value: unknown): any?
	if key == nil then
		return nil
	end
	local rule = NUMERIC[key]
	if rule ~= nil then
		if typeof(value) ~= "number" or value ~= value then
			return DEFAULTS[key]
		end
		return clampNumber(key, value)
	end
	for _, booleanKey in ipair(BOOLEAN_KEYS) do
		if booleanKey == key then
			if typeof(value) ~= "boolean" then
				return DEFAULTS[key]
			end
			return value
		end
	end
	return nil
end

function Settings.keys(): { SettingKey }
	return KEYS
end

function Settings.init(): ()
	if loaded then
		return
	end
	loaded = true
	for _, key in ipairs(KEYS) do
		values[key] = DEFAULTS[key]
	end
	local stored = readStored()
	if stored ~= nil then
		for _, key in ipairs(KEYS) do
			local normalized = normalize(key, stored[key])
			if normalized ~= nil then
				values[key] = normalized
			end
		end
	end
end

function Settings.get(key: SettingKey): any
	return values[key]
end

function Settings.getAll(): { [SettingKey]: any }
	local copy: { [SettingKey]: any } = {}
	for _, key in ipairs(KEYS) do
		copy[key] = values[key]
	end
	return copy
end

function Settings.set(key: SettingKey, value: unknown): boolean
	local normalized = normalize(key, value)
	if normalized == nil or normalized == values[key] then
		return false
	end
	values[key] = normalized
	writeStored()
	for _, callback in ipairs(listeners) do
		task.spawn(callback, key, normalized)
	end
	return true
end

function Settings.onChange(callback: (key: SettingKey, value: any) -> ()): ()
	table.insert(listeners, callback)
end

return Settings
