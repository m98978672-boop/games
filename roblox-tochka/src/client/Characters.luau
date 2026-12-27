--[[
	Оживляет всех бойцов на экране. Каждый кадр собирает состояние из атрибутов и скорости,
	считает позу и ставит суставы. Отсюда же идут шаги, крики и звуки чужой перезарядки.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Net = require(Shared.Net)
local Pose = require(Shared.Pose)
local Falls = require(Shared.Falls)
local Rig = require(Shared.Rig)
local Anims = require(Shared.Anims)
local Weapons = require(Shared.Weapons)
local GunModels = require(Shared.GunModels)
local Ballistics = require(Shared.Ballistics)
local Vitals = require(Shared.Vitals)
local Spring = require(Shared.Spring)
local Sounds = require(Shared.Sounds)
local State = require(script.Parent.State)
local Audio = require(script.Parent.Audio)
local FX = require(script.Parent.FX)
local Tracers = require(script.Parent.Tracers)
local Ragdoll = require(script.Parent.Ragdoll)
local Wounds = require(script.Parent.Wounds)
local Ride = require(script.Parent.Ride)

local Characters = {}
local actors: { [Model]: any } = {}

local floor = RaycastParams.new()
floor.FilterType = Enum.RaycastFilterType.Exclude

local Water = require(script.Parent.Water)
local STEP_KIND = { stone = "stone", plastic = "stone", metal = "metal", wood = "wood", dirt = "dirt", snow = "snow", cloth = "dirt", glass = "stone" }

local function reloadSounds(actor)
	local char = actor.char
	local at = char:GetAttribute("ReloadAt")
	if not at or at <= 0 or char == State.char then
		return
	end
	local def = Weapons.get(char:GetAttribute("Weapon"))
	if not def then
		return
	end
	local len = char:GetAttribute("ReloadLen") or 2
	local clip = if char:GetAttribute("Fix") then Anims.unjam(def, char:GetAttribute("ReloadNervous") == true, len) else Anims.reload(def, char:GetAttribute("ReloadEmpty") == true, char:GetAttribute("ReloadNervous") == true, 1, len, char:GetAttribute("Shells"))
	for _, ev in clip.ev do
		task.delay(ev[1] * len, function()
			if char.Parent and char:GetAttribute("ReloadAt") == at and actor.root.Parent then
				Audio.foley(ev[2], actor.root.Position)
			end
		end)
	end
end

local function bind(char: Model)
	if actors[char] then
		return
	end
	local root = char:WaitForChild("HumanoidRootPart", 5) :: BasePart
	if not root then
		return
	end
	local joints = {}
	for _, j in Rig.Joints do
		local part = char:WaitForChild(j.P1, 5)
		local motor = part and part:WaitForChild(j.Name, 5)
		if motor then
			joints[j.Name] = motor
		end
	end
	local actor = {
		char = char,
		root = root,
		joints = joints,
		phase = math.random() * 6,
		crouch = 0,
		down = 0,
		lean = 0,
		sprint = 0,
		ready = 0,
		air = 0,
		kick = 0,
		pitch = 0,
		speed = 0,
		dir = Vector3.new(0, 0, -1),
		readyUntil = 0,
		stepAt = 0,
		moanAt = os.clock() + 6,
		seed = math.random() * 100,
		grounded = true,
	}
	actors[char] = actor
	Wounds.watch(char)
	--[[
		Оторванную конечность видно сразу: деталь улетает с тела, на её месте остаётся кулья.
		Суставы улетевшей цепи аниматор отпускает — иначе нога продолжала бы шагать в воздухе.
	]]
	local cut = {}
	local function maul(zone: string)
		local part = char:GetAttribute("Lost_" .. zone)
		if type(part) ~= "string" or part == "" or cut[zone] then
			return
		end
		cut[zone] = true
		local freed = Ragdoll.cut(char, part)
		if freed then
			for _, jn in freed do
				actor.joints[jn] = nil
			end
			Audio.voice(char, "agony", 1) -- крик: отрывает конечность
		end
	end
	for _, zone in { "ArmL", "ArmR", "LegL", "LegR" } do
		maul(zone) -- боец мог потерять руку и до того, как мы его увидели
		char:GetAttributeChangedSignal("Lost_" .. zone):Connect(function()
			maul(zone)
		end)
	end
	char:GetAttributeChangedSignal("ReloadAt"):Connect(function()
		reloadSounds(actor)
	end)
	-- у каждого движения свой звук: смена оружия, вскинул, лёг, выглянул, схватил тело
	local function heard(name: string, sound: (any) -> string?)
		char:GetAttributeChangedSignal(name):Connect(function()
			local what = if char ~= State.char and actor.root.Parent then sound(char:GetAttribute(name)) else nil
			if what and (actor.root.Position - workspace.CurrentCamera.CFrame.Position).Magnitude < 60 then
				Audio.foley(what, actor.root.Position)
			end
		end)
	end
	heard("Weapon", function(v)
		return if v and v ~= "" then "grab" else nil
	end)
	heard("Aim", function(v)
		return if v then "aim" else nil
	end)
	heard("Prone", function(v)
		return if v then "prone" else "cloth"
	end)
	heard("Crouch", function()
		return "cloth"
	end)
	heard("Lean", function()
		return "lean"
	end)
	heard("Bipod", function(v)
		return if v then "bipod" else "bipodUp"
	end)
	heard("Drag", function(v)
		if v and v ~= "" then
			task.delay(0.3, function()
				if char.Parent and v == char:GetAttribute("Drag") then
					Audio.voice(char, "strain", 0.7) -- поднимает тяжёлое
				end
			end)
		end
		return "cloth"
	end)
	-- раненый кричит: зовёт своих
	char:GetAttributeChangedSignal("CryAt"):Connect(function()
		Audio.hush(char)
		Audio.voice(char, if math.random() < 0.6 then "scream" else "agony", 1.5)
	end)
	-- прошит очередью: кричит от боли, пока не упадёт
	char:GetAttributeChangedSignal("Reel"):Connect(function()
		if (char:GetAttribute("Reel") or 0) > 0 then
			Audio.hush(char)
			task.spawn(function()
				while char.Parent and (char:GetAttribute("Reel") or 0) > 0 do
					Audio.hush(char)
					Audio.voice(char, "agony", 1.7)
					task.wait(0.75 + math.random() * 0.45)
				end
			end)
		end
	end)
end

local function groundUnder(actor): (string, boolean)
	floor.FilterDescendantsInstances = { State.at("Characters"), FX.Folder }
	local hit = workspace:Raycast(actor.root.Position, Vector3.new(0, -4.2, 0), floor)
	if hit then
		if Water.at(hit.Instance) then
			return "water", true
		end
		return STEP_KIND[Ballistics.surface(hit.Material).fx] or "stone", true
	end
	return "stone", false
end

--[[
	Инерция. Удар отдаётся в ближайший сустав: в плечо — разворачивает корпус и отбрасывает руку, в ногу —
	подбивает колено, в голову — запрокидывает её. Пружины живут только на картинке, хитбоксов не трогают.
]]
local JOLT = {
	Head = { Neck = 1, Waist = 0.25 }, Chest = { Waist = 1, Neck = -0.45, LeftShoulder = 0.35, RightShoulder = 0.35 },
	Stomach = { Waist = -0.8, Neck = -0.5, Root = 0.4 }, ArmL = { LeftShoulder = 1.6, Waist = 0.4 }, ArmR = { RightShoulder = 1.6, Waist = 0.4 },
	LegL = { LeftHip = 1.2, LeftKnee = -1.4, Root = 0.3 }, LegR = { RightHip = 1.2, RightKnee = -1.4, Root = 0.3 },
}
local TWIST = { ArmL = -1, ArmR = 1 }
local function strike(actor, zone: string, dir: Vector3, power: number, pos: Vector3?)
	local at = actor.root.CFrame
	local d = at:VectorToObjectSpace(dir)
	local side = TWIST[zone] or (if pos then math.clamp(at:PointToObjectSpace(pos).X, -1, 1) else 0)
	-- толчок вдоль -Z (в лицо идёт +Z) гнёт назад, вбок — кренит, мимо оси — закручивает
	local push = Vector3.new(d.Z, -d.Z * side * 0.9, -d.X) * power
	actor.sway = actor.sway or {}
	actor.swayUntil = os.clock() + 1.6
	for name, k in JOLT[zone] or JOLT.Chest do
		local s = actor.sway[name]
		if not s then
			s = Spring.new(Vector3.zero, if name == "Neck" then 15 else 11, 0.42)
			actor.sway[name] = s
		end
		s:push(push * k)
		if s.v.Magnitude > 16 then
			s.v = s.v.Unit * 16
		end
	end
end

local function animate(actor, dt: number)
	local char, root = actor.char, actor.root
	local seen = Vitals.mirror(char)
	local function attr(name: string): number
		local v = seen[name]
		return if type(v) == "number" then v else 0
	end
	local own = char == State.char
	local ride = Ride.of(char)
	local vel = if ride then ride.cf.LookVector * ride.speed else root.AssemblyLinearVelocity
	local flat = Vector3.new(vel.X, 0, vel.Z)
	local now = os.clock()
	local k = math.min(1, dt * 11)

	actor.speed += (flat.Magnitude - actor.speed) * math.min(1, dt * 14)
	if flat.Magnitude > 0.6 then
		local dir = (if ride then ride.cf else root.CFrame):VectorToObjectSpace(flat.Unit)
		actor.dir = actor.dir:Lerp(Vector3.new(dir.X, 0, dir.Z), k)
	end
	-- разгон и торможение видно по корпусу; скачок скорости при появлении не считается
	local was = actor.flat or flat
	actor.flat = flat
	local gain = if dt > 0 and not ride and (flat - was).Magnitude < 12 then root.CFrame:VectorToObjectSpace((flat - was) / dt) / 60 else Vector3.zero
	if gain.Magnitude > 1 then
		gain = gain.Unit
	end
	actor.tilt = (actor.tilt or Vector3.zero):Lerp(gain, math.min(1, dt * 7))
	actor.land = math.max(0, (actor.land or 0) - dt * 3.6)
	local out = attr("Out") > 0
	local down = if out or seen["Crawl"] or seen["Prone"] then 2 elseif Vitals.isDown(char) then 1 else 0
	if out and (seen["Carrier"] or "") ~= "" then
		-- его держат перед собой: висит на руках, ноги волочатся
		for other in actors do
			if other:GetAttribute("Eid") == seen["Carrier"] and other:GetAttribute("Shield") then
				down = 0
			end
		end
	end
	actor.crouch += ((if seen["Crouch"] then 1 else 0) - actor.crouch) * k
	actor.down += (down - actor.down) * math.min(1, dt * 7)
	actor.lean += (attr("Lean") - actor.lean) * math.min(1, dt * 9)
	actor.sprint += ((if seen["Sprint"] and actor.speed > 8 then 1 else 0) - actor.sprint) * math.min(1, dt * 8)
	actor.pitch += (attr("Pitch") - actor.pitch) * math.min(1, dt * 16)
	actor.kick = math.max(0, actor.kick - dt * 9)
	if seen["Aim"] then
		actor.readyUntil = now + 0.6
	end
	actor.ready += ((if now < actor.readyUntil then 1 else 0.42) - actor.ready) * math.min(1, dt * 9)

	local kind, grounded = "stone", true
	if math.abs(vel.Y) > 3 or actor.air > 0.05 then
		kind, grounded = groundUnder(actor)
	end
	actor.air += ((if grounded then 0 else 1) - actor.air) * math.min(1, dt * 12)
	if grounded and not actor.grounded and vel.Y < 4 then
		actor.land = math.clamp(actor.air, 0.3, 1)
		Audio.at(Sounds.Land, root.Position - Vector3.new(0, 3, 0), { max = 60 })
	end
	actor.grounded = grounded

	-- Шаг: на раненой ноге боец задерживается, поэтому ритм неровный
	local legL, legR = attr("LegL"), attr("LegR")
	local hurt = math.max(legL, legR)
	local rate = (3.4 + actor.speed * 0.5) * (1 + hurt * 0.22 * math.sin(actor.phase + (if legL > legR then 0 else math.pi)))
	if actor.speed > 1.2 and grounded and actor.down < 0.3 then
		local before = math.floor(actor.phase / math.pi + 0.5)
		actor.phase += rate * dt
		if math.floor(actor.phase / math.pi + 0.5) ~= before then
			kind = groundUnder(actor)
			local quiet = seen["Slow"] or actor.crouch > 0.5
			local loud = (if quiet then 0.22 elseif actor.sprint > 0.5 then 1.15 else 0.8) * (0.9 + math.random() * 0.2)
			-- раненая нога шаркает тише, здоровая бьёт сильнее
			if hurt > 0.25 then
				loud *= if before % 2 == 0 then 1.25 else 0.6
			end
			local foot = (if ride then ride.cf.Position else root.Position) - Vector3.new(0, 2.8, 0)
			if ride and foot.Y - (root.Position.Y - 2.8) > 0.7 then
				kind = "metal" -- ещё в салоне
			end
			Audio.step(kind, if own then nil else foot, loud)
			if kind == "water" then
				Water.splash(foot, 0.25 + loud * 0.3)
				actor.wet = 0
			elseif State.settings.fluids then -- прошёл по луже: следы тянутся ещё десяток шагов
				if FX.wet(foot) then
					actor.wet = 11
					Audio.at(Sounds.Splat, foot, { max = 22, min = 3, volume = 0.5 })
				elseif (actor.wet or 0) > 0 then
					actor.wet -= 1
					FX.print(foot + root.CFrame.RightVector * (if before % 2 == 0 then 0.35 else -0.35), root.CFrame.LookVector, actor.wet / 11)
				end
			end
		end
	end

	-- ползёт или его тащат, а ноги в крови: за ними тянется след
	if actor.down > 1.5 and actor.speed > 0.4 and State.settings.fluids then
		if now > (actor.poolAt or 0) then
			actor.poolAt = now + 0.4
			if FX.wet(root.Position - Vector3.new(0, 2.6, 0)) then
				actor.soak = 1 -- прополз через лужу
			end
		end
		actor.soak = math.max(0, (actor.soak or 0) - dt * 0.05)
		actor.smears = actor.smears or { Left = {}, Right = {} }
		for side, key in actor.smears do
			local wet = math.max(if side == "Left" then legL else legR, Wounds.leg(char, side), actor.soak)
			if wet > 0.12 then
				local leg = char:FindFirstChild(side .. "LowerLeg") :: BasePart?
				if leg then
					FX.smear(key, leg.Position, 0.32 + 0.2 * wet, 0.3 + 0.7 * wet)
				end
			end
		end
	end

	local gunId = seen["Weapon"]
	local reload = nil
	local at = attr("ReloadAt")
	if at > 0 then
		reload = math.clamp((workspace:GetServerTimeNow() - at) / math.max(0.3, attr("ReloadLen")), 0, 1)
	end
	local stress = attr("Stress")
	actor.reel = (actor.reel or 0) + ((if attr("Reel") > 0 then 1 else 0) - (actor.reel or 0)) * math.min(1, dt * 16)
	local toss = nil
	if actor.tossAt then
		toss = (now - actor.tossAt) / 0.7
		if toss >= 1 then
			actor.tossAt, toss = nil, nil
		end
	end
	-- тело с земли подхватывают рывком, а отпускают броском
	local hauling = seen["Drag"] or ""
	if hauling ~= "" then
		actor.hauled = true
	elseif actor.hauled then
		actor.hauled, actor.heaveAt = nil, now
	end
	actor.haul = (actor.haul or 0) + ((if hauling ~= "" then 1 else 0) - (actor.haul or 0)) * math.min(1, dt * 8)
	local hoist = if hauling ~= "" then (workspace:GetServerTimeNow() - attr("DragAt")) / 0.85 else nil
	local heave = if actor.heaveAt then (now - actor.heaveAt) / 0.5 else nil
	if heave and heave >= 1 then
		actor.heaveAt, heave = nil, nil
	end
	local work = seen["Busy"] or ""
	if (seen["Kit"] == true) ~= (actor.kit ~= nil) then -- сумка сапёра на поясе
		if actor.kit then
			for _, p in actor.kit do
				p:Destroy()
			end
			actor.kit = nil
		else
			local belt = char:FindFirstChild("LowerTorso") :: BasePart?
			if belt then
				-- та же модель, что в закупке: висит на ремне за спиной, лицом наружу
				local bags = {}
				local at = CFrame.new(-0.42, -0.02, belt.Size.Z / 2 + 0.12) * CFrame.Angles(0, math.pi, 0)
				for _, p in GunModels.parts("KIT") do
					local size = p.size * 1.05
					if math.max(size.X, size.Y, size.Z) > 0.07 then
						local bag = Instance.new("Part")
						bag.Name = "KitBag"
						bag.Size, bag.Color, bag.Material, bag.Transparency = size, p.color, p.material, p.transparency
						bag.Shape = if p.shape == "Cylinder" then Enum.PartType.Cylinder else Enum.PartType.Block
						bag.CanCollide, bag.CanQuery, bag.CanTouch, bag.CastShadow, bag.Massless = false, false, false, false, true
						bag.LocalTransparencyModifier = belt.LocalTransparencyModifier
						local weld = Instance.new("Weld")
						weld.Part0, weld.Part1, weld.C0 = belt, bag, at * CFrame.new(p.cf.Position * 1.05) * p.cf.Rotation
						weld.Parent = bag
						bag.Parent = char
						table.insert(bags, bag)
					end
				end
				actor.kit = bags
			end
		end
	end
	actor.cower = (actor.cower or 0) + ((if seen["Cower"] then 1 else 0) - (actor.cower or 0)) * math.min(1, dt * 9)
	-- сошки у чужого оружия тоже раскрываются, когда боец ставит его на опору
	local held = char:FindFirstChild("Gun")
	local open = seen["Bipod"] == true
	local bow = if open then math.round(actor.pitch * 25) / 25 else 0 -- ствол наклонён, а ноги стоят отвесно
	if held and (actor.legsOf ~= held or actor.legsOpen ~= open or actor.legsBow ~= bow) then
		actor.legsOf, actor.legsOpen, actor.legsBow = held, open, bow
		local pts = GunModels.points(held:GetAttribute("Id"))
		if pts and pts.legs then
			for _, p in held:GetChildren() do
				local weld = if p.Name == "K" then p:FindFirstChildOfClass("Weld") else nil
				if weld then
					local home = p:GetAttribute("Home") or weld.C0
					p:SetAttribute("Home", home)
					weld.C0 = if open then GunModels.unfold(pts, home, 1, bow, 0) else home
				end
			end
		end
	end
	local working = work ~= "" and work ~= "Yield" and work ~= "Plant" and not out
	if working ~= (actor.working or false) then
		actor.working = working
		if held then -- оружие на ремне, пока руки заняты
			for _, p in held:GetDescendants() do
				if p:IsA("BasePart") then
					p.LocalTransparencyModifier = if working and not own then 1 else 0
				end
			end
		end
	end
	if working and not own and now > (actor.workAt or 0) then
		actor.workAt = now + 0.75 + math.random() * 0.4
		Audio.foley(if work == "Defuse" then (if math.random() < 0.6 then "screw" else "shears") elseif work == "Treat" and math.random() < 0.5 then "stitch" else "wrap", root.Position)
	end
	local pose = Pose.solve({
		work = if working then work else nil,
		haul = if actor.haul > 0.02 then actor.haul else nil,
		hoist = if hoist and hoist < 1 then math.max(0, hoist) else nil,
		heave = heave,
		reel = actor.reel,
		cower = if actor.cower > 0.02 then actor.cower else nil,
		daze = Vitals.daze(char),
		toss = toss,
		speed = actor.speed,
		tilt = actor.tilt,
		land = actor.land,
		dir = actor.dir,
		phase = actor.phase,
		t = now + actor.seed,
		crouch = actor.crouch,
		sit = if ride then ride.sit else nil,
		down = actor.down,
		lean = actor.lean,
		back = if out then 1 else nil,
		fall = if actor.down > 0.02 and not seen["Prone"] then Falls.state(attr("Fall"), workspace:GetServerTimeNow() - attr("FallAt")) else nil,
		air = actor.air,
		sprint = actor.sprint,
		ready = actor.ready,
		pitch = actor.pitch,
		stress = stress,
		legL = legL,
		legR = legR,
		kick = actor.kick,
		reload = reload,
		busy = (seen["Busy"] or "") ~= "",
		aid = if out and work == "Aid" then math.clamp((workspace:GetServerTimeNow() - attr("BusyAt")) / math.max(0.5, attr("BusyLen")), 0, 1) else nil,
		gun = if gunId and gunId ~= "" and not out and not working then GunModels.points(gunId) else nil,
	})
	--[[
		Куда лечь. Поза лежит в координатах корня, где пол — на три
		стада ниже его центра, и на ступенях, бордюре, склоне или
		кустыке персонаж повисал над поверхностью либо закапывался в
		неё: на скриншотах это выглядело как «тело лежит в воздухе».
		Ищем настоящий пол под корпусом и переносим позу целиком —
		сдвиг ограничиваем тремя четвертями студа (позу не должно
		прыгать), наклон берём из нормали и крутим вокруг точки
		касания, чтобы ноги не задёргивались. Один луч за кадр,
		только у лежащих: стоячим и едущим в транспорте не трогаем.
	]]
	local rest: CFrame? = nil
	if not ride and actor.down > 1.4 then
		floor.FilterDescendantsInstances = { char, State.at("Characters"), FX.Folder }
		local contact = root.Position - Vector3.new(0, 3, 0)
		local hit = workspace:Raycast(contact + Vector3.new(0, 2.4, 0), Vector3.new(0, -7, 0), floor)
		if hit and (hit.Normal :: Vector3).Y > 0.6 then
			local n = hit.Normal :: Vector3
			local f = root.CFrame.LookVector
			local r = root.CFrame.RightVector
			local shift = math.clamp((hit.Position :: Vector3).Y - contact.Y, -0.75, 0.75)
			local pitch = math.asin(math.clamp(-n:Dot(f), -0.8, 0.8))
			local roll = math.asin(math.clamp(n:Dot(r), -0.8, 0.8))
			rest = CFrame.lookAt(contact, contact + f, Vector3.yAxis)
				* CFrame.Angles(math.clamp(pitch, -0.32, 0.32), 0, math.clamp(roll, -0.32, 0.32))
				* CFrame.new(0, 3 + shift, 0)
		end
	end
	if rest then
		-- подводим плавно: резкая доводка читалась бы как подскок
		actor.rest = if actor.rest then (actor.rest :: CFrame):Lerp(rest, math.min(1, dt * 5)) else rest
		local off = root.CFrame:ToObjectSpace(actor.rest :: CFrame)
		for name, cf in pose do
			pose[name] = off * cf
		end
	elseif actor.rest then
		actor.rest = nil
	end
	if ride then -- тело едет в автобусе, а корень уже на обочине
		local off = root.CFrame:ToObjectSpace(ride.cf)
		for name, cf in pose do
			pose[name] = off * cf
		end
	end
	--[[
		Окно ragdoll. На время падения сервер переводит Humanoid в
		физическое состояние, и в эти секунды кости пишет движок: тело
		складывается, едет по земле и замирает само. Наша задача — не
		мешать. Силы шарнира у Motor6D нет (ни Intensity, ни жёсткости),
		поэтому окно держим самим transform'ом: пока ragK меньше единицы,
		шарниру не задаётся новая поза — тело стоит в той, в которой его
		оставила физика, а после окна поза догоняется плавно, за
		Config.Care.Ramp секунд. Без этого боец выныривал бы из физики в
		нарисованную позу одним кадром.
	]]
	local rag = attr("RagUntil")
	if rag > workspace:GetServerTimeNow() then
		if char == State.char then
			-- Своего бойца в ragdoll не отдаём: вместе с телом переворачивается
			-- и камера, а её кувырок игрок терпеть не обязан — он и так видит,
			-- что его сбили, по импульсу, позе и тряске. Просим движок вернуть
			-- состояние себе одному (клиент владеет своим корнем) и пишем позу
			-- как обычно. Чужие тела падают физикой: на них это и положено смотреть.
			if (actor.ragSelf or 0) < rag then
				actor.ragSelf = rag
				local hum = char:FindFirstChildOfClass("Humanoid")
				pcall(function()
					local h = hum :: Humanoid
					h:SetStateEnabled(Enum.HumanoidStateType.Ragdoll, false)
					h:ChangeState(Enum.HumanoidStateType.Freefall)
				end)
			end
			actor.ragK = 1
		else
			actor.ragK = 0
		end
	else
		actor.ragK = math.min(1, (if type(actor.ragK) == "number" then actor.ragK :: number else 1)
			+ dt / math.max(0.2, Config.Care.Ramp :: number))
	end
	local ragK = actor.ragK :: number
	-- что шарнир писал в прошлый кадр — нужно, чтобы возврата из физики не было видно
	local held: { [string]: CFrame }? = actor.held
	if ragK < 1 then
		held = held or {}
		actor.held = held
	elseif held then
		table.clear(held)
		actor.held = nil
	end
	local sway = if actor.sway and now < actor.swayUntil then actor.sway else nil
	actor.sway = sway
	local bent = Wounds.bent(char, actor.speed, actor.phase)
	for name, cf in Pose.transforms(pose) do
		local motor = actor.joints[name]
		if motor then
			local s = sway and sway[name]
			if s then
				local p = s:step(dt)
				cf *= CFrame.Angles(math.clamp(p.X, -0.8, 0.8), math.clamp(p.Y, -0.8, 0.8), math.clamp(p.Z, -0.7, 0.7))
			end
			local want = if bent and bent[name] then cf * bent[name] else cf
			if held then
				local last = held[name]
				if last then
					-- окно ещё не закрылось: держим прошлый transform, новую позу
					-- только догоняем — иначе возврат из физики виден как щелчок
					want = (last :: CFrame):Lerp(want, ragK)
				end
				held[name] = want
			end
			motor.Transform = want
		end
	end
	if own then
		State.phase = actor.phase
	end

	-- Тяжелораненый стонет
	if now > actor.moanAt then
		actor.moanAt = now + 5 + math.random() * 6
		if out then
			-- слабеет: стонет всё реже и тише, иногда срывается на крик
			local left = math.clamp((attr("Out") - workspace:GetServerTimeNow()) / Config.Care.Fade, 0, 1)
			actor.moanAt = now + 1.6 + (1 - left) * 2 + math.random() * 1.6
			local roll = math.random()
			Audio.voice(char, if roll < 0.22 * left then "pain" elseif attr("Chest") > 0.4 and roll < 0.75 then (if roll < 0.55 then "choke" else "wheeze") elseif attr("Stomach") > 0.4 and roll < 0.6 then "gag" elseif roll < 0.4 then "cough" else "moan", (0.45 + left * 0.75) * (0.7 + math.random() * 0.6))
		elseif hurt > 0.5 or attr("Stomach") > 0.45 or attr("Chest") > 0.6 then
			Audio.voice(char, if attr("Chest") > 0.6 and math.random() < 0.6 then (if math.random() < 0.5 then "wheeze" else "cough") else "moan", if own then 0.6 else 0.9)
		elseif stress > 0.62 then
			-- нервы: сперва сбитое дыхание, на самом краю — смех, спазм или крик
			local roll = math.random()
			Audio.voice(char, if stress > 0.88 and roll < 0.18 then "laugh" elseif stress > 0.8 and roll < 0.28 then "gag" elseif stress > 0.8 and roll < 0.36 then "strain" elseif stress > 0.7 and roll < 0.6 then "sniff" elseif attr("HP") < 45 and roll < 0.7 then "growl" else "panic", if own then 0.5 else 0.8)
			actor.moanAt = now + 4 + (1 - stress) * 14 + math.random() * 5
			actor.shaken = true
		elseif actor.shaken and stress < 0.4 then
			actor.shaken = nil -- отпустило
			Audio.voice(char, if math.random() < 0.7 then "exhale" else "sniff", if own then 0.6 else 0.8)
		end
	end
	--[[
		На пике страха слышно, как бухает собственное сердце. Голоса и сердце делят один слот,
		поэтому не успевший звук повторяется скоро, а не через минуту: иначе на краю
		срыва боец долго слышал бы только сердце.
	]]
	if own and stress > 0.72 and now > (actor.beatAt or 0) then
		actor.beatAt = now + (if Audio.haunt("heart", stress) then 7 + math.random() * 9 else 1.5)
	end
	-- на краю срыва и при смерти чудятся голоса: их слышит только он сам
	if own and now > (actor.hauntAt or now + 4) and (stress > 0.84 or out) then
		local voice = Audio.haunt(if stress > 0.95 or out and math.random() < 0.4 then "demon" else "whisper", if out then 1 else 0.75)
		actor.hauntAt = now + (if voice then 14 + math.random() * 16 else 1.5)
	elseif own and not actor.hauntAt then
		actor.hauntAt = now + 8
	end
end

-- Рвануло среди людей: кричат сразу несколько
function Characters.outcry(pos: Vector3, radius: number)
	local n = 0
	for char, actor in actors do
		if actor.root.Parent and (char:GetAttribute("HP") or 0) > 0 and (actor.root.Position - pos).Magnitude < radius * 1.3 then
			n += 1
		end
	end
	if n >= 3 then
		task.delay(0.35, Audio.many, "crowd", pos + Vector3.new(0, 3, 0), 1)
	end
end

-- Бросил гранату: замах виден со стороны
function Characters.toss(char: Model)
	local actor = actors[char]
	if actor then
		actor.tossAt = os.clock() - 0.3 -- снаряд уже в воздухе, рука догоняет
		Audio.foley("cloth", actor.root.Position)
	end
end

function Characters.muzzle(char: Model): CFrame?
	local gun = char:FindFirstChild("Gun")
	local handle = gun and gun:FindFirstChild("Handle") :: BasePart?
	local spot = handle and handle:FindFirstChild("Muzzle") :: Attachment?
	return if spot then spot.WorldCFrame else nil
end

--[[
	Зрачки, пуговицы и карманы далёкого бойца меньше трёх точек экрана: их не рисуем. В прицеле он ближе,
	поэтому расстояние считаем с поправкой на угол обзора.
]]
local FAR, TINY = 100, 0.4
local function trim(actor, far: number)
	local hide = far > FAR * (if actor.trimmed then 0.9 else 1)
	if hide == (actor.trimmed or false) then
		return
	end
	actor.trimmed = hide
	for _, d in actor.char:GetChildren() do
		if d:GetAttribute("Gear") and math.max(d.Size.X, d.Size.Y, d.Size.Z) < TINY then
			d.LocalTransparencyModifier = if hide then 1 else 0
		end
	end
end

local trimAt = 0
function Characters.step(dt: number)
	Ragdoll.step(dt)
	Wounds.step(dt)
	local eye = workspace.CurrentCamera.CFrame
	local zoom = math.tan(math.rad(workspace.CurrentCamera.FieldOfView / 2)) / math.tan(math.rad(40))
	local tidy = os.clock() > trimAt
	if tidy then
		trimAt = os.clock() + 0.2
	end
	for char, actor in actors do
		if not char.Parent or not actor.root.Parent then
			actors[char] = nil
			Vitals.forget(char)
		else
			-- далёкие и те, что за спиной, обновляются реже: глазом не заметно, а кадр легче
			actor.wait = (actor.wait or 0) + dt
			local to = actor.root.Position - eye.Position
			local far = to.Magnitude
			if tidy and char ~= State.char then
				trim(actor, if char == State.spectating then 0 else far * zoom)
			end
			local gap = if char == State.char or char == State.spectating or far < 35 then 0
				elseif eye.LookVector:Dot(to) < far * 0.3 then 0.1 -- за краем экрана даже при самом широком обзоре
				elseif far > 120 then 0.045
				elseif far > 70 then 0.03
				else 0
			if actor.wait >= gap then
				animate(actor, math.min(actor.wait, 0.12))
				actor.wait = 0
			end
		end
	end
end

local ZONE_FX = { Head = 1.4, Chest = 1.1, Stomach = 1.2, ArmL = 0.8, ArmR = 0.8, LegL = 0.9, LegR = 0.9 }

function Characters.start()
	local link: RBXScriptConnection? = nil
	State.Hall:Connect(function()
		if link then
			link:Disconnect()
			link = nil
		end
		if State.hall() == 0 then
			return
		end
		local folder = State.at("Characters")
		link = folder.ChildAdded:Connect(function(char)
			task.spawn(bind, char)
		end)
		for _, char in folder:GetChildren() do
			task.spawn(bind, char)
		end
	end)

	Net.on("Shot", function(char: Model, id: string, origin: Vector3, dir: Vector3, seed: number)
		local def = Weapons.get(id)
		if not def or not char or not char.Parent then
			return
		end
		local actor = actors[char]
		local at = Characters.muzzle(char)
		local muzzle = if at then at.Position else origin
		if actor then
			actor.kick = 1
			actor.readyUntil = os.clock() + 1.6
		end
		Audio.shot(id, muzzle)
		local spectated = State.spectating == char
		FX.muzzle(CFrame.lookAt(muzzle, muzzle + dir), math.clamp(def.Damage * (def.Pellets or 1) / 35, 0.6, 2.4), def.Quiet, spectated)
		FX.shell(CFrame.new(muzzle - dir * 1.8), (if actor then actor.root.CFrame.RightVector else Vector3.xAxis) * 7 + Vector3.new(0, 6, 0), def.Class == "Rifle", def.Class)
		Tracers.fire(def, origin, dir, seed, muzzle, spectated)
	end)

	Net.on("BodyHit", function(char: Model, part: string, zone: string, pos: Vector3, dir: Vector3, amount: number, killed: boolean, armored: boolean, pass: boolean?, cav: number?, perm: number?)
		local class = { cav = cav, perm = perm, exit = pass }
		if not pos or not dir then
			return
		end
		local entry = if armored then (if zone == "Head" then Sounds.Impact.helmet else Sounds.Impact.armor) else Sounds.Impact.flesh
		Audio.at(entry, pos, { max = 120, min = 7 })
		if armored then
			FX.sparks(pos, -dir)
		end
		-- весть о гибели приходит раньше последнего попадания: живое тело уже спрятано, рана нужна на том, что лежит
		local body = char and (Ragdoll.of(char) or char)
		if body and body.Parent then
			Wounds.crater(body, part, pos, dir, amount, armored, class)
			if pass then
				--[[
					Сквозное ранение. Вход — узкая аккуратная дырка, выход — кратер
					втрое шире: пуля на выходе разворачивает ткань и выбрасывает её
					наружу вместе с воздухом и костными обломками.
				]]
				local size = Rig.Sizes[part] or Vector3.new(2, 2, 1)
				local chord = math.max(1.2, size.X * math.abs(dir.X) + size.Y * math.abs(dir.Y) + size.Z * math.abs(dir.Z))
				local out = pos + dir * chord
				-- выходное отверстие рвёт ткань в разы сильнее входного:
				-- размер кратера берём из класса раны, а не из «урона»
				Wounds.crater(body, part, out, dir, amount * 1.8 + 14, false, class)
				FX.spray(out + dir * 0.5, dir, (amount + 26) / 24 * math.clamp(cav or 1, 1, 2.2))
				FX.drops(out, dir, 5, 16)
				Audio.at(Sounds.Impact.flesh, out, { max = 90, min = 6 })
			end
		end
		local hitActor = char and actors[char]
		if hitActor and not killed then
			strike(hitActor, zone, dir, math.clamp(1.6 + amount / 9, 2, 9), pos)
		end
		-- попали в живого: крик от боли
		if hitActor and not killed and (char:GetAttribute("HP") or 0) > 0 then
			Audio.voice(char, "pain", math.clamp(1.1 + amount / 80, 1.1, 1.7))
		end
		local k = ZONE_FX[zone] or 1
		FX.drops(pos, -dir * 0.5 + Vector3.new(0, 0.3, 0), math.floor((3 + amount / 7) * k), 9)
		if not armored then
			FX.spray(pos + dir * 0.8, dir, amount / 38)
		end
		if amount > 24 then -- вылет с другой стороны
			FX.drops(pos + dir * 0.9, dir, math.floor((5 + amount / 5) * k), 20)
		end
	end)

	-- волна качает и тех, кого не ранило; кто рядом — кричит от страха
	Net.on("Blast", function(pos: Vector3, radius: number)
		Characters.outcry(pos, radius)
		for _, actor in actors do
			if actor.root.Parent then
				local to = actor.root.Position - pos
				local k = 1 - to.Magnitude / (radius * 1.4)
				if k > 0 and to.Magnitude > 0.5 then
					strike(actor, "Chest", to.Unit, 9 * k)
					strike(actor, "Head", to.Unit, 5 * k)
				end
			end
		end
	end)

	Net.on("Death", function(char: Model, info)
		if not char then
			return
		end
		Audio.hush(char)
		local fell = char:FindFirstChild("HumanoidRootPart") :: BasePart?
		if fell then -- убитый всегда успевает вскрикнуть
			if math.random() < 0.65 then
				Audio.scream(fell.Position + Vector3.new(0, 1.5, 0), 1.15)
			else
				Audio.cry("death", fell.Position + Vector3.new(0, 1.5, 0))
			end
		end
		Ragdoll.make(char, info)
		-- рядом разорвало человека: у того, кто это видел, перехватывает горло
		if fell and #(info.off or {}) + #(info.pulp or {}) > 0 then
			for other, actor in actors do
				if other ~= char and actor.root.Parent and (actor.root.Position - fell.Position).Magnitude < 28 and math.random() < 0.4 then
					task.delay(0.8 + math.random() * 1.6, function()
						if other.Parent and (other:GetAttribute("HP") or 0) > 0 then
							Audio.voice(other, if math.random() < 0.55 then "gag" else "panic", if other == State.char then 0.6 else 0.9)
						end
					end)
					break
				end
			end
		end
		for _, d in char:GetDescendants() do
			if d:IsA("BasePart") then
				d.LocalTransparencyModifier = 1
			end
		end
		actors[char] = nil
		if char == State.char then
			State.Died:Fire(info)
		end
	end)
end

function Characters.get(char: Model?): any
	return char and actors[char]
end

return Characters
