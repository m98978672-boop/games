--[[
	Звук с поведением настоящего мира:
	— далёкий выстрел приходит с задержкой (скорость звука) и глуше;
	— за стеной пропадают верхние частоты;
	— под крышей включается эхо помещения;
	— после взрыва или попадания в голову мир глохнет, остаётся звон. Слух возвращается не сразу,
	  а с лопнувшей перепонкой — не весь: сколько потеряно, решает сервер, см. Vitals.deaf.
]]
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local SoundService = game:GetService("SoundService")
local ContentProvider = game:GetService("ContentProvider")
local TweenService = game:GetService("TweenService")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Sounds = require(Shared.Sounds)
local Weapons = require(Shared.Weapons)
local Maps = require(Shared.Maps)
local Vitals = require(Shared.Vitals)
local State = require(script.Parent.State)

local Audio = {}

local SPEED_OF_SOUND = 1225 -- 343 м/с при 28 см в одном стаде

local world = Instance.new("SoundGroup")
world.Name = "World"
world.Parent = SoundService

-- Своя колода для голоса: дёргать общий math.random нельзя — им пользуется игра,
-- и лишние броски сдвигали бы подбор записей и остальные проверки.
local jit = Random.new(20260101)
local function roll(from: number, span: number): number
	return from + jit:NextNumber() * span
end
local muffle = Instance.new("EqualizerSoundEffect")
muffle.HighGain, muffle.MidGain, muffle.LowGain = 0, 0, 0
muffle.Enabled = false
muffle.Parent = world
local interface = Instance.new("SoundGroup")
interface.Name = "Interface"
interface.Parent = SoundService

local wall = RaycastParams.new()
wall.FilterType = Enum.RaycastFilterType.Exclude

local pools: { [number]: { any } } = {}
local deaf = 0
local whine: (number, number) -> ()

local function asset(id: number): string
	return "rbxassetid://" .. id
end

-- Свободный голос для этого звука. Не больше восьми одновременно, дальше отбираем самый старый.
local function voice(id: number, bank: number?)
	local key = id + (bank or 0) -- у эха свой запас, чтобы оно не отбирало голоса у самих выстрелов
	local pool = pools[key]
	if not pool then
		pool = {}
		pools[key] = pool
	end
	local oldest = nil
	for _, v in pool do
		if not v.sound.IsPlaying and os.clock() > v.hold then
			return v
		end
		if not oldest or v.at < oldest.at then
			oldest = v
		end
	end
	if #pool >= 8 then
		oldest.sound:Stop()
		return oldest
	end
	local spot = Instance.new("Attachment")
	spot.Name = "Voice"
	spot.Parent = workspace.Terrain
	local sound = Instance.new("Sound")
	sound.SoundId = asset(id)
	sound.SoundGroup = world
	sound.RollOffMode = Enum.RollOffMode.InverseTapered
	sound.Parent = spot
	local eq = Instance.new("EqualizerSoundEffect")
	eq.Enabled = false
	eq.Parent = sound
	local v = { spot = spot, sound = sound, eq = eq, at = 0, hold = 0 }
	table.insert(pool, v)
	return v
end

export type Options = { volume: number?, pitch: number?, min: number?, max: number?, wall: boolean?, late: boolean?, dull: number?, delay: number?, bank: number?, life: number? }

--[[
	Хвост записи. Часть выстрелов снята сериями: через секунду в файле идёт второй хлопок. Поэтому запись
	выстрела плавно уходит раньше, чем он начнётся, а гул дальше дают эхо и помещение.
]]
local function cut(sound: Sound, life: number, still: () -> boolean)
	task.delay(life, function()
		local from = sound.Volume
		for i = 1, 8 do
			if not still() then
				return
			end
			sound.Volume = from * (1 - i / 8)
			task.wait(0.03)
		end
		if still() then
			sound:Stop()
		end
	end)
end
local SHOT = 0.85

-- Звук в точке мира
function Audio.at(entry: any, pos: Vector3, o: Options?)
	local opts: Options = o or {}
	local id, pitch, volume = Sounds.pick(entry)
	local camera = workspace.CurrentCamera
	local ear = if camera then camera.CFrame.Position else pos
	local dist = (pos - ear).Magnitude
	local max = opts.max or 160
	if dist > max then
		return
	end
	local v = voice(id, opts.bank)
	local sound = v.sound
	v.at = os.clock()
	v.spot.WorldPosition = pos
	sound.PlaybackSpeed = pitch * (opts.pitch or 1) * (0.96 + math.random() * 0.08)
	sound.RollOffMinDistance = opts.min or 9
	sound.RollOffMaxDistance = max
	local gain = volume * (opts.volume or 1)
	local dull = opts.dull or 0
	if opts.wall ~= false and dist > 6 then
		wall.FilterDescendantsInstances = { State.at("Characters"), workspace:FindFirstChild("Effects") :: Instance }
		if workspace:Raycast(ear, pos - ear, wall) then
			dull = math.max(dull, 0.7)
			gain *= 0.62
		end
	end
	dull = math.max(dull, math.clamp((dist - 90) / 260, 0, 0.9))
	v.eq.Enabled = dull > 0.02
	if dull > 0.02 then
		v.eq.HighGain = -34 * dull
		v.eq.MidGain = -9 * dull
		v.eq.LowGain = 1.5 * dull
	end
	-- и громкость каждый раз своя: два одинаковых крика подряд мозг слушателя склеивает в один
	sound.Volume = gain * roll(0.88, 0.24)
	local delay = opts.delay or if opts.late and dist > 35 then dist / SPEED_OF_SOUND else 0
	v.hold = os.clock() + delay + 0.05
	v.turn = (v.turn or 0) + 1
	local turn = v.turn
	if opts.life then
		cut(sound, delay + opts.life, function()
			return v.turn == turn
		end)
	end
	if delay > 0 then
		task.delay(delay, function()
			if v.turn == turn then -- голос успели отдать другому звуку
				sound.TimePosition = 0
				sound:Play()
			end
		end)
	else
		sound.TimePosition = 0
		sound:Play()
	end
end

--[[
	Эхо. Из точки звука расходятся лучи; от стен, до которых они дошли, звук возвращается позже и глуше.
	Во дворе это сухой хлопок от дома напротив, в ангаре — гул, в чистом поле эха нет.
]]
local echoAt = 0
function Audio.echo(entry: any, from: Vector3, loud: number, max: number?)
	local now = os.clock()
	local camera = workspace.CurrentCamera
	if now < echoAt or not camera then
		return
	end
	echoAt = now + 0.1
	local ear = camera.CFrame.Position
	local direct = (from - ear).Magnitude
	wall.FilterDescendantsInstances = { State.at("Characters"), workspace:FindFirstChild("Effects") :: Instance }
	local best, second = nil :: any, nil :: any
	local turn = math.random() * 1.05
	for i = 0, 5 do
		local a = turn + i * 1.047
		local hit = workspace:Raycast(from + Vector3.new(0, 1.5, 0), Vector3.new(math.cos(a), 0.06, math.sin(a)) * 170, wall)
		if hit then
			local path = hit.Distance + (hit.Position - ear).Magnitude
			local late = (path - direct) / SPEED_OF_SOUND
			if late > 0.03 then
				local gain = 0.42 * math.exp(-path / 210)
				if not best or gain > best.gain then
					best, second = { gain = gain, late = late, pos = hit.Position, path = path }, best
				elseif not second or gain > second.gain then
					second = { gain = gain, late = late, pos = hit.Position, path = path }
				end
			end
		end
	end
	for _, e in { best, second } do
		Audio.at(entry, e.pos, { volume = loud * e.gain, max = max or 700, min = 40, wall = false, delay = (if direct > 35 then direct / SPEED_OF_SOUND else 0) + e.late, life = SHOT, dull = math.clamp(0.3 + e.path / 520, 0.3, 0.85), pitch = 0.96, bank = 0.5 })
	end
end

-- Плоский звук: свои руки, свой ствол, интерфейс
local flat: { [number]: { Sound } } = {}
local played: { [Sound]: number } = {}
function Audio.play(entry: any, volume: number?, pitch: number?, ui: boolean?): Sound
	local id, p, v = Sounds.pick(entry)
	local pool = flat[id]
	if not pool then
		pool = {}
		flat[id] = pool
	end
	local sound: Sound? = nil
	for _, s in pool do
		if not s.IsPlaying then
			sound = s
			break
		end
	end
	if not sound then
		if #pool < 6 then
			sound = Instance.new("Sound")
			assert(sound)
			sound.SoundId = asset(id)
			sound.SoundGroup = if ui then interface else world
			sound.Parent = SoundService
			table.insert(pool, sound)
		else
			sound = table.remove(pool, 1) :: Sound
			table.insert(pool, sound)
			sound:Stop()
		end
	end
	local s = sound :: Sound
	s.PlaybackSpeed = p * (pitch or 1) * (if ui then 1 else 0.97 + math.random() * 0.06)
	s.Volume = v * (volume or 1)
	s.TimePosition = 0
	s:Play()
	played[s] = (played[s] or 0) + 1
	return s
end

local function playShot(entry: any, volume: number)
	local s = Audio.play(entry, volume)
	local turn = played[s]
	cut(s, SHOT, function()
		return played[s] == turn
	end)
end

function Audio.ui(name: string)
	Audio.play(Sounds.UI[name], 1, 1, true)
	if name == "radio" then -- треск эфира, пока открыт канал
		Audio.play(Sounds.Static, 0.8, 1)
	end
end

function Audio.foley(name: string, pos: Vector3?)
	local entry = Sounds.Foley[name]
	if not entry then
		return
	end
	if pos then
		Audio.at(entry, pos, { volume = 0.8, max = 55, min = 4 })
	else
		Audio.play(entry, 0.9)
	end
end

--[[
	Громкость выстрела — от энергии пули, как в жизни: пистолет около 157 дБ, автомат 163, винтовка 168, .338 —
	171. Каждые 6 дБ слышны как вдвое большее давление; в игре разница сжата, иначе рядом с винтовкой пистолета не
	было бы слышно вовсе. Дальше звук слабеет вдвое на каждом удвоении расстояния (режим Inverse у Roblox).
]]
local LOUD = { Pistol = 1.25, SMG = 1.3, AR = 1.6, Shotgun = 1.75, MG = 1.75, Rifle = 1.95 }
local numb = 0 -- уши «закрылись» после своего выстрела: тихое пропадает на секунду-другую

local function loudness(def): number
	return (LOUD[def.Class] or 1.4) * (if def.Damage >= 110 then 1.15 else 1)
end

-- Свой выстрел: слышно затвор и удар в плечо. Чужой — расстояние и стены
function Audio.shot(id: string, pos: Vector3?)
	local def = Weapons.get(id)
	if not def then
		return
	end
	local heavy = def.Class == "Rifle" or def.Class == "MG" or def.Class == "Shotgun"
	local loud = loudness(def)
	if not pos then
		playShot(def.Shot, if def.Quiet then 0.6 else 0.6 + loud * 0.25)
		Audio.play(Sounds.Mech, if def.Quiet then 2 else 1)
		if heavy or def.Id == "DEAGLE" then
			Audio.play(Sounds.Sub)
		end
		if not def.Quiet and workspace.CurrentCamera then
			numb = math.min(1, numb + loud * (if Audio.roof then 0.16 else 0.07))
			Audio.echo(def.Shot, workspace.CurrentCamera.CFrame.Position, 1.3)
		end
		return
	end
	if def.Quiet then
		Audio.at(def.Shot, pos, { volume = 0.8, max = 170, min = 6, late = true, dull = 0.35, life = SHOT })
	else
		local camera = workspace.CurrentCamera
		if camera and State.alive and (pos - camera.CFrame.Position).Magnitude < 14 then
			numb = math.min(1, numb + loud * (if Audio.roof then 0.2 else 0.1)) -- стреляют над ухом
		end
		Audio.at(def.Shot, pos, { volume = loud, max = 700 + loud * 350, min = 12 + loud * 11, late = true, life = SHOT })
		Audio.echo(def.Shot, pos, 0.9 + loud * 0.4)
	end
end

function Audio.step(kind: string, pos: Vector3?, loud: number)
	local entry = Sounds.Step[kind] or Sounds.Step.stone
	if pos then
		Audio.at(entry, pos, { volume = loud, max = 75 * math.clamp(loud, 0.25, 1.2), min = 5 })
	else
		Audio.play(entry, loud * 0.5)
		Audio.play(Sounds.StepGear, loud)
	end
end

-- Голос живёт в голове персонажа. Новый крик обрывает прежний.
local mouths = setmetatable({} :: { [any]: Sound }, { __mode = "k" })
local criedAt = setmetatable({} :: { [any]: number }, { __mode = "k" })
local LONGEST = 3.6 -- длинные записи плавно обрываются
local saidAt = setmetatable({} :: { [any]: { [string]: number } }, { __mode = "k" })
-- сколько секунд не стоит звать на помощь тем же стоном: иначе новый крик ложится поверх
-- своего же и вместо боли получается каша
local HEARD = {
	pain = 1.2, agony = 3.4, moan = 2.6, grunt = 0.8, cough = 1.6, death = 4,
	laugh = 4, sob = 3, whisper = 2.4, spasm = 2.2, growl = 2, rattle = 3,
}
--[[
	Крик обязан звучать в том же кадре, что и укол боли. Каждый раз создавать Sound —
	значит отдать часть времени загрузку записи, поэтому под каждый голос держим один
	готовый экземпляр: он только перееждает на голову и играет заново.
]]
--[[
	Якорь голосов. Крик не может жить в голове персонажа: тело убирают вместе с
	детальми, а вместе с ним умирал и подготовленный звук — следующий крик заново
	ждал загрузки записи. поэтому голос висит на земле (Terrain — обычная деталь, и
	WorldPosition у него считается прямо от неё), а по карте его переставляет
	прицепка: голос готов играть в том же кадре, что и укол.
]]
local ground = workspace.Terrain or (workspace :: any)

local warm: { [number]: { sound: Sound, spot: Attachment } } = {}
local following: { [Sound]: { spot: Attachment, head: Instance } } = {} -- крик догоняет того, кто кричит
local warmed = {} :: { [any]: boolean } -- экземпляр из тёплого запасника: его не выбрасываем

-- Где у детали звучит голос: часть или вся модель — не важно
local function voiceAt(head: Instance): Vector3
	if head:IsA("BasePart") then
		return (head :: BasePart).Position + Vector3.new(0, 0.35, 0)
	end
	local root = head:FindFirstChild("Head") :: BasePart? or head:FindFirstChild("HumanoidRootPart") :: BasePart?
	return (root and root.Position or Vector3.zero) + Vector3.new(0, 1.4, 0)
end

local function crySound(id: number, head: Instance, volume: number, pitch: number, minD: number, maxD: number): Sound
	local slot = warm[id]
	--Sound живёт на своей прицепке у земли: персонажа удаляют вместе с его деталями,
	--а голос должен пережить раунд, иначе каждый новый крик ждёт загрузку записи
	if not slot or not slot.sound.Parent then
		if slot and slot.spot.Parent then
			slot.spot:Destroy()
		end
		local spot = Instance.new("Attachment")
		spot.Name = "Cry"
		spot.Parent = ground
		spot.WorldPosition = voiceAt(head) -- ставим на место до запуска: звук рождается у головы
		local fresh = Instance.new("Sound")
		fresh.SoundId = asset(id)
		fresh.SoundGroup = world
		fresh.RollOffMode = Enum.RollOffMode.InverseTapered
		fresh.Parent = spot
		warmed[fresh] = true
		slot = { sound = fresh, spot = spot }
		warm[id] = slot
	end
	local sound = slot.sound
	if sound.IsPlaying then
		sound:Stop()
	end
	slot.spot.WorldPosition = voiceAt(head)
	following[sound] = { spot = slot.spot, head = head }
	sound.Volume = volume
	sound.PlaybackSpeed = pitch
	sound.RollOffMinDistance = minD
	sound.RollOffMaxDistance = maxD
	sound.TimePosition = 0
	sound:Play()
	return sound
end

-- прогрев: первые крики не должны ловить загрузку записи
task.spawn(function()
	for _, group in Sounds.Pain do
		for _, id in { table.unpack(group[2], 1, math.min(6, #group[2])) } do
			if not warm[id] then
				local spot = Instance.new("Attachment")
				spot.Name = "Cry"
				spot.Parent = ground
				local s = Instance.new("Sound")
				s.SoundId = asset(id)
				s.SoundGroup = world
				s.RollOffMode = Enum.RollOffMode.InverseTapered
				s.Parent = spot
				warmed[s] = true
				warm[id] = { sound = s, spot = spot }
			end
			task.wait()
		end
	end
end)
function Audio.voice(char: Model, kind: string, loud: number?)
	local head = char:FindFirstChild("Head")
	if not head then
		return
	end
	local now = os.clock()
	local gaps = saidAt[char]
	if not gaps then
		gaps = {}
		saidAt[char] = gaps
	end
	-- столько секунд этот голос ещё не договорил: второй слой того же стона читается как каша
	local quiet = HEARD[kind] or (Sounds.Mind[kind] and 2.6) or 0.9
	if now - (gaps[kind] or -9) < quiet then
		return
	end
	local old = mouths[char]
	if old and old.Parent then
		-- очередь попала за долю секунды: крик продолжается, а не начинается заново
		if (kind == "pain" or kind == "agony") and now - (criedAt[char] or 0) < 0.45 then
			return
		end
		-- стон не перебивает крик
		if (kind == "moan" or Sounds.Mind[kind]) and now - (criedAt[char] or 0) < 2.5 then
			return
		end
		if warmed[old] then
			if old.IsPlaying then
				old:Stop()
			end
		else
			old:Destroy()
		end
	end
	gaps[kind] = now
	local id, pitch, volume
	local cry = kind == "pain" or kind == "agony"
	if cry then
		criedAt[char] = os.clock()
		id, pitch, volume = Sounds.pain()
	elseif Sounds.Mind[kind] then
		id, pitch, volume = Sounds.mind(kind)
	else
		id, pitch, volume = Sounds.pick(Sounds.Voice[kind])
	end
	-- у каждого бойца свой тембр, и каждый раз он слегка сбивается: так сто записей
	-- звучат как один живой человек, а не как один и тот же файл
	local tone = 0.92 + (#(char:GetAttribute("Eid") or "x") * 37 + (tonumber((char:GetAttribute("Eid") or "x1"):sub(2)) or 1) * 13) % 16 / 100
	-- крик раненого должен быть слышен стрелку через всю улицу, а не только самому бойцу
	local sound = crySound(
		id, head,
		volume * (loud or 1) * roll(0.84, 0.32),
		pitch * tone * roll(0.97, 0.07),
		if cry then 26 else 9,
		if cry then 320 elseif kind == "death" then 260 else 90
	)
	mouths[char] = sound
	if cry then
		--[[
			Живой крик не ровный: он срывается вверх, дрожит и к концу проседает, а потом человек
			хватает воздух. Записи одинаковые каждый раз, поэтому голос ведём сами.
		]]
		local base = sound.PlaybackSpeed
		local rise = 1.03 + math.random() * (if kind == "agony" then 0.13 else 0.07)
		task.spawn(function()
			local t0 = os.clock()
			local shake = math.random() * 9
			while sound.Parent and mouths[char] == sound and os.clock() - t0 < LONGEST do
				local t = os.clock() - t0
				local bend = if t < 0.18 then 0.97 + (rise - 0.97) * t / 0.18 else rise - (rise - 0.9) * math.min(1, (t - 0.18) / 2.6)
				sound.PlaybackSpeed = base * (bend + math.noise(t * 13, shake) * 0.035)
				task.wait(1 / 24)
			end
		-- голос из запаса не умирает вместе с деталью: конец крика видно по самому
		-- звуку, а не по тому, что его родителя убрали
		if kind == "pain" and head.Parent and (mouths[char] ~= sound or not sound.IsPlaying) then
				if (char:GetAttribute("HP") or 0) > 0 then
					Audio.gasp(head)
				end
			end
		end)
	end
	if cry or Sounds.Mind[kind] then
		task.delay(LONGEST, function()
			if sound.Parent and mouths[char] == sound then
				local fade = TweenService:Create(sound, TweenInfo.new(0.5), { Volume = 0 })
				fade:Play()
				fade.Completed:Wait()
				if sound.IsPlaying then
					sound:Stop()
				end
			end
		end)
	end
end

-- Судорожный вдох после крика
function Audio.gasp(head: Instance)
	local id, pitch, volume = Sounds.pick(Sounds.BreathScared)
	local s = crySound(id, head, volume * roll(1, 0.24), pitch * roll(1.06, 0.16), 5, 50)
	task.delay(1.5, function()
		if s.Parent then
			local fade = TweenService:Create(s, TweenInfo.new(0.4), { Volume = 0 })
			fade:Play()
			fade.Completed:Wait()
			if s.IsPlaying then
				s:Stop()
			end
		end
	end)
end

-- Долгий звук на детали: пламя. Стихает вместе с ней
function Audio.attach(part: BasePart, entry: any, max: number, min: number): Sound
	local id, pitch, volume = Sounds.pick(entry)
	local sound = Instance.new("Sound")
	sound.SoundId = asset(id)
	sound.PlaybackSpeed = pitch * (0.94 + math.random() * 0.12)
	sound.Volume = volume
	sound.Looped = true
	sound.RollOffMode = Enum.RollOffMode.InverseTapered
	sound.RollOffMinDistance, sound.RollOffMaxDistance = min, max
	sound.SoundGroup = world
	sound.Parent = part
	sound:Play()
	return sound
end

-- Погиб — крик обрывается
function Audio.hush(char: Model)
	local sound = mouths[char]
	mouths[char] = nil
	if sound and sound.Parent then
		if warmed[sound] then -- голос из запаса: его только глушим, он ещё пригодится
			if sound.IsPlaying then
				sound:Stop()
			end
			sound.TimePosition = 0
		else
			sound:Destroy()
		end
	end
end

-- Крик с точки, если тело уже убрали
-- Один и тот же хор кричащих не должен накладываться сам на себя: смерть whole
-- команды звучит как несколько голосов, а не как одна и та же запись внахлёст
local lastCry: { [string]: number } = {}

-- true — такой звук только что звучал, второй слой не нужен
function Audio.same(kind: string, gap: number): boolean
	local now = os.clock()
	if now - (lastCry[kind] or -9) < gap then
		return true
	end
	lastCry[kind] = now
	return false
end

function Audio.cry(kind: string, pos: Vector3)
	if Audio.same(kind .. "cry", 0.9) then
		return
	end
	Audio.at(Sounds.Voice[kind], pos, { volume = 1, max = 260, min = 24 })
end

-- Предсмертный крик: своя запись из той же сотни. Тело уже убирают, поэтому звук живёт в точке
function Audio.scream(pos: Vector3, loud: number)
	if Audio.same("scream", 0.55) then
		return
	end
	local id, pitch, volume = Sounds.pain()
	Audio.at({ id, pitch, volume }, pos, { volume = loud, max = 320, min = 26 })
end

-- Группа записей срыва с точки: общий крик после взрыва
function Audio.many(kind: string, pos: Vector3, loud: number)
	if Audio.same("many" .. kind, 1.4) then
		return
	end
	local id, pitch, volume = Sounds.mind(kind)
	Audio.at({ id, pitch, volume }, pos, { volume = loud, max = 220, min = 18 })
end

--[[
	Голос, которого нет. Слышит его только сам боец, поэтому звук идёт мимо карты, прямо в уши:
	наплывает, держится несколько секунд и уходит. Два сразу не звучат.
]]
local haunted: Sound? = nil
-- true — голос прозвучит, false — слот занят: сердце и чудесные голоса говорят по очереди
function Audio.haunt(kind: string, loud: number): boolean
	if haunted and haunted.Parent then
		return false
	end
	local id, pitch, volume = Sounds.mind(kind)
	local s = Instance.new("Sound")
	s.Name = "Haunt"
	s.SoundId = asset(id)
	s.PlaybackSpeed = pitch * (0.9 + math.random() * 0.14)
	s.Volume = 0
	s.SoundGroup = world
	s.Parent = SoundService
	s:Play()
	haunted = s
	TweenService:Create(s, TweenInfo.new(1.2), { Volume = volume * loud }):Play()
	task.delay(4 + math.random() * 3, function()
		TweenService:Create(s, TweenInfo.new(1.6), { Volume = 0 }):Play()
		task.wait(1.7)
		s:Destroy()
	end)
	return true
end
-- Оглушение: 0…1
function Audio.stun(power: number)
	deaf = math.max(deaf, power)
	Audio.play(Sounds.Ringing, math.clamp(power, 0.2, 1))
end

-- Фоновые петли --------------------------------------------------------------

local loops: { [string]: Sound } = {}
function Audio.loop(name: string, entry: any?, volume: number, pitch: number?)
	local sound = loops[name]
	if not entry then
		if sound then
			sound.Volume = volume
			if volume <= 0.001 then
				sound:Stop()
			end
		end
		return
	end
	if type(entry[1]) == "table" then
		-- у петли вариант меняется раз в 20 секунд, а не каждый кадр
		entry = entry[1 + math.floor(os.clock() / 20) % #entry]
	end
	local id, p, v = Sounds.pick(entry)
	if not sound then
		sound = Instance.new("Sound")
		sound.Name = name
		sound.Looped = true
		sound.SoundGroup = world
		sound.Parent = SoundService
		loops[name] = sound
	end
	if sound.SoundId ~= asset(id) then
		sound.SoundId = asset(id)
	end
	sound.PlaybackSpeed = p * (pitch or 1)
	sound.Volume = v * volume
	if not sound.IsPlaying and volume > 0.001 then
		sound:Play()
	end
end

-- Петля на предмете: гул винтов
function Audio.hum(part: Instance, entry): Sound
	local s = Instance.new("Sound")
	s.SoundId = asset(entry[1])
	s.PlaybackSpeed, s.Volume, s.Looped = entry[2], entry[3], true
	s.RollOffMode = Enum.RollOffMode.InverseTapered
	s.RollOffMinDistance, s.RollOffMaxDistance = 10, 190
	s.SoundGroup = world
	s.Parent = part
	s:Play()
	return s
end

--[[
	Музыка меню. Следующая песня выбирается случайно из первой половины очереди,
	а сыгравшая уходит в конец, поэтому одно и то же подряд не звучит.
]]
local songs = table.clone(Sounds.Music)
local music: Sound? = nil
local musicK, musicAt = 0, 0
local dice = Random.new()
local function nextSong()
	local index = dice:NextInteger(1, math.max(1, #songs // 2))
	local song = table.remove(songs, index)
	table.insert(songs, song)
	return song
end

function Audio.music(on: boolean)
	local now = os.clock()
	musicK = math.clamp(musicK + (if on then 0.5 else -1.6) * math.min(now - musicAt, 0.1), 0, 1)
	musicAt = now
	if not music then
		if not on then
			return
		end
		local sound = Instance.new("Sound")
		sound.Name = "Music"
		sound.SoundGroup = interface
		sound.Parent = SoundService
		local function play()
			local song = nextSong()
			sound.SoundId = asset(song[1])
			sound.PlaybackSpeed = song[2]
			sound:SetAttribute("Loud", song[3])
			sound:Play()
		end
		sound.Ended:Connect(play)
		-- песню сняли с публикации — берём следующую
		task.spawn(function()
			while sound.Parent do
				task.wait(8)
				if sound.IsPlaying and not sound.IsLoaded and musicK > 0.9 then
					play()
				end
			end
		end)
		play()
		music = sound
	end
	local sound = music :: Sound
	sound.Volume = (sound:GetAttribute("Loud") or 0.2) * musicK
	if musicK <= 0 and sound.IsPlaying then
		sound:Pause()
	elseif musicK > 0 and on and not sound.IsPlaying then
		sound:Resume()
	end
end

local REVERB = {
	City = Enum.ReverbType.City,
	Hangar = Enum.ReverbType.Hangar,
	StoneCorridor = Enum.ReverbType.StoneCorridor,
	Plain = Enum.ReverbType.Plain,
}

-- Звон в ушах: тянется, пока слух не вернулся, и слышен именно тогда, когда глохнет всё остальное
local ring: Sound? = nil
local ringK = 0
function whine(lost: number, dt: number)
	ringK += (lost - ringK) * math.min(1, dt * 2)
	if ringK < 0.04 then
		if ring and ring.IsPlaying then
			ring:Stop()
		end
		return
	end
	local id, pitch, loud = Sounds.pick(Sounds.Ringing)
	if not ring then
		local s = Instance.new("Sound")
		s.Name, s.SoundId, s.Looped, s.SoundGroup = "Whine", asset(id), true, interface
		s.Parent = SoundService
		ring = s
	end
	local s = ring :: Sound
	s.PlaybackSpeed = pitch * (1.04 + math.sin(os.clock() * 0.7) * 0.012)
	s.Volume = loud * ringK * (0.55 + 0.12 * math.sin(os.clock() * 1.9))
	if not s.IsPlaying then
		s:Play()
	end
end

local roofAt = 0
function Audio.update(dt: number)
	local volume = State.settings.volume
	for sound, f in following do
		if not sound.IsPlaying or not f.head or not f.head.Parent then
			following[sound] = nil
		else
			f.spot.WorldPosition = voiceAt(f.head)
		end
	end
	deaf = math.max(0, deaf - dt * 0.28)
	local lost = Vitals.deaf(State.char)
	deaf = math.max(deaf, lost)
	--[[
		Слух теряется как в жизни: первыми уходят высокие — шаги, речь, звон гильз, — низкий гул слышен дольше всего.
		После своей стрельбы уши закрываются сами и отпускают за пару секунд, в помещении заметнее.
	]]
	numb = math.max(0, numb - dt * (0.12 + numb * 0.4))
	local shut = math.max(math.min(deaf, 1), numb * 0.45)
	world.Volume = volume * (1 - shut * 0.8)
	whine(if State.alive then lost else 0, dt)
	interface.Volume = volume
	muffle.Enabled = shut > 0.02
	if shut > 0.02 then
		muffle.HighGain = -46 * shut ^ 0.8
		muffle.MidGain = -18 * shut
		muffle.LowGain = -5 * shut * shut
	end

	-- Контузия: в ушах звенит, пока шатает
	local ringing = Vitals.daze(State.char)
	if ringing > 0.05 then
		deaf = math.max(deaf, ringing * 0.75)
	end

	-- Крыша над головой меняет эхо
	local now = os.clock()
	if now > roofAt then
		roofAt = now + 0.5
		local camera = workspace.CurrentCamera
		local map = Maps.get(State.match:GetAttribute("Map"))
		if camera and map and not State.menu then
			wall.FilterDescendantsInstances = { State.at("Characters"), workspace:FindFirstChild("Effects") :: Instance }
			local roof = workspace:Raycast(camera.CFrame.Position, Vector3.new(0, 45, 0), wall)
			Audio.roof = roof ~= nil
			if roof then
				SoundService.AmbientReverb = if roof.Distance < 11 then Enum.ReverbType.Room elseif roof.Distance < 20 then Enum.ReverbType.StoneCorridor else Enum.ReverbType.Hangar
			else
				SoundService.AmbientReverb = REVERB[map.Reverb] or Enum.ReverbType.City
			end
		else
			SoundService.AmbientReverb = Enum.ReverbType.Hangar
		end
	end
end

-- Заранее грузим всё, что должно звучать без задержки
function Audio.preload()
	local list = {}
	local seen = {}
	local function add(entry)
		if type(entry) ~= "table" then
			return
		end
		if type(entry[1]) == "number" then
			if not seen[entry[1]] then
				seen[entry[1]] = true
				local s = Instance.new("Sound")
				s.SoundId = asset(entry[1])
				table.insert(list, s)
			end
		else
			for _, sub in entry do
				add(sub)
			end
		end
	end
	for _, def in Weapons.List do
		add(def.Shot)
	end
	add(Sounds.Foley)
	add(Sounds.Impact)
	add(Sounds.Voice)
	for _, group in Sounds.Pain do
		for _, id in group[2] do
			add({ id })
		end
	end
	-- записи срыва не загружаем заранее все двести: они редкие и придут по первому зову
	add(Sounds.Step)
	add({ Sounds.Mech, Sounds.Sub, Sounds.BreathScared, Sounds.BodyFall, Sounds.Bone, Sounds.Splat, Sounds.Pop, Sounds.Land, Sounds.StepGear, Sounds.Ringing, Sounds.ExplosionFar, Sounds.Debris, Sounds.Ignite })
	add({ Sounds.Whiz, Sounds.Crack, Sounds.Ricochet, Sounds.Shell, Sounds.Explosion, Sounds.UI })
	task.spawn(function()
		pcall(function()
			ContentProvider:PreloadAsync(list)
		end)
		--[[
			Запись загружена, но первый звук всё равно опаздывал: Sound создавался в миг выстрела и ещё раз искал
			файл. Поэтому по одному готовому голосу у частых звуков есть с самого начала.
		]]
		local function ready(entry, near: boolean)
			if type(entry) ~= "table" then
				return
			elseif type(entry[1]) ~= "number" then
				for i, sub in entry do -- у длинных серий хватит первых: остальные подгрузятся по ходу
					if type(i) ~= "number" or i <= 10 then
						ready(sub, near)
					end
				end
				return
			end
			voice(entry[1])
			if near and not flat[entry[1]] then
				local s = Instance.new("Sound")
				s.SoundId, s.SoundGroup, s.Parent = asset(entry[1]), world, SoundService
				flat[entry[1]] = { s }
			end
		end
		for _, def in Weapons.List do
			ready(def.Shot, true)
			task.wait()
		end
		ready({ Sounds.Mech, Sounds.Sub, Sounds.StepGear }, true)
		ready(Sounds.Foley, true)
		ready(Sounds.Step, true)
		ready({ Sounds.Creak, Sounds.Collapse, Sounds.Switch, Sounds.Static, Sounds.Shell, Sounds.Splat }, false)
		ready({ Sounds.Impact, Sounds.Whiz, Sounds.Crack, Sounds.Ricochet, Sounds.Explosion, Sounds.BodyFall, Sounds.Bone }, false)
	end)
end

return Audio
