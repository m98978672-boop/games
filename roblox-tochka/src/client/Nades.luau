-- Гранаты на экране: полёт, отскоки, осколки, дым и ослепление.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Net = require(Shared.Net)
local Nade = require(Shared.Nade)
local GunModels = require(Shared.GunModels)
local Sounds = require(Shared.Sounds)
local Config = require(Shared.Config)
local Light = require(Shared.Light)
local State = require(script.Parent.State)
local UI = require(script.Parent.UI)
local Audio = require(script.Parent.Audio)
local FX = require(script.Parent.FX)

local Nades = {}
local flying: { [number]: any } = {}
local smokes: { any } = {}
local white, fog
local blind, blindFor = 0, 1

local function ignore()
	local list: { Instance } = { FX.Folder, workspace.CurrentCamera :: Instance }
	for _, name in { "Characters", "Drops" } do
		local f = State.at(name)
		if f then
			table.insert(list, f)
		end
	end
	Nade.ignore(list)
end

local function finish(id: number)
	local n = flying[id]
	if n then
		n.model:Destroy()
		flying[id] = nil
	end
end

local function smoke(pos: Vector3, radius: number)
	Audio.at(Sounds.Steam, pos, { max = 110, min = 10, volume = 1.3 })
	local spots = {}
	for i = 1, 5 do
		local a = i / 5 * math.pi * 2
		local spot = Instance.new("Attachment")
		spot.Name = "Smoke"
		spot.Parent = workspace.Terrain
		spot.WorldPosition = pos + Vector3.new(math.cos(a), 0, math.sin(a)) * radius * 0.42 + Vector3.new(0, if i % 2 == 0 then 4.5 else 1.6, 0)
		local e = Instance.new("ParticleEmitter")
		e.Texture = "rbxasset://textures/particles/smoke_main.dds"
		e.LightInfluence = 1
		e.Color = ColorSequence.new(Color3.fromRGB(206, 208, 206))
		e.Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, 2), NumberSequenceKeypoint.new(0.3, radius * 0.72), NumberSequenceKeypoint.new(1, radius * 0.95) })
		e.Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.7), NumberSequenceKeypoint.new(0.15, 0.1), NumberSequenceKeypoint.new(0.75, 0.25), NumberSequenceKeypoint.new(1, 1) })
		e.Lifetime = NumberRange.new(3.6, 5)
		e.Rate = 8
		e.Speed = NumberRange.new(0.8, 2.4)
		e.SpreadAngle = Vector2.new(180, 180)
		e.Rotation = NumberRange.new(0, 360)
		e.RotSpeed = NumberRange.new(-14, 14)
		e.Parent = spot
		e:Emit(5)
		table.insert(spots, spot)
	end
	local s = { pos = pos + Vector3.new(0, 3.5, 0), radius = radius, from = os.clock(), stop = os.clock() + 15.5, spots = spots }
	table.insert(smokes, s)
	task.delay(12.5, function()
		for _, spot in spots do
			local e = spot:FindFirstChildOfClass("ParticleEmitter")
			if e then
				e.Enabled = false
			end
		end
		task.wait(5)
		for _, spot in spots do
			spot:Destroy()
		end
	end)
end

function Nades.step(dt: number)
	ignore()
	for id, n in flying do
		Nade.advance(n, dt, function(power)
			if os.clock() - n.heard > 0.06 then
				n.heard = os.clock()
				Audio.at(Sounds.Impact.metal, n.pos, { max = 70, min = 5, volume = math.clamp(power / 26, 0.15, 0.8), pitch = 1.25 })
			end
		end)
		if not n.rest then
			n.spin += dt * math.clamp(n.vel.Magnitude * 0.55, 0, 18)
		end
		local cf = CFrame.new(n.pos) * CFrame.Angles(n.spin, n.turn, if n.rest or n.bounced > 0 then 1.4 else 0.4)
		for _, p in n.parts do
			p.part.CFrame = cf * p.cf
		end
		if os.clock() > n.dieAt then
			finish(id)
		end
	end
	-- ослепление: белый экран сначала держится, потом тает
	if blind > 0 then
		blind = math.max(0, blind - dt / blindFor)
	end
	white.BackgroundTransparency = 1 - math.clamp(blind * 1.8, 0, 1)
	-- внутри дыма почти ничего не видно
	local thick = 0
	local camera = workspace.CurrentCamera
	for i = #smokes, 1, -1 do
		local s = smokes[i]
		local now = os.clock()
		if now > s.stop then
			table.remove(smokes, i)
		elseif camera then
			local k = 1 - (camera.CFrame.Position - s.pos).Magnitude / s.radius
			thick = math.max(thick, math.clamp(k * 2.2, 0, 0.93) * math.clamp((now - s.from) / 1.5, 0, 1) * math.clamp((s.stop - now) / 3, 0, 1))
		end
	end
	fog.BackgroundTransparency = 1 - (if State.menu then 0 else thick)
end

function Nades.start()
	local root = UI.screen("Blind", 9)
	fog = UI.new("Frame", { Size = UDim2.fromScale(1, 1), BackgroundColor3 = Color3.fromRGB(186, 188, 186), BackgroundTransparency = 1, Parent = root })
	white = UI.new("Frame", { Size = UDim2.fromScale(1, 1), BackgroundColor3 = Color3.fromRGB(255, 254, 248), BackgroundTransparency = 1, ZIndex = 2, Parent = root })

	Net.on("Nade", function(id: number, kind: string, pos: Vector3, vel: Vector3, at: number, char: Model?)
		local model, parts = GunModels.view(kind)
		local shown = {}
		for _, p in parts do
			if p.group == "P" then
				p.part:Destroy() -- кольцо и рычаг уже отлетели
			else
				p.part.CastShadow = true
				table.insert(shown, p)
			end
		end
		model.Name = "Nade"
		model.Parent = FX.Folder
		local n: any = Nade.new(pos, vel)
		n.model, n.parts, n.spin, n.turn, n.heard, n.dieAt = model, shown, 0, math.random() * 6, 0, os.clock() + 8
		flying[id] = n
		ignore()
		Nade.advance(n, math.clamp(State.now() - at, 0, 0.4))
		if char and char ~= State.char then
			Audio.at(Sounds.Foley.switch, pos, { max = 40, min = 4 })
		end
	end)
	Net.on("NadeEnd", function(id: number, kind: string, pos: Vector3, radius: number)
		finish(id)
		if kind == "Smoke" then
			smoke(pos, radius)
			task.delay(6, FX.scorch, pos, "Smoke") -- дым оседает не сразу
		elseif kind == "Flash" then
			FX.flash(pos)
		end
	end)
	-- граната называет себя: игрок имеет право знать, от чего у него побелело
	Net.on("Flash", function(power: number, name: string?)
		if not State.alive then
			return
		end
		--[[
		Фонить у самых глаз — это не «белый экран на секунду». Вспышка в 1-2 метрах
		на десять порядков ярче неба: сетчатка выгорает целиком, первые полсекунды
		человек не видит ничего, потом ещё несколько секунд разобрать можно не всё,
		и долго мешает пятно. Поэтому: белая пелена глаза, длинная слепота и остаток.
		]]
		local full = power * power -- вблизи зависимость квадратичная: половина дистанции — четверть слепоты
		blind = math.max(blind, math.clamp(0.35 + full * 1.25, 0, 1.6))
		blindFor = 2.5 + power * 9
		Light.glare(0.5 + power * Config.Eye.Flash, name or "Светошумовая граната")
		Audio.stun(math.clamp(0.35 + power, 0.2, 1.4))
end)
	State.Spawned:Connect(function()
		blind = 0
	end)
	State.match:GetAttributeChangedSignal("Phase"):Connect(function()
		if State.current() == "Freeze" or State.current() == "Lobby" then
			for id in flying do
				finish(id)
			end
			for _, s in smokes do
				for _, spot in s.spots do
					spot:Destroy()
				end
			end
			table.clear(smokes)
		end
	end)
end

return Nades
