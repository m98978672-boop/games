--[[
	Языки. Исходный текст игры — русский, он же ключ: Lang.t("Играть") вернёт перевод на текущий язык.
	Нет перевода — берётся английский, нет и его — остаётся русский текст.
	Числа в готовой строке подставляются сами: "До взрыва 40 секунд" найдётся по ключу "До взрыва %d секунд".

	Новый язык: добавить модуль LangXx рядом, строку в Names и код в Order.
]]
local Lang = {}

Lang.Order = { "ru", "en", "es", "pt", "de", "fr", "tr", "pl", "id", "ar", "ja", "ko", "zh" }
Lang.Names = {
	ru = "Русский", en = "English", es = "Español", pt = "Português", de = "Deutsch", fr = "Français", tr = "Türkçe",
	pl = "Polski", id = "Bahasa Indonesia", ar = "العربية", ja = "日本語", ko = "한국어", zh = "简体中文",
}
Lang.current = "ru"

local words: { [string]: { [string]: string } } = { ru = {} }
local labels: { [any]: string } = setmetatable({}, { __mode = "k" }) :: any

local function load(code: string): { [string]: string }
	if not words[code] then
		words[code] = (require :: any)(script.Parent:WaitForChild("Lang" .. code:sub(1, 1):upper() .. code:sub(2)))
	end
	return words[code]
end

local function find(s: string): string?
	return load(Lang.current)[s] or load("en")[s]
end

function Lang.t(s: string): string
	if Lang.current == "ru" or s == "" then
		return s
	end
	local hit = find(s)
	if hit then
		return hit
	end
	local numbers = {}
	local key = s:gsub("%d+", function(n)
		table.insert(numbers, tonumber(n))
		return "%d"
	end)
	hit = if #numbers > 0 then find(key) else nil
	return if hit then hit:format(table.unpack(numbers)) else s
end

-- Строка с подстановками: переводится и шаблон, и текстовые аргументы
function Lang.f(s: string, ...: any): string
	local args = { ... }
	for i, v in args do
		if type(v) == "string" then
			args[i] = Lang.t(v)
		end
	end
	return Lang.t(s):format(table.unpack(args))
end

-- Надпись, которая сама обновится при смене языка
function Lang.bind(label: any, prop: string, s: string)
	labels[label] = s
	label[prop] = Lang.t(s)
end

function Lang.set(code: string)
	Lang.current = if Lang.Names[code] then code else "en"
	for label, s in labels do
		if label.Parent then
			label[if label:IsA("TextBox") then "PlaceholderText" else "Text"] = Lang.t(s)
		end
	end
end

return Lang
