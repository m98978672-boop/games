--[[
	Две вкладки меню. «Задания» — набор дня: что сделать, сколько уже сделано, сколько дадут.
	«Идеи» — голосование за следующее обновление: идея собирается из готовых слов или пишется своими,
	первое место — у кого больше голосов, отметка автора видна всем.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Net = require(Shared.Net)
local Quests = require(Shared.Quests)
local Money = require(Shared.Money)
local Ideas = require(Shared.Ideas)
local Lang = require(Shared.Lang)
local State = require(script.Parent.State)
local UI = require(script.Parent.UI)
local Audio = require(script.Parent.Audio)

local Desk = {}
local C, F = UI.C, UI.F
local MID, RIGHT = Enum.TextXAlignment.Center, Enum.TextXAlignment.Right
local DARK = Color3.fromRGB(24, 18, 12)

local function button(parent, x, y, w, h, text, size, props, fn)
	props = props or {}
	props.Position, props.Size, props.Text, props.TextSize, props.Parent = UDim2.fromOffset(x, y), UDim2.fromOffset(w, h), text, size, parent
	props.BackgroundTransparency = props.BackgroundTransparency or 0
	props.BackgroundColor3 = props.BackgroundColor3 or C.raised
	local b = UI.new("TextButton", props)
	b.Activated:Connect(function()
		Audio.ui("click")
		fn(b)
	end)
	return b
end

-- Задания ---------------------------------------------------------------------------------------

local quest = { rows = {}, page = nil :: any, head = nil :: any, sub = nil :: any }
local mine: any = nil

local function drawQuests()
	if not quest.page then
		return
	end
	local today = math.floor(workspace:GetServerTimeNow() / 86400)
	local list = Quests.ofDay(today)
	local fresh = mine and mine.day == today
	local closed = 0
	for i, row in quest.rows do
		local q = list[i]
		row.frame.Visible = q ~= nil
		if q then
			local n = if fresh then mine.n[i] or 0 else 0
			local ok = n >= q.Need
			closed += if ok then 1 else 0
			local head, sub = Quests.text(q, Lang)
			row.head.Text, row.sub.Text = head, sub
			row.pay.Text = "+" .. Money.price(q.Pay)
			row.count.Text = if ok then Lang.t("Готово") else `{math.floor(n)} / {q.Need}`
			row.count.TextColor3 = if ok then C.good else C.text
			row.fill.Size = UDim2.fromScale(math.clamp(n / q.Need, 0, 1), 1)
			row.fill.BackgroundColor3 = if ok then C.good else C.T
			row.head.Position = UDim2.fromOffset(20, if sub == "" then 22 else 10)
		end
	end
	quest.head.Text = Lang.f("Задания дня: %d из %d", closed, #list)
	local left = 86400 - math.floor(workspace:GetServerTimeNow()) % 86400
	quest.sub.Text = Lang.f("Новый набор через %d ч %d мин. За весь набор ещё +%d", left // 3600, left % 3600 // 60, Money.price(Quests.Bonus))
	local streak = if mine and (mine.closed or 0) >= today - 1 then mine.streak or 0 else 0
	quest.streak.Text = if streak > 0 then Lang.f("Наборов подряд: %d, награда больше на %d%%", streak, math.min(streak, 5) * 10) else Lang.t("Закрывайте набор каждый день: награда растёт до +50%")
end

function Desk.quests(page)
	quest.page = page
	quest.head = UI.text(page, 0, 0, 640, 40, "", 30, { FontFace = F.bold })
	quest.sub = UI.text(page, 0, 40, 640, 26, "", 18, { TextColor3 = C.dim })
	for i = 1, 7 do
		local f = UI.box(page, 0, 80 + (i - 1) * 98, 640, 90, { BackgroundColor3 = C.raised, BackgroundTransparency = 0.25 })
		local back = UI.box(f, 20, 76, 600, 5, { BackgroundColor3 = C.line })
		quest.rows[i] = {
			frame = f,
			head = UI.text(f, 20, 10, 440, 30, "", 22, { FontFace = F.bold, TextTruncate = Enum.TextTruncate.AtEnd }),
			sub = UI.text(f, 20, 40, 470, 26, "", 17, { TextColor3 = C.dim, TextTruncate = Enum.TextTruncate.AtEnd }),
			pay = UI.text(f, 500, 8, 120, 34, "", 26, { FontFace = F.bold, TextXAlignment = RIGHT, TextColor3 = C.T, Raw = true }),
			count = UI.text(f, 470, 42, 150, 26, "", 18, { FontFace = F.mono, TextXAlignment = RIGHT }),
			fill = UI.box(back, 0, 0, 0, 5, { BackgroundColor3 = C.T }),
		}
	end
	quest.streak = UI.text(page, 0, 776, 640, 30, "", 19, { TextColor3 = C.dim })
	drawQuests()
end

-- Идеи --------------------------------------------------------------------------------------------

local board = { list = {} :: { any }, owner = false, rows = {} :: { any }, page = nil :: any }
local pick = { act = 1, what = 1, item = 1 }

local function ideaText(idea): string
	if idea.t then
		return idea.t
	end
	local act, what, item = Ideas.parse(idea.id)
	return if act and what and item then `{Lang.t(act)}: {Lang.t(what)} — {Lang.t(item)}` else idea.id
end

local function drawIdeas()
	if not board.page then
		return
	end
	for _, row in board.rows do
		row:Destroy()
	end
	table.clear(board.rows)
	board.empty.Visible = #board.list == 0
	board.scroll.CanvasSize = UDim2.fromOffset(0, #board.list * 74)
	for i, idea in board.list do
		local f = UI.box(board.scroll, 0, (i - 1) * 74, 624, 68, { BackgroundColor3 = if i == 1 then Color3.fromRGB(62, 58, 48) else C.raised, BackgroundTransparency = 0.2 })
		UI.text(f, 10, 0, 44, 68, tostring(i), if i == 1 then 34 else 24, { Raw = true, FontFace = F.bold, TextXAlignment = MID, TextColor3 = if i == 1 then C.T else C.dim })
		UI.text(f, 62, 6, 400, 36, ideaText(idea), 19, { Raw = true, FontFace = F.bold, TextTruncate = Enum.TextTruncate.AtEnd })
		local mark = if idea.dev == 1 then Lang.t("Автору игры нравится") elseif idea.dev == -1 then Lang.t("Автор игры против") else nil
		UI.text(f, 62, 40, 400, 22, mark or Lang.f("предложил %s", idea.by or "—"), 16, { Raw = true, TextColor3 = if idea.dev == 1 then C.good elseif idea.dev == -1 then C.red else C.dim, TextTruncate = Enum.TextTruncate.AtEnd })
		button(f, 520, 10, 94, 48, (if idea.mine then "✓ " else "+ ") .. idea.v, 22, { Raw = true, FontFace = F.bold, BackgroundColor3 = if idea.mine then C.T else C.line, TextColor3 = if idea.mine then DARK else C.text }, function()
			Net.send("Board", "Vote", idea.id)
		end)
		if board.owner then -- кнопки автора видит только автор
			for k, b in { { "Yes", "+", C.good }, { "No", "−", C.red }, { "Drop", "×", C.line } } do
				button(f, 412 + (k - 1) * 35, 18, 32, 32, b[2], 20, { Raw = true, FontFace = F.bold, BackgroundColor3 = b[3] }, function()
					Net.send("Board", b[1], idea.id)
				end)
			end
		end
		table.insert(board.rows, f)
	end
end

local function drawPick()
	local what = Ideas.What[pick.what]
	pick.item = (pick.item - 1) % #what[2] + 1
	board.pick[1].Text, board.pick[2].Text, board.pick[3].Text = Lang.t(Ideas.Do[pick.act]), Lang.t(what[1]), Lang.t(what[2][pick.item])
end

function Desk.ideas(page)
	board.page = page
	UI.text(page, 0, 0, 640, 40, "Что добавить в следующем обновлении", 28, { FontFace = F.bold })
	UI.text(page, 0, 40, 640, 26, "Голосуйте за чужое или предложите своё. Первое место делаем первым", 18, { TextColor3 = C.dim })
	board.scroll = UI.new("ScrollingFrame", { Position = UDim2.fromOffset(0, 78), Size = UDim2.fromOffset(640, 500), BackgroundTransparency = 1, BorderSizePixel = 0, ScrollBarThickness = 6, CanvasSize = UDim2.fromOffset(0, 0), Parent = page })
	board.empty = UI.text(page, 0, 280, 640, 40, "Идей пока нет: ваша будет первой", 20, { TextColor3 = C.dim, TextXAlignment = MID })
	UI.text(page, 0, 592, 640, 30, "Соберите идею из слов", 22, { FontFace = F.bold })
	board.pick = {}
	local widths = { 170, 160, 290 }
	local x = 0
	for i, w in widths do
		board.pick[i] = button(page, x, 628, w, 48, "", 19, { FontFace = F.bold, TextTruncate = Enum.TextTruncate.AtEnd }, function()
			if i == 1 then
				pick.act = pick.act % #Ideas.Do + 1
			elseif i == 2 then
				pick.what = pick.what % #Ideas.What + 1
				pick.item = 1
			else
				pick.item += 1
			end
			drawPick()
		end)
		x += w + 10
	end
	UI.text(page, 0, 678, 640, 24, "Нажимайте на слова, чтобы менять их", 16, { TextColor3 = C.dim })
	button(page, 0, 706, 640, 48, "Предложить и проголосовать", 22, { FontFace = F.bold, BackgroundColor3 = C.T, TextColor3 = DARK }, function()
		Net.send("Board", "Add", `{pick.act}.{pick.what}.{pick.item}`)
	end)
	board.box = UI.new("TextBox", {
		Position = UDim2.fromOffset(0, 766), Size = UDim2.fromOffset(470, 46), BackgroundTransparency = 0, BackgroundColor3 = C.panel, PlaceholderText = "Или напишите своими словами",
		PlaceholderColor3 = C.dim, ClearTextOnFocus = false, TextXAlignment = Enum.TextXAlignment.Left, TextSize = 19, Pad = { 12, 0 }, Parent = page,
	})
	button(page, 480, 766, 160, 46, "Отправить", 20, { FontFace = F.bold }, function()
		local text = board.box.Text
		if text:gsub("%s", "") ~= "" then
			local cut = utf8.offset(text, Ideas.Text + 1)
			Net.send("Board", "Add", nil, if cut then text:sub(1, cut - 1) else text)
			board.box.Text = ""
		end
	end)
	board.note = UI.text(page, 0, 816, 640, 30, "Один голос с аккаунта, одна своя идея в сутки", 17, { TextColor3 = C.dim })
	drawPick()
end

function Desk.open(name: string)
	if name == "Quests" then
		drawQuests()
	elseif name == "Ideas" then
		Net.send("Board", "List")
	end
end

function Desk.start()
	Net.on("Profile", function(data)
		mine = data.quests
		State.tally = data.tally
		drawQuests()
	end)
	Net.on("Board", function(list, owner)
		board.list, board.owner = list, owner
		drawIdeas()
	end)
	Net.on("Shop", function(what: string, text: any, ok: any) -- отказ сервера пишем и здесь
		if what == "Say" and board.note and State.menu and not ok then
			board.note.Text = Lang.t(text)
			board.note.TextColor3 = C.red
			task.delay(4, function()
				board.note.Text = Lang.t("Один голос с аккаунта, одна своя идея в сутки")
				board.note.TextColor3 = C.dim
			end)
		end
	end)
	table.insert(Lang.changed, function()
		drawQuests()
		if board.page then
			drawIdeas()
			drawPick()
		end
	end)
end

return Desk
