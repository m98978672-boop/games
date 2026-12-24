--[[
	Быстрый чат на V. Цифра 1–9 отправляет готовую фразу своей команде, Enter — набрать свой текст.
	Свой текст идёт через TextChatService, поэтому фильтр Roblox применяется сам.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TextChatService = game:GetService("TextChatService")
local Players = game:GetService("Players")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Net = require(Shared.Net)
local Phrases = require(Shared.Phrases)
local State = require(script.Parent.State)
local UI = require(script.Parent.UI)
local Audio = require(script.Parent.Audio)
local Voice = require(script.Parent.Voice)

local Lang = require(Shared.Lang)

local QuickChat = {}
local C, F = UI.C, UI.F
local root, screen, panel, box, log
local order = 0
local heardAt = 0 -- когда чат Roblox последний раз вернул моё сообщение

function QuickChat.open(on: boolean)
	if on == State.chat then
		return
	end
	State.chat = on
	panel.Visible = on
	Audio.ui("radio")
	if not on and State.typing then
		box:ReleaseFocus()
	end
end

function QuickChat.toggle()
	QuickChat.open(not State.chat)
end

function QuickChat.digit(n: number): boolean
	if not State.chat or State.typing or not Phrases.List[n] then
		return false
	end
	Net.send("Say", n)
	QuickChat.open(false)
	return true
end

function QuickChat.type()
	if State.chat and not State.typing then
		box:CaptureFocus()
	end
end

local function push(who: string, team: string?, text: string, tag: string)
	order += 1
	local color = if team == "T" then C.T elseif team == "G" then C.G else C.text
	local row = UI.new("TextLabel", {
		Size = UDim2.fromOffset(560, 0), AutomaticSize = Enum.AutomaticSize.Y, LayoutOrder = order, TextWrapped = true, RichText = true, TextSize = 21,
		TextXAlignment = Enum.TextXAlignment.Left, BackgroundTransparency = 0.45, BackgroundColor3 = C.back, Pad = { 10, 5 }, Parent = log,
	})
	local function safe(s: string): string
		return (s:gsub("&", "&amp;"):gsub("<", "&lt;"):gsub(">", "&gt;"))
	end
	row.Text = ('<font color="#%s"><b>%s</b></font>  <font color="#98A094">%s</font>  %s'):format(color:ToHex(), safe(who), tag, safe(text))
	task.delay(9, function()
		row:Destroy()
	end)
end

local function sendTyped(text: string)
	local cut = utf8.offset(text, 101) -- по буквам, а не по байтам: кириллица занимает два
	text = if cut then text:sub(1, cut - 1) else text
	if text:gsub("%s", "") == "" then
		return
	end
	-- боты слышат просьбу напрямую, даже если чат Roblox у игрока закрыт
	if State.team() then
		Net.send("Tell", text)
	end
	local channels = TextChatService:FindFirstChild("TextChannels")
	local general = channels and channels:FindFirstChild("RBXGeneral") :: any
	if general then
		task.spawn(function()
			pcall(function()
				general:SendAsync(text)
			end)
		end)
	end
	local sent = os.clock()
	task.delay(1.5, function() -- чат закрыт: покажем хотя бы себе, что просьба ушла ботам
		if heardAt < sent and State.team() then
			push(State.player.DisplayName, State.team(), text, Lang.t("ботам"))
		end
	end)
end

function QuickChat.start()
	root, screen = UI.screen("QuickChat", 14, 700)
	State.Menu:Connect(function(open)
		screen.Enabled = not open
		if open then
			QuickChat.open(false)
		end
	end)
	log = UI.box(root, 0, 0, 560, 260, { Position = UDim2.new(0, 44, 1, -240), AnchorPoint = Vector2.new(0, 1), BackgroundTransparency = 1, List = { "y", 5, "bottom" } })

	panel = UI.box(root, 0, 0, 430, 476, { Position = UDim2.new(0, 44, 0.5, -40), AnchorPoint = Vector2.new(0, 0.5), BackgroundColor3 = C.back, BackgroundTransparency = 0.12, Visible = false })
	UI.text(panel, 20, 12, 390, 34, "Быстрый чат", 25, { FontFace = F.bold })
	for i, phrase in Phrases.List do
		local b = UI.new("TextButton", { Position = UDim2.fromOffset(12, 52 + (i - 1) * 40), Size = UDim2.fromOffset(406, 37), BackgroundTransparency = 0.35, BackgroundColor3 = C.raised, Parent = panel })
		UI.text(b, 14, 0, 26, 37, tostring(i), 21, { FontFace = F.mono, TextColor3 = C.T })
		UI.text(b, 46, 0, 340, 37, phrase.Text, 21, {})
		b.Activated:Connect(function()
			QuickChat.digit(i)
		end)
	end
	box = UI.new("TextBox", {
		Position = UDim2.fromOffset(12, 420), Size = UDim2.fromOffset(406, 42), BackgroundTransparency = 0, BackgroundColor3 = C.panel, PlaceholderText = "Enter — свой текст: боты понимают просьбы",
		PlaceholderColor3 = C.dim, ClearTextOnFocus = true, TextXAlignment = Enum.TextXAlignment.Left, TextSize = 20, Pad = { 12, 0 }, Parent = panel,
	})
	box.Focused:Connect(function()
		State.typing = true
	end)
	box.FocusLost:Connect(function(enter)
		State.typing = false
		if enter then
			sendTyped(box.Text)
			QuickChat.open(false)
		end
		box.Text = ""
	end)

	Net.on("Radio", function(name: string, team: string, index: number, char: Model?)
		local phrase = Phrases.get(index)
		if phrase then
			push(Lang.t(name), team, Lang.t(phrase.Text), Lang.t("рация"))
			-- команду рядом слышно и ушами
			if char and char ~= State.char and (phrase.Icon == "!" or phrase.Icon == "<") then
				Audio.voice(char, "shout", 0.8)
			end
			Audio.ui("radio")
			-- рядом слышно самого бойца, издали — рацию
			if not Voice.of(char, phrase.Text, 1.2) then
				Voice.say(phrase.Text, { who = name, radio = true, loud = 0.7, must = phrase.Icon == "!" or phrase.Icon == "+" })
			end
		end
	end)

	-- Стандартное окно чата прячем, сообщения показываем у себя
	pcall(function()
		(TextChatService:FindFirstChildOfClass("ChatWindowConfiguration") :: any).Enabled = false
	end)
	pcall(function()
		(TextChatService:FindFirstChildOfClass("ChatInputBarConfiguration") :: any).Enabled = false
	end)
	TextChatService.MessageReceived:Connect(function(message: TextChatMessage)
		local source = message.TextSource
		if source and message.Status == Enum.TextChatMessageStatus.Success then
			local player = Players:GetPlayerByUserId(source.UserId)
			if player == State.player then
				heardAt = os.clock()
			end
			local team = nil
			for _, card in State.roster:GetChildren() do
				if card:GetAttribute("UserId") == source.UserId then
					team = card:GetAttribute("Team")
				end
			end
			push(if player then player.DisplayName else source.Name, team, message.Text, Lang.t("всем"))
		end
	end)
end

return QuickChat
