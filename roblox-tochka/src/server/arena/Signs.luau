--[[
	Вывески и таблички. Буквы в Roblox не растут больше 100 точек, поэтому на больших щитах надпись была
	крошечной. Плотность точек подбирается под высоту щита: буквы занимают его почти целиком. К надписи
	добавляется то, что есть у настоящей вывески: рамка, поля, выгоревшая краска и потёки.
]]
local Signs = {}
local MOST = 100 -- самая крупная буква, точек
local FILL = 0.74 -- доля высоты щита под строки

local function face(part: BasePart, gui: SurfaceGui): (number, number)
	local s = part.Size
	if gui.Face == Enum.NormalId.Top or gui.Face == Enum.NormalId.Bottom then
		return s.X, s.Z
	elseif gui.Face == Enum.NormalId.Left or gui.Face == Enum.NormalId.Right then
		return s.Z, s.Y
	end
	return s.X, s.Y
end

local function dress(part: BasePart, gui: SurfaceGui, label: TextLabel)
	local wide, high = face(part, gui)
	local _, breaks = label.Text:gsub("\n", "")
	local lines = breaks + 1
	local fill = if part.Transparency >= 1 then 0.94 else FILL -- буква на полу и значок поля не имеют
	local dots = math.clamp(MOST * lines / (high * fill), 8, 160)
	gui.PixelsPerStud = dots
	label.AnchorPoint = Vector2.new(0.5, 0.5)
	label.Position = UDim2.fromScale(0.5, 0.5)
	label.Size = UDim2.fromScale(0.92, fill)
	label.TextScaled, label.TextWrapped = true, lines > 1
	if part.Transparency >= 1 or high < 0.9 then
		return
	end
	local ink = label.TextColor3
	local edge = math.max(2, math.round(high * dots * 0.035))
	local gap = math.round(high * dots * 0.06)
	local frame = Instance.new("Frame")
	frame.Name = "Border"
	frame.BackgroundTransparency = 1
	frame.Position = UDim2.fromOffset(gap, gap)
	frame.Size = UDim2.new(1, -gap * 2, 1, -gap * 2)
	local line = Instance.new("UIStroke")
	line.Color, line.Thickness, line.Transparency = ink, edge, 0.25
	line.Parent = frame
	frame.Parent = gui
	-- краска выгорает неровно: у каждой вывески по-своему, но одинаково в каждом матче
	local seed = Random.new(math.floor(math.abs(part.Position.X * 13 + part.Position.Z * 7)) + #label.Text)
	local fade = Instance.new("UIGradient")
	fade.Rotation = seed:NextNumber(60, 120)
	fade.Color = ColorSequence.new({
		ColorSequenceKeypoint.new(0, Color3.new(1, 1, 1)),
		ColorSequenceKeypoint.new(seed:NextNumber(0.35, 0.6), Color3.fromRGB(226, 220, 208)),
		ColorSequenceKeypoint.new(1, Color3.fromRGB(196, 186, 170)),
	})
	fade.Parent = label
	for _ = 1, math.clamp(math.round(wide / 3), 1, 6) do -- потёки от верхнего края
		local run = Instance.new("Frame")
		run.Name = "Streak"
		run.BorderSizePixel = 0
		run.BackgroundColor3 = Color3.fromRGB(38, 30, 22)
		run.BackgroundTransparency = seed:NextNumber(0.72, 0.88)
		run.Position = UDim2.fromScale(seed:NextNumber(0.02, 0.97), 0)
		run.Size = UDim2.new(0, math.max(1, math.round(dots * seed:NextNumber(0.05, 0.16))), seed:NextNumber(0.2, 0.8), 0)
		run.ZIndex = 2
		local wash = Instance.new("UIGradient")
		wash.Rotation = 90
		wash.Transparency = NumberSequence.new(0, 1)
		wash.Parent = run
		run.Parent = gui
	end
end

function Signs.dress(model: Instance)
	for _, d in model:GetDescendants() do
		if d:IsA("SurfaceGui") then
			local label = d:FindFirstChildOfClass("TextLabel")
			local part = d.Parent
			if label and part and part:IsA("BasePart") then
				dress(part, d, label)
			end
		end
	end
end

return Signs
