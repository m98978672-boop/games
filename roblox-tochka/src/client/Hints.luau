--[[
	Подсказки к механикам, которые могут сбить с толку. Одна табличка слева, вне прицела.
	Держится столько, сколько нужно на чтение, и пока причина не прошла; каждая повторяется
	лишь несколько раз за игру, чтобы не надоедать.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Lang = require(Shared.Lang)
local Light = require(Shared.Light)
local Lighting = game:GetService("Lighting")
local Vitals = require(Shared.Vitals)
local State = require(script.Parent.State)
local UI = require(script.Parent.UI)
local ViewModel = require(script.Parent.ViewModel)
local Optic = require(script.Parent.Optic)

local Hints = {}
local C, F = UI.C, UI.F

local plate, title, body, stripe
local now = nil :: any -- { rule, till }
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
		title = "Стекло прицела грязное", text = "Не опуская прицел, нажмите X, чтобы протереть." },
	{ key = "eye", times = 6, when = function() return ViewModel.scoped and Optic.tired > 0.68 end,
		title = "Глаз устал", text = "Выйдите из прицела на секунду, и взгляд прояснится." },
	{ key = "artery", times = 4, red = true, when = function() return State.attr("Artery") > 0 end,
		title = "Перебита артерия", text = "Кровь не остановится сама. Нажмите H, чтобы перевязать." },
	{ key = "lung", times = 4, red = true, when = function() return State.attr("Lung") >= 1 end,
		title = "Пробито лёгкое", text = "Воздух уходит. Держите H: повязка закроет рану, без неё вы задохнётесь за минуту." },
	{ key = "blind", times = 3, red = true, when = function() return State.attr("Blind") >= 2 end,
		title = "Вы ослепли", text = "Зрение в этом раунде не вернётся. Слушайте шаги, держитесь стены и зовите своих." },
	{ key = "ribs", times = 4, red = true, when = function() return State.attr("Ribs") >= 1 end,
		title = "Сломаны рёбра", text = "Не бегите: обломок проткнёт лёгкое. Тугая повязка (H) снимет половину боли." },
	{ key = "break", times = 3, when = function() return math.max(State.attr("BreakLegL"), State.attr("BreakLegR"), State.attr("BreakArmL"), State.attr("BreakArmR")) == 1 end,
		title = "Перелом", text = "Бинт поставит шину и снимет половину боли. Полностью кость до конца раунда не срастётся." },
	{ key = "maul", times = 3, red = true, when = function(char)
		local lost = char and char:GetAttribute("Lost_LegL") or ""
		local other = char and char:GetAttribute("Lost_LegR") or ""
		return (type(lost) == "string" and lost ~= "") or (type(other) == "string" and other ~= "")
	end,
		title = "Нога оторвана", text = "На одной ноге далеко не убежать. Перевяжитесь (H): кулья кровит без остановки, пока вы не встали." },
	{ key = "maulArm", times = 3, red = true, when = function(char) return (char and char:GetAttribute("Lost_ArmR") or "") ~= "" end,
		title = "Рука оторвана", text = "Оружие ушло вместе с рукой: стрелять и перезаряжать нечем. Лечит только перевязка, рука не вернётся до конца раунда." },
	{ key = "leg", times = 3, when = function(char) return Vitals.isLimping(char) and not Vitals.isDown(char) end,
		title = "Ранена нога", text = "Бежать нельзя. Перевязка поможет." },
	{ key = "arm", times = 3, when = function(char) return math.max(State.attr("ArmL"), State.attr("ArmR")) > 0.3 end,
		title = "Ранена рука", text = "Отдача сильнее, перезарядка дольше. Перевязка поможет." },
	{ key = "phone", times = 6, red = true, when = function() return State.weapon ~= nil and State.weapon.Id == "PHONE" and State.attr("Tnt") == 0 end,
		title = "Телефон", text = "ЛКМ — позвонить. Через четыре секунды взорвётся всё вокруг, и вы тоже. Отменить нельзя." },
	{ key = "tnt", times = 4, when = function() return State.attr("Tnt") == 1 end,
		title = "Вы подрывник", text = "K — тротил, Y — растяжка. Тротил лежит сколько угодно раундов и взрывается только по вашему звонку: 7 и ЛКМ." },
	{ key = "tired", times = 4, when = function() return State.stamina < 0.12 end,
		title = "Вы выдохлись", text = "Броня, автомат и заряд весят. Остановитесь и отдышитесь: чем больше бегали, тем дольше возвращаются силы." },
	{ key = "torch", times = 3, when = function(char) return not char:GetAttribute("Torch") and Config.Night.Dusk >= 0 and Light.fade(State.match) > 0.7 and Light.gloom(Lighting.ClockTime, 1) > 0.4 end,
		title = "Стемнело", text = "J — фонарик. С ним видно дальше, но и вас заметят раньше." },
	{ key = "legsOn", times = 4, when = function() return State.bipod end,
		title = "Пулемёт стоит на сошках", text = "Отдача в несколько раз слабее. Пойдёте — оружие поднимется, остановитесь — снова встанет. L — сложить сошки." },
	{ key = "legsGo", times = 6, when = function() return State.restable and not State.legs and State.legsK < 0.05 end,
		title = "Здесь можно поставить сошки", text = "Нажмите L: сошки встанут на пол, подоконник или ящик. Ещё раз L — сложить." },
	{ key = "legsNo", times = 3, when = function() return State.legs and State.legsK > 0.95 and not State.bipod and State.speed < 1 end,
		title = "Сошки висят в воздухе", text = "Лягте или обоприте ствол о ровную поверхность. L — сложить." },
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

function Hints.start()
	local root = UI.screen("Hints", 12, 760)
	plate = UI.box(root, 48, 0, 470, 112, { Position = UDim2.new(0, 48, 0.5, -20), BackgroundColor3 = Color3.fromRGB(12, 13, 13), BackgroundTransparency = 0.2, Visible = false })
	stripe = UI.box(plate, 0, 0, 5, 112, { BackgroundColor3 = C.T })
	title = UI.text(plate, 22, 10, 430, 32, "", 25, { FontFace = F.bold })
	body = UI.text(plate, 22, 44, 430, 60, "", 20, { TextWrapped = true, TextYAlignment = Enum.TextYAlignment.Top, TextTruncate = Enum.TextTruncate.None })
end

return Hints
