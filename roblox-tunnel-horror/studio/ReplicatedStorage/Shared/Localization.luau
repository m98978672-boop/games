--!strict
--[[\
	Localization — словари интерфейса и быстрого чата на ru / en / uk.

	Куда положить: ReplicatedStorage/Shared/Localization  (ModuleScript)
	Зачем: выбор языка при заходе в игру. Выбор сохраняется навсегда в
	UserSettings клиента (Config.LOCALIZATION.storageKey) — сервер в выбор
	языка не лезет, он всегда отправляет текст на том языке, который выбрал игрок.

	Сервер использует только ключи фраз быстрого чата (Localization.phrase);
	тот же ключ даёт разный текст в зависимости от языка игрока.
]]

local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))

local Localization = {}

export type Language = "ru" | "en" | "uk"

-- ------------------------------------------------------------------ словари
local STRINGS: { [Language]: { [string]: string } } = {
	ru = {
		languageName = "Русский",
		ui = "Интерфейс",
		quickChat = "Быстрый чат",
		language = "Язык",
		apply = "Применить",
		close = "Закрыть",
		settings = "Настройки",
		settingsOpen = "Открыть настройки",
		masterVolume = "Громкость",
		ambienceVolume = "Амбиент",
		sfxVolume = "Эффекты",
		jumpscareVolume = "Скримеры",
		cameraFov = "Объектив (FOV)",
		hints = "Подсказки управления",
		subtitles = "Подписи и тосты",
		screenShake = "Тряска камеры",
		lobbyHighlights = "Подсветка ролей в лобби",
		on = "Вкл",
		off = "Вкл",
		needAmmo = "Нужны патроны!",
		needMedic = "Нужен медик!",
		enemyAhead = "Враг спереди!",
		trapAhead = "Ловушка спереди!",
		waitForMe = "Подождите меня!",
		letsGo = "Вперёд!",
		help = "Помощь!",
		thanks = "Спасибо!",
		reportIn = "Рапорт: на позиции!",
		holdPosition = "Удерживайте позицию!",
		chatBlockedNotice = "Чат заблокирован — используйте быстрый чат (кнопки снизу)",
		chatMutedNotice = "Быстрый чат временно заблокирован за спам",
		chatMutedByAdmin = "Быстрый чат заблокирован",
	},
	en = {
		languageName = "English",
		ui = "Interface",
		quickChat = "Quick chat",
		language = "Language",
		apply = "Apply",
		close = "Close",
		settings = "Settings",
		settingsOpen = "Open settings",
		masterVolume = "Master volume",
		ambienceVolume = "Ambience",
		sfxVolume = "Effects",
		jumpscareVolume = "Jumpscares",
		cameraFov = "Camera FOV",
		hints = "Control hints",
		subtitles = "Subtitles and toasts",
		screenShake = "Screen shake",
		lobbyHighlights = "Lobby role highlights",
		on = "On",
		off = "Off",
		needAmmo = "Need ammo!",
		needMedic = "Need medic!",
		enemyAhead = "Enemy ahead!",
		trapAhead = "Trap ahead!",
		waitForMe = "Wait for me!",
		letsGo = "Let's go!",
		help = "Help!",
		thanks = "Thanks!",
		reportIn = "Reporting in!",
		holdPosition = "Hold position!",
		chatBlockedNotice = "Chat is blocked — use quick chat (buttons below)",
		chatMutedNotice = "Quick chat temporarily blocked for spam",
		chatMutedByAdmin = "Quick chat is blocked",
	},
	uk = {
		languageName = "Українська",
		ui = "Інтерфейс",
		quickChat = "Швидкий чат",
		language = "Мова",
		apply = "Застосувати",
		close = "Закрити",
		settings = "Налаштування",
		settingsOpen = "Відкрити налаштування",
		masterVolume = "Голос",
		ambienceVolume = "Амбіент",
		sfxVolume = "Ефекти",
		jumpscareVolume = "Скрімери",
		cameraFov = "об'єктив (FOV)",
		hints = "Підказки керування",
		subtitles = "Підписи і тости",
		screenShake = "Тряска камери",
		lobbyHighlights = "Підсвітка ролей у лобі",
		on = "Вкл",
		off = "Викл",
		needAmmo = "Потрібні патрони!",
		needMedic = "Потрібен медік!",
		enemyAhead = "Ворог зпереду!",
		trapAhead = "Пастка зпереду!",
		waitForMe = "Чекайте на мене!",
		letsGo = "Уперед!",
		help = "Допомога!",
		thanks = "Дякую!",
		reportIn = "Звіт: на позиції!",
		holdPosition = "Утримуйте позицію!",
		chatBlockedNotice = "Чат заблоковано — використовуйте швидкий чат (кнопки знизу)",
		chatMutedNotice = "Швидкий чат тимчасово заблоковано за спам",
		chatMutedByAdmin = "Швидкий чат заблоковано",
	},
}

local VALID: { Language } = { "ru", "en", "uk" }

local function isValid(value: unknown): boolean
	if typeof(value) ~= "string" then
		return false
	end
	for _, language in ipairs(VALID) do
		if value == language then
			return true
		end
	end
	return false
end

-- ------------------------------------------------------------------ хранилище
local current: Language = Config.LOCALIZATION.defaultLanguage :: Language
local loaded = false

local function readStored(): Language?
	local ok, value = pcall(function()
		return game:GetService("UserSettings"):GetUserSetting(Config.LOCALIZATION.storageKey)
	end)
	if ok and isValid(value) then
		return value
	end
	return nil
end

local function writeStored(language: Language): ()
	pcall(function()
		game:GetService("UserSettings"):SetUserSetting(Config.LOCALIZATION.storageKey, language)
	end)
end

-- ------------------------------------------------------------------ API
function Localization.init(): ()
	if loaded then
		return
	end
	loaded = true
	local stored = readStored()
	if stored ~= nil then
		current = stored
	end
end

function Localization.getLanguage(): Language
	return current
end

-- Выбор языка: сохраняется навсегда (UserSettings). Недопустимые значения игнорируются.
function Localization.setLanguage(language: unknown): boolean
	if not isValid(language) then
		return false
	end
	local resolved = language :: Language
	if resolved == current then
		return true
	end
	current = resolved
	writeStored(resolved)
	return true
end

function Localization.isValid(language: unknown): boolean
	return isValid(language)
end

function Localization.languages(): { Language }
	return VALID
end

-- Название языка на самом языке (для кнопок выбора).
function Localization.languageName(language: Language): string
	local table = STRINGS[language]
	local value = table.languageName
	if typeof(value) == "string" then
		return value
	end
	return language
end

-- Текст интерфейса на текущем языке; если ключа нет — сам ключ (не падает).
function Localization.t(key: string): string
	local table = STRINGS[current]
	local value = table[key]
	if typeof(value) == "string" then
		return value
	end
	local fallback = STRINGS.ru[key]
	if typeof(fallback) == "string" then
		return fallback
	end
	return key
end

-- Текст быстрых фразов: сервер хранит только ключ, клиент переводит.
function Localization.phrase(key: string): string
	return Localization.t(key)
end

return Localization
