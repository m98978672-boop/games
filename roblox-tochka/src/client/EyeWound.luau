--[[
	Раненый глаз, каким его видит сам раненый. Левый глаз залит: веко сводит судорогой и оно почти не
	раскрывается, по нему сверху ползут струйки, перед глазом плавают тёмные сгустки — они отстают от
	взгляда, потому что плывут в самом глазу. Правый глаз цел, но слезится: картинка чуть размыта.
	Выбитый глаз — мягкая темнота слева с редкими вспышками, а не чёрная полоса.
	Картинок нет: всё собрано из кругов, край размыт стопкой полупрозрачных слоёв.
]]
local Lighting = game:GetService("Lighting")
local State = require(script.Parent.State)
local UI = require(script.Parent.UI)
local Audio = require(script.Parent.Audio)

local EyeWound = {}
local rng = Random.new()
local BLOOD, CLOT, LID = Color3.fromRGB(104, 8, 6), Color3.fromRGB(34, 3, 3), Color3.fromRGB(20, 5, 4)
local SOFT = 7 -- слоёв в размытом крае

local kit: any = nil
local k, gone, hurtAt, was, wasBlind = 0, 0, -9, 0, 0 -- k и gone: сила раны и темноты, плавно
local spasm, squeeze, nextSpasm = 0, 0, 0
local groanAt = 0 -- когда стонать от следующей судороги века
local lag = Vector2.zero
local yaw, pitch = 0, 0
local due = 0

-- Круг: поперечник и место в долях высоты экрана, x — в долях ширины
local function round(parent: Instance, color: Color3, z: number): any
	local f = UI.new("Frame", { AnchorPoint = Vector2.new(0.5, 0.5), BackgroundColor3 = color, BackgroundTransparency = 1, SizeConstraint = Enum.SizeConstraint.RelativeYY, ZIndex = z, Parent = parent })
	UI.new("UICorner", { CornerRadius = UDim.new(0.5, 0), Parent = f })
	return f
end

local function stack(parent: Instance, color: Color3, z: number): { any }
	local list = {}
	for i = 1, SOFT do
		list[i] = round(parent, color, z)
	end
	return list
end

-- Большой круг с мягким краем: слои один в другом
local function cover(list: { any }, x: number, y: number, d: number, blur: number, alpha: number)
	for i, f in list do
		f.Visible = alpha > 0.01
		if alpha > 0.01 then
			local size = d + (i - 1) / (SOFT - 1) * blur
			f.Size = UDim2.fromScale(size, size)
			f.Position = UDim2.fromScale(x, y)
			f.BackgroundTransparency = 1 - (if i == 1 then alpha else alpha * 0.36)
		end
	end
end

local function build()
	local screen = UI.screen("Eye", 4)
	kit = { screen = screen, clots = {}, runs = {}, sparks = {} }
	kit.film = UI.new("Frame", { Size = UDim2.fromScale(0.62, 1), BackgroundColor3 = BLOOD, BackgroundTransparency = 1, Parent = screen })
	UI.new("UIGradient", { Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.1), NumberSequenceKeypoint.new(0.4, 0.3), NumberSequenceKeypoint.new(0.75, 0.75), NumberSequenceKeypoint.new(1, 1) }), Rotation = -9, Parent = kit.film })
	for i = 1, 9 do
		local parts = {}
		for j = 1, 3 do
			parts[j] = round(screen, CLOT, 2)
		end
		kit.clots[i] = { parts = parts, x = rng:NextNumber(0.02, 0.44), y = rng:NextNumber(0.08, 0.92), d = rng:NextNumber(0.02, 0.1), depth = rng:NextNumber(0.4, 1.4), t = rng:NextNumber(0, 9), dx = rng:NextNumber(-0.4, 0.4), dy = rng:NextNumber(-0.4, 0.4) }
	end
	for i = 1, 6 do
		local line = UI.new("Frame", { AnchorPoint = Vector2.new(0.5, 0), BackgroundColor3 = BLOOD, BackgroundTransparency = 1, ZIndex = 3, Parent = screen })
		UI.new("UIGradient", { Rotation = 90, Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0.75), NumberSequenceKeypoint.new(0.5, 0.3), NumberSequenceKeypoint.new(1, 0) }), Parent = line })
		kit.runs[i] = { line = line, bead = round(screen, BLOOD, 3), x = 0.02 + i * 0.065 + rng:NextNumber(-0.02, 0.02), y = 0, speed = 0, wait = i * 0.7, long = 0.5, wide = 0.004 }
	end
	kit.upper, kit.lower, kit.dark = stack(screen, LID, 4), stack(screen, LID, 4), stack(screen, Color3.fromRGB(6, 2, 2), 5)
	for i = 1, 5 do
		kit.sparks[i] = { f = round(screen, Color3.fromRGB(150, 120, 170), 6), t = 0, len = 1 }
	end
	kit.flash = UI.new("Frame", { Size = UDim2.fromScale(1, 1), BackgroundColor3 = Color3.fromRGB(255, 226, 214), BackgroundTransparency = 1, ZIndex = 7, Parent = screen })
	kit.black = UI.new("Frame", { Size = UDim2.fromScale(1, 1), BackgroundColor3 = Color3.fromRGB(3, 1, 1), BackgroundTransparency = 1, ZIndex = 5, Parent = screen })
	local blur = Instance.new("BlurEffect")
	blur.Name = "Tears"
	blur.Size = 0
	blur.Enabled = false
	blur.Parent = Lighting
	kit.blur = blur
end

function EyeWound.step(dt: number)
	local alive = State.alive and State.char ~= nil
	local v, blind = if alive then State.attr("Eye") else 0, if alive then State.attr("Blind") else 0
	if not kit then
		if v <= 0 and blind <= 0 then
			return
		end
		build()
	end
	local now = os.clock()
	if v > was + 0.05 or blind > wasBlind then
		hurtAt = now
		squeeze, nextSpasm = 1, now + 1.2 -- первое движение — зажмуриться
		-- удар в глаз: вскрик в первый миг, дальше сдавленный стон; выбитый глаз — крик дольше
		if State.char then
			Audio.hush(State.char)
			Audio.voice(State.char, if blind > wasBlind then "agony" else "pain", 1.5)
			groanAt = now + 2.5
		end
	end
	was, wasBlind = v, blind
	if alive then
		k += (v - k) * math.min(1, dt * (if v > k then 9 else 0.8)) -- промытый глаз проясняется не сразу
		gone += (math.min(blind, 1) - gone) * math.min(1, dt * 5)
	else
		k, gone = 0, 0
	end
	local on = k > 0.01 or gone > 0.01 or now - hurtAt < 1
	if not on then
		if kit.screen.Visible then
			kit.screen.Visible = false
			kit.blur.Enabled = false
		end
		return
	end
	kit.screen.Visible = true
	if now < due then -- тридцать раз в секунду хватает
		return
	end
	local gap = math.min(0.1, now - due + 1 / 30)
	due = now + 1 / 30

	-- сгустки отстают от взгляда
	local turn = Vector2.new(math.atan2(math.sin(State.yaw - yaw), math.cos(State.yaw - yaw)), State.pitch - pitch)
	yaw, pitch = State.yaw, State.pitch
	lag = (lag + turn * 0.5) * math.exp(-gap * 2.2)
	if lag.Magnitude > 0.35 then
		lag = lag.Unit * 0.35
	end

	-- веко: то дрожит, то сжимается
	if now > nextSpasm then
		nextSpasm = now + rng:NextNumber(0.5, 3.4)
		squeeze = rng:NextNumber(0.25, 0.75)
		-- веко сводит судорогой: раненый сдерживает стон, но не всегда
		if now > groanAt and State.char and math.random() < 0.55 then
			groanAt = now + rng:NextNumber(4, 9)
			Audio.voice(State.char, if math.random() < 0.4 then "wheeze" else "moan", 0.5 + k * 0.5)
		end
	end
	squeeze = math.max(0, squeeze - gap * 1.1)
	spasm += (squeeze - spasm) * math.min(1, gap * 16)
	local since = now - hurtAt
	local beat = math.max(0, math.sin(now * 7.4)) ^ 6
	local see = k * (1 - gone)
	local shut = see * math.clamp(0.42 + spasm * 0.7 + math.sin(now * 23) * 0.012, 0, 1.05)

	kit.film.Visible = see > 0.01
	kit.film.BackgroundTransparency = 1 - see * (0.6 + beat * 0.07 + spasm * 0.15)
	-- верхнее веко опускается дугой, нижнее поднимается навстречу
	cover(kit.upper, 0.13, -0.82 + shut * 0.72, 1.5, 0.3, see * 0.93)
	cover(kit.lower, 0.1, 1.86 - shut * 0.32, 1.5, 0.26, see * 0.9)

	for _, c in kit.clots do
		c.t += gap
		c.y += gap * 0.006 * c.depth -- медленно оседают
		if c.y > 1.05 then
			c.y, c.x = -0.05, rng:NextNumber(0.02, 0.44)
		end
		local x, y = c.x + lag.X * c.depth * 0.5 + math.sin(c.t * 0.5) * 0.006, c.y + lag.Y * c.depth * 0.6 + math.cos(c.t * 0.37) * 0.008
		for j, f in c.parts do
			f.Visible = see > 0.01
			local d = c.d * (1 - (j - 1) * 0.27)
			f.Size = UDim2.fromScale(d, d)
			f.Position = UDim2.fromScale(x + (j - 1) * c.dx * c.d * 0.5, y + (j - 1) * c.dy * c.d)
			f.BackgroundTransparency = 1 - see * (0.3 + j * 0.08)
		end
	end
	for _, r in kit.runs do
		r.wait -= gap
		local running = see > 0.01 and r.wait <= 0
		if running then
			if r.speed <= 0 then
				r.y, r.speed, r.long, r.wide = 0, rng:NextNumber(0.05, 0.16), rng:NextNumber(0.35, 0.95), rng:NextNumber(0.003, 0.009)
			end
			-- капля то замирает, то срывается
			r.y += gap * r.speed * math.max(0.08, math.sin(now * 1.3 + r.x * 40)) * 1.7
			if r.y > r.long + 0.5 then
				r.speed, r.wait = 0, rng:NextNumber(0.5, 5)
			end
		end
		r.line.Visible, r.bead.Visible = running, running
		if running then
			local tip = math.min(r.y, r.long)
			local fade = 1 - math.clamp((r.y - r.long) / 0.5, 0, 1)
			r.line.Position, r.line.Size = UDim2.fromScale(r.x, 0), UDim2.fromScale(r.wide * 0.6, tip)
			r.bead.Position, r.bead.Size = UDim2.fromScale(r.x, tip), UDim2.fromScale(r.wide * 2.2, r.wide * 2.2)
			r.line.BackgroundTransparency = 1 - see * 0.75 * fade
			r.bead.BackgroundTransparency = 1 - see * 0.85 * fade
		end
	end

	-- глаза нет: темнота с неровным краем, в ней вспыхивает то, чего нет
	cover(kit.dark, -0.02 + math.sin(now * 0.6) * 0.004, 0.5, 1.45, 0.62, gone)
	local both = blind >= 2
	kit.black.Visible = both
	kit.black.BackgroundTransparency = 0.012 + 0.012 * math.sin(now * 0.9)
	for _, s in kit.sparks do
		s.t += gap
		if s.t > s.len then
			s.t, s.len = 0, rng:NextNumber(0.5, 2.6)
			local d = rng:NextNumber(0.01, 0.07)
			s.f.Size, s.f.Position = UDim2.fromScale(d, d), UDim2.fromScale(rng:NextNumber(0.01, if both then 0.95 else 0.24), rng:NextNumber(0.1, 0.9))
		end
		s.f.Visible = gone > 0.5
		s.f.BackgroundTransparency = 1 - gone * 0.09 * math.sin(s.t / s.len * math.pi)
	end

	-- удар: белая вспышка, потом муть
	kit.flash.Visible = since < 0.5
	kit.flash.BackgroundTransparency = 0.15 + math.clamp(since / 0.45, 0, 1) * 0.85
	local blur = math.max(k * (2.5 + spasm * 5), 14 * math.exp(-since * 1.6))
	kit.blur.Enabled = blur > 0.4 and not State.menu
	kit.blur.Size = blur
end

return EyeWound
