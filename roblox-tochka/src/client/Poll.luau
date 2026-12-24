--[[
	Выбор языка. На самом первом входе вопрос задаётся на русском и английском сразу,
	ответ хранится в профиле и больше не спрашивается. Поменять язык можно в настройках.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local LocalizationService = game:GetService("LocalizationService")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Net = require(Shared.Net)
local Lang = require(Shared.Lang)
local State = require(script.Parent.State)
local UI = require(script.Parent.UI)
local Audio = require(script.Parent.Audio)

local Poll = {}
Poll.ready = false -- язык известен, профиль пришёл
local C, F = UI.C, UI.F
local screen: any

local function guess(): string
	local ok, id = pcall(function()
		return LocalizationService.RobloxLocaleId
	end)
	local code = if ok and type(id) == "string" then id:sub(1, 2):lower() else "ru"
	return if Lang.Names[code] then code else "en"
end

-- Язык, выбранный игроком: сразу на экран и в профиль
function Poll.choose(code: string)
	State.settings.lang = code
	Lang.set(code)
	State.Settings:Fire()
	Net.send("Settings", State.settings)
	Poll.ready = true
end

local function close()
	if screen then
		screen:Destroy()
		screen = nil
	end
end

local function open()
	local own = guess()
	local root
	root, screen = UI.screen("Poll", 60, 740)
	local shade = UI.new("TextButton", { Size = UDim2.fromScale(1, 1), BackgroundColor3 = C.back, BackgroundTransparency = 0.04, Parent = root })
	local f = UI.new("Frame", { Size = UDim2.fromOffset(960, 720), Position = UDim2.fromScale(0.5, 0.5), AnchorPoint = Vector2.new(0.5, 0.5), BackgroundTransparency = 1, Parent = shade })
	local MID = Enum.TextXAlignment.Center
	UI.text(f, 0, 0, 960, 64, "Выберите язык", 50, { FontFace = F.bold, TextXAlignment = MID, Raw = true })
	UI.text(f, 0, 62, 960, 50, "Choose your language", 38, { TextXAlignment = MID, TextColor3 = C.T, Raw = true })
	for i, code in Lang.Order do
		local last = i == #Lang.Order and (i - 1) % 3 == 0 -- одинокая кнопка — по центру
		local b = UI.new("TextButton", {
			Position = UDim2.fromOffset(if last then 324 else (i - 1) % 3 * 324, 150 + (i - 1) // 3 * 82), Size = UDim2.fromOffset(312, 70), Text = Lang.Names[code], TextSize = 28, FontFace = F.bold,
			BackgroundTransparency = 0, BackgroundColor3 = if code == own then C.T else C.raised, TextColor3 = if code == own then Color3.fromRGB(24, 18, 12) else C.text, Raw = true, Parent = f,
		})
		b.MouseEnter:Connect(function()
			Audio.ui("hover")
		end)
		b.Activated:Connect(function()
			Audio.ui("click")
			Poll.choose(code)
			close()
		end)
	end
	UI.text(f, 0, 600, 960, 30, "Язык можно сменить в настройках", 21, { TextXAlignment = MID, TextColor3 = C.dim, Raw = true })
	UI.text(f, 0, 628, 960, 30, "You can change it later in the settings", 21, { TextXAlignment = MID, TextColor3 = C.dim, Raw = true })
end

function Poll.start()
	Lang.set(guess())
	local asked = false
	Net.on("Profile", function(data)
		local saved = data.settings and data.settings.lang
		if type(saved) == "string" and Lang.Names[saved] then
			close()
			State.settings.lang = saved
			State.settings.tutor = State.settings.tutor or data.settings.tutor == true
			Poll.ready = true
			if Lang.current ~= saved then
				Lang.set(saved)
			end
		elseif not asked and State.settings.lang == "" then
			asked = true
			open()
		end
	end)
end

return Poll
