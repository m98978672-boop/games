-- Вид карты сверху: дома, дороги, точки и базы. Данные готовит tools/mini.luau
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Mini = require(Shared.Mini) :: any
local UI = require(script.Parent.UI)

local Minimap = {}
local C, F = UI.C, UI.F
local STEP = 6
local PORTION = 40

local function rgb(n: number): Color3
	return Color3.fromRGB(n // 65536, n // 256 % 256, n % 256)
end

function Minimap.new(parent, x: number, y: number, w: number, h: number): any
	local frame = UI.box(parent, x, y, w, h, { BackgroundColor3 = Color3.fromRGB(16, 18, 18), ClipsDescendants = true })
	return { frame = frame, w = w, h = h, id = nil }
end

-- few — для карточек: рисуются только самые крупные части, иначе десятки карт в меню съедят кадры
local function biggest(list: { number }, few: number): { [number]: boolean }
	local rows = {}
	for i = 1, #list, STEP do
		table.insert(rows, { i, list[i + 2] * list[i + 3] })
	end
	table.sort(rows, function(a, b)
		return a[2] > b[2]
	end)
	local keep = {}
	for i = 1, math.min(few, #rows) do
		keep[rows[i][1]] = true
	end
	return keep
end

function Minimap.show(view, id: string?, few: number?)
	if view.id == id then
		return
	end
	view.id = id
	-- виды держим готовыми: раньше каждое движение мыши над картами строило сотни кусочков заново
	if view.body then
		view.body.Visible = false
		view.body = nil
	end
	view.cache = view.cache or {}
	local made = id and view.cache[id]
	if made then
		made.Visible = true
		view.body = made
		return
	end
	local data = id and Mini[id]
	if not data then
		return
	end
	local x0, z0, sx, sz = data.box[1], data.box[2], data.box[3], data.box[4]
	local k = math.min((view.w - 12) / sx, (view.h - 12) / sz)
	local body = Instance.new("Frame")
	body.Size = UDim2.fromOffset(sx * k, sz * k)
	body.AnchorPoint, body.Position = Vector2.new(0.5, 0.5), UDim2.fromScale(0.5, 0.5)
	body.BackgroundTransparency = 1
	view.body = body
	view.cache[id :: string] = body
	body.Parent = view.frame
	local list = data.parts
	local keep = few and biggest(list, few)
	local function piece(i: number)
		local f = Instance.new("Frame")
		f.AnchorPoint = Vector2.new(0.5, 0.5)
		f.Position = UDim2.fromOffset((list[i] - x0) * k, (list[i + 1] - z0) * k)
		f.Size = UDim2.fromOffset(math.max(1, list[i + 2] * k), math.max(1, list[i + 3] * k))
		f.Rotation = -list[i + 4]
		f.BackgroundColor3 = rgb(data.colors[list[i + 5]])
		f.BorderSizePixel = 0
		f.ZIndex = 1 + i // STEP // 40
		f.Parent = body
	end
	local rows = {}
	for i = 1, #list, STEP do
		if not keep or keep[i] then
			table.insert(rows, i)
		end
	end
	-- по кусочкам: за кадр не больше PORTION, поэтому выбор карты не дёргает меню
	task.spawn(function()
		for n, i in rows do
			if n % PORTION == 0 then
				task.wait()
				if not body.Parent then
					return
				end
			end
			piece(i)
		end
	end)
	local function badge(at, text: string, color: Color3, size: number)
		local b = Instance.new("TextLabel")
		b.AnchorPoint = Vector2.new(0.5, 0.5)
		b.Position = UDim2.fromOffset((at[1] - x0) * k, (at[2] - z0) * k)
		b.Size = UDim2.fromOffset(size, size)
		b.BackgroundColor3, b.TextColor3 = color, Color3.fromRGB(18, 18, 18)
		b.BackgroundTransparency = 0.08
		b.Text, b.TextSize, b.FontFace, b.ZIndex = text, size * 0.72, F.bold, 30
		local round = Instance.new("UICorner")
		round.CornerRadius = UDim.new(1, 0)
		round.Parent = b
		b.Parent = body
	end
	local s = if few then 16 else math.clamp(view.h / 13, 18, 34)
	local duel = few or not data.marks.SiteA
	if not duel then
		badge(data.marks.SiteA, "A", Color3.fromRGB(240, 200, 90), s)
		badge(data.marks.SiteB, "Б", Color3.fromRGB(240, 200, 90), s)
		badge(data.marks.HoldZone, "•", Color3.fromRGB(226, 226, 220), s * 0.7)
	end
	badge(data.marks.SpawnT, "T", C.T, s)
	badge(data.marks.SpawnG, "П", C.G, s)
end

return Minimap
