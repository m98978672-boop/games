--[[
	Вывески и таблички. Буквы в Roblox не растут больше 100 точек, поэтому на больших щитах надпись была
	крошечной. Плотность точек подбирается под высоту щита: буквы занимают его почти целиком. К надписи
	добавляется то, что есть у настоящей вывески: рамка, поля, выгоревшая краска и потёки.
]]
local Signs = {}
-- краска мажет сама по себе: свой источник случайности, чтобы не сбивать
-- броски игрового math.random (взрыв, дроп, проверка попаданий)
local paint = Random.new(4242)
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
--[[
	Граффити на точках. Букву «А» и «Б» видно через весь двор и без планшета: краска
	залита крупно на полу, плюс след на ближайшей стене — так сразу понятно, где плечо,
	когда вокруг пыль, дым и чужие спины. Детали-носители тонкие и без коллизий: пули их
	не замечают,сеть для ботов не перестраивается.
]]
local SITES = { { "SiteA", "А", Color3.fromRGB(198, 66, 44) }, { "SiteB", "Б", Color3.fromRGB(64, 128, 172) } }
local FONTS = { Enum.Font.GothamBlack, Enum.Font.Bangers }

local function carrier(name: string, cf: CFrame, size: Vector3, parent: Instance): BasePart
	local p = Instance.new("Part")
	p.Name = name
	p.Anchored = true
	p.CanCollide, p.CanQuery, p.CanTouch = false, false, false
	p.CastShadow = false
	p.Transparency = 1
	p.Material = Enum.Material.Concrete
	p.Size = size
	p.CFrame = cf
	p.Parent = parent
	return p
end

-- Баллончик делает букву не идеальной: слой краски чуть развернут и размыт по краям
local function spray(part: BasePart, face: Enum.NormalId, letter: string, ink: Color3, tilt: number, dots: number)
	local gui = Instance.new("SurfaceGui")
	gui.Face = face
	gui.AlwaysOnTop = false
	gui.PixelsPerStud = dots
	gui.Parent = part
	local label = Instance.new("TextLabel")
	label.BackgroundTransparency = 1
	-- прозрачность и наклон живут на букве: у SurfaceGui нет ни Transparency, ни Rotation,
	-- ни BackgroundTransparency — движок отвечает ошибкой на попытку их задать
	label.Transparency = 0.12
	label.Rotation = tilt
	label.Font = FONTS[paint:NextInteger(1, #FONTS)]
	label.Text = letter
	label.TextColor3 = ink
	label.TextTransparency = 0.08
	label.TextStrokeColor3 = ink:Lerp(Color3.new(0, 0, 0), 0.55)
	label.TextStrokeTransparency = 0.42
	label.Parent = gui
	dress(part, gui, label)
	return gui
end

local function faceOf(normal: Vector3, part: BasePart): Enum.NormalId?
	local axes = {
		{ part.CFrame.RightVector, Enum.NormalId.Right }, { -part.CFrame.RightVector, Enum.NormalId.Left },
		{ part.CFrame.LookVector, Enum.NormalId.Front }, { -part.CFrame.LookVector, Enum.NormalId.Back },
		{ part.CFrame.UpVector, Enum.NormalId.Top }, { -part.CFrame.UpVector, Enum.NormalId.Bottom },
	}
	local best, dot = nil, 0.6
	for _, pair in axes do
		local k = normal:Dot(pair[1])
		if k > dot then
			dot, best = k, pair[2]
		end
	end
	return best
end

function Signs.sites(root: Instance, zones: { [string]: { cf: CFrame, size: Vector3 } })
	if not root or not zones then
		return
	end
	local board = root:FindFirstChild("Paint") :: Folder?
	if not board then
		board = Instance.new("Folder")
		board.Name = "Paint"
		board.Parent = root
	end
	local params = RaycastParams.new()
	params.FilterType = Enum.RaycastFilterType.Exclude
	-- из лучей убирается папка краски, а не вся карта: с картой под фильтром луч не
	-- находит ни пол, ни стену — буквы на точках не появлялись ни на одной карте
	params.FilterDescendantsInstances = { board }
	for _, site in SITES do
		local zone = zones[site[1]]
		if zone then
			local at, span = zone.cf.Position, math.max(zone.size.X, zone.size.Z)
			-- плита краски на полу
			local floor = workspace:Raycast(at + Vector3.new(0, math.min(8, zone.size.Y * 0.5), 0), Vector3.new(0, -zone.size.Y - 10, 0), params)
			if floor then
				local wide = math.clamp(math.min(zone.size.X, zone.size.Z) * 0.55, 2.4, 6.5)
				local plate = carrier(site[1] .. "Floor", CFrame.new(floor.Position + Vector3.new(0, 0.03, 0)) * CFrame.Angles(0, math.rad(paint:NextInteger(-24, 24)), 0),
					Vector3.new(wide, 0.05, wide), board)
				spray(plate, Enum.NormalId.Top, site[2], site[3], paint:NextInteger(-7, 7), 26)
			end
			-- и такая же буква на стене, куда точка упирается
			for _, dir in { Vector3.xAxis, -Vector3.xAxis, Vector3.zAxis, -Vector3.zAxis } do
				local wall = workspace:Raycast(at, dir * (span * 0.5 + 9), params)
				if wall and math.abs(wall.Normal.Y) < 0.25 then
					local up = wall.Normal:Cross(Vector3.yAxis)
					if up.Magnitude < 0.2 then
						continue
					end
					local high = math.clamp(math.min(zone.size.X, zone.size.Z) * 0.42, 1.8, 4.5)
					local face = faceOf(wall.Normal, wall.Instance)
					local plate = carrier(site[1] .. "Wall",
						CFrame.lookAt(wall.Position + wall.Normal * 0.06, wall.Position + wall.Normal * 0.2, Vector3.yAxis),
						Vector3.new(0.05, high, high), board)
					if face then
						spray(plate, face, site[2], site[3], paint:NextInteger(-9, 9), 30)
					end
					break
				end
			end
		end
	end
end

return Signs
