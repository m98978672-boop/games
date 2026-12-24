--[[
	Живая речь без загрузки файлов: Roblox сам читает текст вслух (AudioTextToSpeech).
	Русского голоса у него нет, поэтому русскую фразу записываем немецкими буквами и отдаём немецкому
	диктору: слова узнаются, акцент остаётся. На остальных языках говорит свой голос, где его нет — английский.
	Запросы ограничены: 6 в минуту на игрока, поэтому сказанное хранится и повторяется даром.
	Выключается в настройках: «Голоса бойцов».
]]
local SoundService = game:GetService("SoundService")
local Shared = game:GetService("ReplicatedStorage"):WaitForChild("Shared")
local Lang = require(Shared.Lang)
local Vitals = require(Shared.Vitals)
local State = require(script.Parent.State)

local Voice = {}
local KEEP, PER_MINUTE, AT_ONCE = 24, 5, 2
local VOICES = { ru = "201", en = "3", es = "101", pt = "1001", de = "201", fr = "401", ar = "801", ja = "701", ko = "901", zh = "501" }
local RUDE = { "сука", "мать", "чёрт" } -- такое Roblox вслух не прочтёт

local LETTERS = {
	["а"] = "a", ["б"] = "b", ["в"] = "w", ["г"] = "g", ["д"] = "d", ["е"] = "e", ["ё"] = "jo", ["ж"] = "sch", ["з"] = "s", ["и"] = "i", ["й"] = "i",
	["к"] = "k", ["л"] = "l", ["м"] = "m", ["н"] = "n", ["о"] = "o", ["п"] = "p", ["р"] = "r", ["с"] = "s", ["т"] = "t", ["у"] = "u", ["ф"] = "f",
	["х"] = "ch", ["ц"] = "z", ["ч"] = "tsch", ["ш"] = "sch", ["щ"] = "schtsch", ["ъ"] = "", ["ы"] = "ü", ["ь"] = "", ["э"] = "ä", ["ю"] = "ju", ["я"] = "ja", ["…"] = ",", ["—"] = ",", ["«"] = "", ["»"] = "",
}
local VOWEL = {}
for _, v in { "а", "е", "ё", "и", "о", "у", "ы", "э", "ю", "я" } do
	VOWEL[v] = true
end

-- Русский текст немецкими буквами: «Держись, сам» → «Derschis, sam»
function Voice.latin(text: string): string
	local out, before = {}, ""
	local list = {}
	for _, code in utf8.codes(text) do
		local c = if code >= 1040 and code <= 1071 then utf8.char(code + 32) elseif code == 1025 then "ё" else utf8.char(code)
		table.insert(list, c)
	end
	for i, c in list do
		local after = list[i + 1]
		local put = LETTERS[c] or c
		if c == "е" and (LETTERS[before] == nil or VOWEL[before] or before == "ь" or before == "ъ") then
			put = "je"
		elseif c == "ё" and (before == "ч" or before == "ш" or before == "щ" or before == "ж") then
			put = "o"
		elseif c == "с" and VOWEL[before] and after and VOWEL[after] then
			put = "ss" -- иначе немец прочтёт «з»
		end
		table.insert(out, put)
		before = c
	end
	return table.concat(out)
end

type Line = { tts: any, key: string, at: number, eq: any }
local bank: { Line } = {}
local tokens, tokenAt = PER_MINUTE, 0
local output: any = nil
local dead = false -- в этой версии Roblox речи нет
local nextAt: { [any]: number } = {}

local function wire(from: any, to: any)
	local w = Instance.new("Wire") :: any
	w.SourceInstance, w.TargetInstance = from, to
	w.Parent = from
end

local function make(text: string, voice: string, pitch: number, radio: boolean): Line
	if not output then
		output = Instance.new("AudioDeviceOutput")
		output.Name = "VoiceOut"
		output.Parent = SoundService
	end
	local tts = Instance.new("AudioTextToSpeech") :: any
	tts.AutoLocalize = false
	tts.Text, tts.VoiceId, tts.Pitch = text, voice, pitch
	local eq = Instance.new("AudioEqualizer") :: any
	if radio then -- рация: ни низа, ни верха
		eq.LowGain, eq.MidGain, eq.HighGain = -24, 5, -16
	end
	eq.Parent = tts
	tts.Parent = SoundService
	wire(tts, eq)
	wire(eq, output)
	return { tts = tts, key = "", at = 0, eq = eq }
end

local function playing(): number
	local n = 0
	for _, l in bank do
		n += if l.tts.IsPlaying then 1 else 0
	end
	return n
end

export type Options = {
	who: any?, -- кто говорит: у каждого свой тон, и сам себя он не перебивает
	at: Vector3?, -- где: дальше FAR не слышно
	radio: boolean?,
	loud: number?,
	must: boolean?, -- важнее чужих разговоров
	raw: boolean?, -- текст уже на нужном языке
}
local FAR = 60

-- Сказать вслух. false — промолчал: далеко, занято или выбран лимит
function Voice.say(line: string, o: Options?): boolean
	local opts: Options = o or {}
	if dead or not State.settings.speech or State.settings.volume <= 0 or line == "" then
		return false
	end
	local now = os.clock()
	local loud = (opts.loud or 1) * State.settings.volume * (1 - Vitals.deaf(State.char) * 0.92)
	if opts.at then
		local gap = (opts.at - workspace.CurrentCamera.CFrame.Position).Magnitude
		if gap > FAR then
			return false
		end
		loud *= (1 - gap / FAR) ^ 1.4
	end
	local who = opts.who or "Диктор"
	if loud < 0.03 or now < (nextAt[who] or 0) or playing() >= AT_ONCE and not opts.must then
		return false
	end
	local text = if opts.raw then line else Lang.t(line)
	local low = line:lower()
	for _, bad in RUDE do
		if low:find(bad, 1, true) or line:find("Сука") or line:find("Твою") or line:find("Чёрт") or line:find("мать") then
			return false
		end
	end
	local cyrillic = text:find("[\208\209]") ~= nil
	local voice = if cyrillic then VOICES.ru else VOICES[Lang.current] or "3"
	if Lang.current == "en" or not VOICES[Lang.current] then
		voice = if cyrillic then VOICES.ru else ({ "3", "5", "1", "7" })[1 + #tostring(who) % 4]
	end
	if cyrillic then
		text = Voice.latin(text)
	end
	local seed = 0
	for _, b in { tostring(who):byte(1, -1) } do
		seed = (seed * 31 + b) % 997
	end
	local pitch = if who == "Диктор" then -1 else seed % 7 - 4 -- полутона
	local key = `{voice}|{pitch}|{opts.radio == true}|{text}`
	local hit: Line? = nil
	for _, l in bank do
		if l.key == key then
			hit = l
		end
	end
	tokens, tokenAt = math.min(PER_MINUTE, tokens + (now - tokenAt) * PER_MINUTE / 60), now
	if not hit then
		if tokens < 1 then
			return false
		end
		tokens -= 1
		local ok, made = pcall(make, text:sub(1, 299), voice, pitch, opts.radio == true)
		if not ok then
			dead = true
			return false
		end
		hit = made
		made.key = key
		table.insert(bank, made)
		if #bank > KEEP then
			local old = 1
			for i, l in bank do
				if l.at < bank[old].at and l ~= made then
					old = i
				end
			end
			table.remove(bank, old).tts:Destroy()
		end
	end
	local l = hit :: Line
	l.at = now
	nextAt[who] = now + 2.5
	local ok = pcall(function()
		l.tts.Volume = math.min(3, loud * 1.6)
		l.tts.TimePosition = 0
		l.tts:Play()
	end)
	return ok
end

-- Голос со стороны бойца
function Voice.of(char: Model?, line: string, loud: number?): boolean
	local head = char and char:FindFirstChild("Head") :: BasePart?
	return head ~= nil and Voice.say(line, { who = (char :: Model):GetAttribute("Nick") or "?", at = head.Position, loud = loud })
end

return Voice
