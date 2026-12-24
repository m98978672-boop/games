--[[
	Стрелки к раненому. Путь считает сервер; здесь на пол впереди бойца ложатся до четырнадцати
	шевронов, свет бежит по ним к цели. Сквозь стены их не видно: они лежат на полу.
	Над самим раненым — подпись на экране с именем и расстоянием.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Net = require(Shared.Net)
local Lang = require(Shared.Lang)
local State = require(script.Parent.State)
local FX = require(script.Parent.FX)
local UI = require(script.Parent.UI)

local Trail = {}
local COUNT, GAP, AHEAD = 14, 4.2, 4
local COLOR, WAY = Color3.fromRGB(236, 84, 62), Color3.fromRGB(240, 178, 60)

local arrows: { { Part } } = {}
local target: Model? = nil
local goal = false -- ведёт не к раненому, а к цели миссии
local name = ""
local line: { Vector3 } = {}
local tag: any, tagText: any, tagRoot: any
local laidAt = Vector3.zero
local shown = 0

local params = RaycastParams.new()
params.FilterType = Enum.RaycastFilterType.Exclude

local function build()
	for i = 1, COUNT do
		local pair = {}
		for s = 1, 2 do
			local p = FX.part("Arrow")
			p.Size = Vector3.new(0.24, 0.05, 1.15)
			p.Material = Enum.Material.Neon
			p.Color = COLOR
			p.Transparency = 1
			pair[s] = p
		end
		arrows[i] = pair
	end
	tagRoot = UI.screen("Trail", 9, 760)
	tag = UI.box(tagRoot, 0, 0, 230, 44, { AnchorPoint = Vector2.new(0.5, 1), BackgroundTransparency = 1, Visible = false })
	tagText = UI.text(tag, 0, 0, 230, 44, "", 20, { FontFace = UI.F.bold, TextColor3 = COLOR, TextXAlignment = Enum.TextXAlignment.Center, TextStrokeTransparency = 0.6 })
end

local function hide()
	for i = 1, shown do
		for _, p in arrows[i] do
			p.Transparency = 1
		end
	end
	shown = 0
	if tag then
		tag.Visible = false
	end
end

-- Разложить шевроны вдоль пути, начиная с ближайшего к бойцу места
local function lay(from: Vector3)
	laidAt = from
	params.FilterDescendantsInstances = { FX.Folder, State.at("Characters") }
	-- ближайший отрезок: пройденное не показываем
	local best, start, t0 = math.huge, 1, 0
	for i = 1, #line - 1 do
		local a, d = line[i], line[i + 1] - line[i]
		local len = d:Dot(d)
		local t = if len > 0.01 then math.clamp((from - a):Dot(d) / len, 0, 1) else 0
		local dist = (a + d * t - from).Magnitude
		if dist < best then
			best, start, t0 = dist, i, t
		end
	end
	local n, need = 0, AHEAD
	for i = start, #line - 1 do
		local a, b = line[i], line[i + 1]
		if i == start then
			a = a:Lerp(b, t0)
		end
		local d = b - a
		local len = d.Magnitude
		while need <= len and n < COUNT do
			local p = a + d * (need / len)
			local floor = workspace:Raycast(p + Vector3.new(0, 2.5, 0), Vector3.new(0, -7, 0), params)
			need += GAP
			if floor then
				local dir = d - floor.Normal * d:Dot(floor.Normal)
				if dir.Magnitude > 0.05 then
					n += 1
					local cf = CFrame.lookAt(floor.Position + floor.Normal * 0.05, floor.Position + floor.Normal * 0.05 + dir, floor.Normal)
					arrows[n][1].CFrame = cf * CFrame.new(-0.36, 0, 0) * CFrame.Angles(0, -0.72, 0)
					arrows[n][2].CFrame = cf * CFrame.new(0.36, 0, 0) * CFrame.Angles(0, 0.72, 0)
				end
			end
		end
		need -= len
		if n >= COUNT then
			break
		end
	end
	for i = n + 1, shown do
		for _, p in arrows[i] do
			p.Transparency = 1
		end
	end
	shown = n
end

function Trail.step()
	local char, root = State.char, State.root
	local mate = target
	local there = mate and mate:FindFirstChild("HumanoidRootPart") :: BasePart?
	if goal and char and root and State.alive and #line > 1 then
		there = nil
	elseif not mate or not there or not mate.Parent or not char or not root or not State.alive or (mate:GetAttribute("Out") or 0) <= 0 or State.attr("Out") > 0 then
		if shown > 0 or (tag and tag.Visible) then
			hide()
		end
		return
	end
	if (root.Position - laidAt).Magnitude > 1.5 then
		lay(root.Position)
	end
	local now = os.clock()
	for i = 1, shown do
		local wave = (i * 0.16 - now * 1.5) % 1
		local clear = 0.72 - 0.6 * (1 - wave) ^ 3 + i / COUNT * 0.12
		arrows[i][1].Transparency, arrows[i][2].Transparency = clear, clear
	end
	local camera = workspace.CurrentCamera
	local place = if there then there.Position else line[#line]
	local at, on = camera:WorldToViewportPoint(place + Vector3.new(0, 1.6, 0))
	tag.Visible = on and not State.menu
	if on then
		local k = 1 / math.max(0.01, UI.scale(tagRoot))
		tag.Position = UDim2.fromOffset(at.X * k, at.Y * k)
		local far = math.floor((place - root.Position).Magnitude * 0.3 + 0.5)
		tagText.Text = if there then Lang.f("%s ранен · %d м", name, far) else Lang.f("Вам сюда · %d м", far)
	end
end

function Trail.active(): boolean
	return shown > 0 and not goal
end

function Trail.start()
	build()
	Net.on("Trail", function(char: any, who: string?, points: { Vector3 }?)
		if not char or not points then
			target, goal = nil, false
			hide()
			return
		end
		goal = char == "Goal"
		target, name = if goal then nil else char, Lang.t(who or "")
		for _, pair in arrows do
			pair[1].Color, pair[2].Color = if goal then WAY else COLOR, if goal then WAY else COLOR
		end
		tagText.TextColor3 = if goal then WAY else COLOR
		line = points
		if State.root then
			table.insert(line, 1, State.root.Position)
			if #line == 2 then
				line[2] = Vector3.new(line[2].X, line[1].Y, line[2].Z)
			end
			lay(State.root.Position)
		end
	end)
end

return Trail
