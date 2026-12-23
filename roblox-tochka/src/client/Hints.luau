--[[
	Подсказки к механикам, которые могут сбить с толку. Одна табличка слева, вне прицела.
	Держится столько, сколько нужно на чтение, и пока причина не прошла; каждая повторяется
	лишь несколько раз за игру, чтобы не надоедать.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Lang = require(Shared.Lang)
local Vitals = require(Shared.Vitals)
local Sounds = require(Shared.Sounds)
local Mutter = require(Shared.Mutter)
local State = require(script.Parent.State)
local UI = require(script.Parent.UI)
local Audio = require(script.Parent.Audio)
local ViewModel = require(script.Parent.ViewModel)
local Optic = require(script.Parent.Optic)

local Hints = {}
local C, F = UI.C, UI.F

local plate, title, body, stripe, words
local now = nil :: any -- { rule, till }
local wordsTill = 0
local count, last = {}, {}

-- Чем выше в списке, тем важнее. times — сколько раз показать за сеанс
local RULES = {
	{ key = "reel", times = 4, red = true, when = function(char) return Vitals.isReeling(char) end,
		title = "Вас прошило очередью", text = "Тело не слушается. Если огонь стихнет, вы упадёте." },
	{ key = "fix", times = 99, red = true, when = function(char) return char:GetAttribute("Fix") == true and State.attr("ReloadAt") > 0 end,
		title = "Устраняете задержку", text = function(char)
			return if char:GetAttribute("ReloadNervous") then "Руки дрожат от страха: выйдет дольше и не всегда с первого раза." else "Вы спокойны: одно движение затвором, и оружие готово."
		end },
	{ key = "jam", times = 99, red = true, when = function(char) return char:GetAttribute("Jam") == true end,
		title = "Оружие заклинило", text = "Уйдите из боя и нажмите огонь ещё раз. Устранение займёт пару секунд." },
	{ key = "daze", times = 5, when = function(char) return Vitals.daze(char) > 0.3 end,
		title = "Контузия", text = "Шатает, в ушах звон, прицел плывёт. Пройдёт за несколько секунд — спрячьтесь." },
	{ key = "dirt", times = 6, when = function() return ViewModel.scoped and Optic.dirt > 0.4 and not Optic.isWiping() end,
		title = "Стекло прицела грязное", text = "Не опуская прицел, нажмите F, чтобы протереть." },
	{ key = "eye", times = 6, when = function() return ViewModel.scoped and Optic.tired > 0.68 end,
		title = "Глаз устал", text = "Выйдите из прицела на секунду, и взгляд прояснится." },
	{ key = "leg", times = 3, when = function(char) return Vitals.isLimping(char) and not Vitals.isDown(char) end,
		title = "Ранена нога", text = "Бежать нельзя. Перевязка поможет." },
	{ key = "arm", times = 3, when = function(char) return math.max(State.attr("ArmL"), State.attr("ArmR")) > 0.3 end,
		title = "Ранена рука", text = "Отдача сильнее, перезарядка дольше. Перевязка поможет." },
	{ key = "fear", times = 3, when = function() return State.attr("Stress") > 0.7 end,
		title = "Вам страшно", text = "Прицел дрожит, руки ошибаются. Посидите в укрытии, пока не отпустит." },
}

local function textOf(rule, char): string
	return if type(rule.text) == "function" then rule.text(char) else rule.text
end

local function show(rule, char)
	local text = Lang.t(textOf(rule, char))
	local head = Lang.t(rule.title)
	title.Text, body.Text = head, text
	stripe.BackgroundColor3 = if rule.red then C.red else C.T
	-- читают примерно 14 знаков в секунду, плюс время заметить; в иероглифах смысла больше на знак
	local long = utf8.len(head .. text) or #text
	if #text > long * 2.4 then
		long *= 2.2
	end
	now = { rule = rule, at = os.clock(), till = os.clock() + 1.6 + long / 14, text = text }
	count[rule.key] = (count[rule.key] or 0) + 1
	last[rule.key] = os.clock()
	plate.Visible = true
	plate.Position = UDim2.new(0, 10, 0.5, -20)
	UI.tween(plate, 0.25, { Position = UDim2.new(0, 48, 0.5, -20) })
end

function Hints.step(_dt: number)
	local char = State.char
	local t = os.clock()
	if words.Visible and (t > wordsTill or not State.alive) then
		words.Visible = false
	end
	if not State.alive or not char or State.blocked() then
		plate.Visible, now = false, nil
		return
	end
	for i, rule in RULES do
		if now and now.rule == rule then
			local text = Lang.t(textOf(rule, char))
			if rule.when(char) and text ~= now.text then
				show(rule, char)
			end
			break -- то, что ниже, менее важно
		end
		local fresh = (count[rule.key] or 0) < rule.times and t - (last[rule.key] or -99) > (if rule.times > 50 then 1 else 20)
		if fresh and rule.when(char) and (not now or i <= 3) then
			show(rule, char)
			break
		end
	end
	if now then
		local urgent = now.rule.times > 50 -- клин: пока не починят
		if t > now.till and not (urgent and now.rule.when(char)) or urgent and t - now.at > 0.8 and not now.rule.when(char) then
			last[now.rule.key] = t
			plate.Visible, now = false, nil
		end
	end
end

-- Боец бормочет себе под нос
function Hints.mutter()
	local lines = (Mutter :: any)[Lang.current] or Mutter.en
	words.Text = "«" .. lines[math.random(1, #lines)] .. "»"
	words.Visible = true
	wordsTill = os.clock() + 2.6
	if lines.id > 0 and State.char then
		Audio.say(State.char, lines.id, 2.4)
	else
		Audio.play(Sounds.BreathScared, 0.9, 1.15)
	end
end

function Hints.start()
	local root = UI.screen("Hints", 12)
	plate = UI.box(root, 48, 0, 470, 112, { Position = UDim2.new(0, 48, 0.5, -20), BackgroundColor3 = Color3.fromRGB(12, 13, 13), BackgroundTransparency = 0.2, Visible = false })
	stripe = UI.box(plate, 0, 0, 5, 112, { BackgroundColor3 = C.T })
	title = UI.text(plate, 22, 10, 430, 32, "", 25, { FontFace = F.bold })
	body = UI.text(plate, 22, 44, 430, 60, "", 20, { TextWrapped = true, TextYAlignment = Enum.TextYAlignment.Top, TextTruncate = Enum.TextTruncate.None })
	words = UI.text(root, 0, 0, 900, 40, "", 26, { Position = UDim2.new(0.5, 0, 1, -230), AnchorPoint = Vector2.new(0.5, 1), TextXAlignment = Enum.TextXAlignment.Center, FontFace = F.bold, Visible = false })
	ViewModel.missed = function()
		if State.attr("Stress") > 0.35 and math.random() < 0.7 then
			Hints.mutter()
		end
	end
end

return Hints
