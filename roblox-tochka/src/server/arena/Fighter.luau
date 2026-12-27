-- Появление и уход бойца: собирает риг, ставит на точку, отдаёт управление игроку.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Room = require(script.Parent.Room)
local Net = require(Shared.Net)
local Rig = require(Shared.Rig)
local GunModels = require(Shared.GunModels)
local Pose = require(Shared.Pose)
local Vitals = require(Shared.Vitals)
local Trauma = require(script.Parent.Trauma)
local Armor = require(script.Parent.Armor)
local Entities = require(script.Parent.Entities)
local AntiCheat = require(script.Parent.Parent.AntiCheat)
local Steer = require(script.Parent.Steer)

local Fighter = {}

local folder = Room.Characters
Fighter.Folder = folder

-- зонд для постановки бойца на пол (см. Fighter.spawn)
local probe = RaycastParams.new()
probe.FilterType = Enum.RaycastFilterType.Exclude

function Fighter.despawn(ent)
	ent.alive = false
	local char = ent.char
	ent.char, ent.hum, ent.root = nil, nil, nil
	table.clear(ent.track)
	if char then
		if ent.player and ent.player.Character == char then
			ent.player.Character = nil
		end
		char:Destroy()
	end
end

function Fighter.spawn(ent, at: CFrame)
	Fighter.despawn(ent)
	local char = Rig.build({ Name = ent.name, Team = ent.team, Vest = ent.vest, Seed = ent.seed, Outfit = ent.outfit })
	char:SetAttribute("Eid", ent.id)
	char:SetAttribute("Nick", ent.name)
	char:SetAttribute("Team", ent.team)
	char:SetAttribute("Class", ent.class or "Assault")
	char:SetAttribute("Level", ent.level or 1)
	Rig.dress(char, ent.team, ent.vest, ent.seed)
	char:SetAttribute("Weapon", "")
	char:SetAttribute("Optic", false)
	char:SetAttribute("Pitch", 0)
	char:SetAttribute("Crouch", false)
	char:SetAttribute("Aim", false)
	char:SetAttribute("Sprint", false)
	char:SetAttribute("Slow", false)
	char:SetAttribute("Stress", 0)
	char:SetAttribute("Torch", ent.torch == true)
	char:SetAttribute("DownUntil", 0)
	char:SetAttribute("Fall", 0)
	char:SetAttribute("FallAt", 0)
	char:SetAttribute("ReloadAt", 0)
	char:SetAttribute("Bomb", false)
	char:SetAttribute("Busy", "")
	char:SetAttribute("Out", 0)
	char:SetAttribute("Crawl", false)
	char:SetAttribute("Drag", "")
	char:SetAttribute("Shield", false)
	char:SetAttribute("Prone", false)
	char:SetAttribute("Cower", false)
	char:SetAttribute("Load", 3)
	char:SetAttribute("Seat", 0)
	char:SetAttribute("Carrier", "")
	char:SetAttribute("Reel", 0)
	char:SetAttribute("Daze", 0)
	char:SetAttribute("RagUntil", 0) -- окно физического падения (см. Damage.topple)
	char:SetAttribute("DazeUntil", 0)
	char:SetAttribute("Jam", false)
	char:SetAttribute("Frozen", true)
	for _, zone in Vitals.Zones do
		char:SetAttribute(zone, 0)
		ent.wounds[zone] = 0
	end
	ent.char = char
	Trauma.reset(ent)
	for _, part in char:GetDescendants() do
		if part:IsA("BasePart") then
			part.CollisionGroup = "Characters"
		end
	end

	-- корень рига стоит на 3 стада выше подошв
	local stand = at * CFrame.new(0, 3.05, 0)
		--[[
		Ноги ищем лучом, а не верим отметке. Плита маркера тонкая
		(0.4 студа), и боец, вставший подошвами ровно в неё, выталкивается
		физикой наружу — чаще вниз, сквозь плиту: на полигоне это и было
		«спавнюсь под спавном и падаю в дыру». Луч сверху вниз находит
		верх плиты или пол под ней, обратный луч — пол, если маркер
		оказался внутри геометрии. Берём surface повыше и ставим бойца
		на 0.15 студа над ним, чтобы опора была под ногами с первого кадра.
	]]
	probe.FilterDescendantsInstances = { folder, char }
	local from = stand.Position
	local skin = workspace:Raycast(from + Vector3.new(0, 1.5, 0), Vector3.new(0, -50, 0), probe)
	local under = workspace:Raycast(from - Vector3.new(0, 6, 0), Vector3.new(0, 14, 0), probe)
	local top = nil :: number?
	for _, hit in { skin, under } do
		if hit and hit.Normal.Y > 0.6 and math.abs(hit.Position.Y - from.Y) < 34 then
			top = if top then math.max(top :: number, hit.Position.Y) else hit.Position.Y
		end
	end
	if top then
		stand = CFrame.new(from.X, (top :: number) + 3.2, from.Z) * at.Rotation
	end
	char:PivotTo(stand)
	-- куда возвращать бойца, если под ним кончилась карта (см. AntiCheat)
	ent.home = stand
	-- куда возвращать, если под ногами кончится карта (см. AntiCheat и Damage.sink):
	-- старое место прошлогоднего раунда подставлять нельзя
	ent.safe, ent.checkAt = nil, 0
	char:SetAttribute("Home", stand.Position)
	ent.char = char
	ent.hum = char:FindFirstChildOfClass("Humanoid")
	ent.root = char.PrimaryPart
	ent.hp = 100
	ent.stress, ent.bleed, ent.lastHurt, ent.calmAt = 0, 0, 0, 0
	ent.downUntil, ent.nextFall, ent.downK, ent.crouchK = 0, 0, 0, 0
	ent.leanK = 0
	ent.reload, ent.using, ent.use = nil, false, nil
	ent.out, ent.crawl, ent.drag, ent.carrier, ent.corpse = nil, nil, nil, nil, nil
	ent.reel, ent.rain = nil, 0
	ent.fall, ent.fallAt = nil, nil
	ent.state = { pitch = 0, crouch = false, sprint = false, slow = false, aim = false, prone = false, lean = 0 }
	table.clear(ent.hurtBy)
	table.clear(ent.track)

	local player = ent.player
	if player then
		player.Character = char
	end
	char.Parent = folder
	pcall(function()
		(ent.root :: BasePart):SetNetworkOwner(player)
	end)
	ent.align = nil
	if ent.bot then
		Steer.rig(ent)
	end
	ent.alive = true
	Entities.sync(ent)
	char:SetAttribute("HP", ent.hp)
	Armor.sync(ent)
	char:SetAttribute("Kit", ent.kit == true)
	if player then
		AntiCheat.moved(player, at.Position)
		Net.to(player, "Spawned", char)
	end
	return char
end

-- Меняет оружие, которое видят остальные
function Fighter.hold(ent, id: string?, optic: string?, skin: string?)
	local char = ent.char
	if not char then
		return
	end
	local old = char:FindFirstChild("Gun")
	if old then
		old:Destroy()
	end
	ent.points = GunModels.points(id or "")
	if id then
		local hand = char:FindFirstChild("RightHand") :: BasePart
		if not hand then
			return -- нечем держать: правая рука оторвана, оружие бойцу не видят
		end
		local gun = GunModels.world(id, optic, skin)
		local handle = gun.PrimaryPart :: BasePart
		-- Кисть стоит в точке хвата, значит оружие — это «кисть, повёрнутая обратно»
		local grip = CFrame.new(ent.points.right) * Pose.HandRight
		local weld = Instance.new("Weld")
		weld.Name = "Grip"
		weld.Part0 = hand
		weld.Part1 = handle
		weld.C0 = grip:Inverse()
		weld.Parent = handle
		handle.CFrame = hand.CFrame * weld.C0
		for _, part in gun:GetDescendants() do
			if part:IsA("BasePart") then
				part.CollisionGroup = "Characters"
			end
		end
		gun.Parent = char
	end
	char:SetAttribute("Weapon", id or "")
	char:SetAttribute("Optic", optic ~= nil)
end

function Fighter.freeze(ent, on: boolean)
	if ent.char then
		ent.char:SetAttribute("Frozen", on)
	end
end

return Fighter
