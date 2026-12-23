--[[
	Что мешает смотреть в прицел. Стекло само по себе резкое, портят его две вещи:
	  глаз — устаёт, если долго не отрываться: опустить оружие на секунду, и он отдохнул;
	  стекло — грязнится от гари, взрывов, дождя и снега: F в прицеле, рука протирает линзу.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Net = require(Shared.Net)
local Maps = require(Shared.Maps)
local State = require(script.Parent.State)
local UI = require(script.Parent.UI)
local ViewModel = require(script.Parent.ViewModel)

local Optic = { blur = 0, tired = 0, dirt = 0 }

local C = Config.Optic
local specks, film = {}, nil :: any
local rest = 0
local wiping = nil :: number?
local lastShot = 0

function Optic.build(scope: any)
	film = UI.new("Frame", { Name = "Film", Size = UDim2.fromScale(1, 1), BackgroundColor3 = Color3.fromRGB(116, 106, 90), BackgroundTransparency = 1, ZIndex = 5, Parent = scope })
	local rng = Random.new(7)
	for i = 1, 26 do
		local a, r = rng:NextNumber(0, 6.28), math.sqrt(rng:NextNumber(0.03, 1)) * 0.43
		local size = rng:NextNumber(0.008, 0.05)
		local dot = UI.new("Frame", {
			Name = "Speck",
			AnchorPoint = Vector2.new(0.5, 0.5),
			Size = UDim2.fromScale(size, size * rng:NextNumber(0.6, 1.2)),
			SizeConstraint = Enum.SizeConstraint.RelativeYY,
			Rotation = rng:NextNumber(0, 180),
			BackgroundColor3 = Color3.fromRGB(38, 34, 29),
			BackgroundTransparency = 1,
			ZIndex = 5,
			Parent = scope,
		})
		local round = Instance.new("UICorner")
		round.CornerRadius = UDim.new(0.5, 0)
		round.Parent = dot
		specks[i] = { dot = dot, x = math.cos(a) * r, y = math.sin(a) * r, need = 0.12 + i / 26 * 0.8, thick = rng:NextNumber(0.35, 0.75) }
	end
end

local function scoped(): boolean
	return State.alive and State.optic ~= nil and State.optic.Kind ~= "Dot" and State.aimK > 0.6
end

-- F в прицеле. true — клавиша потрачена на стекло
function Optic.wipe(): boolean
	if not scoped() or wiping or ViewModel.isBusy() or State.attr("ReloadAt") > 0 or Optic.dirt < 0.12 then
		return false
	end
	wiping = os.clock()
	ViewModel.wipe()
	return true
end

function Optic.isWiping(): boolean
	return wiping ~= nil
end

function Optic.step(dt: number)
	local on = scoped()
	if on then
		rest = 0
		if not wiping then
			Optic.tired = math.min(1, Optic.tired + dt / C.Tire)
		end
		local map = Maps.get(State.match:GetAttribute("Map"))
		local sky = map and C.Sky[map.Weather] or 0
		Optic.dirt = math.min(1, Optic.dirt + dt * (sky + 1 / 240))
		if State.heat > 0.05 and os.clock() - lastShot > 0.1 then
			lastShot = os.clock()
			Optic.dirt = math.min(1, Optic.dirt + C.Soot * State.heat)
		end
	else
		rest += dt
		if rest > 0.35 then
			Optic.tired = math.max(0, Optic.tired - dt / C.Rest)
		end
	end
	if wiping then
		local t = os.clock() - wiping
		if t > 0.25 then
			Optic.dirt = math.max(0, Optic.dirt - dt / 0.9)
		end
		if t > 1.45 or not State.alive then
			wiping = nil
		end
	end
	-- первые секунды глаз видит чётко, мутнеет только потом
	local eye = math.clamp((Optic.tired - 0.55) / 0.45, 0, 1)
	Optic.blur = if on then eye * eye * 11 + math.clamp(Optic.dirt - 0.45, 0, 1) * 7 else 0
	if ViewModel.scoped and film then
		film.BackgroundTransparency = 1 - math.clamp(Optic.dirt - 0.1, 0, 1) * 0.34
		local ratio = workspace.CurrentCamera.ViewportSize
		local wide = ratio.Y / math.max(1, ratio.X)
		for _, s in specks do
			local k = math.clamp((Optic.dirt - s.need) * 4, 0, 1)
			s.dot.Visible = k > 0
			if k > 0 then
				s.dot.Position = UDim2.fromScale(0.5 + s.x * wide, 0.5 + s.y)
				s.dot.BackgroundTransparency = 1 - k * s.thick
			end
		end
	end
end

function Optic.start()
	Net.on("Blast", function(pos: Vector3, radius: number)
		if State.alive and State.root then
			local k = 1 - (State.root.Position - pos).Magnitude / (radius * 1.6)
			if k > 0 then
				Optic.dirt = math.min(1, Optic.dirt + k * 0.7)
			end
		end
	end)
	State.Spawned:Connect(function()
		Optic.tired, Optic.dirt, wiping = 0, 0, nil
	end)
end

return Optic
