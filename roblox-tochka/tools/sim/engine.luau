--[[
	Мини-движок для проверки игры без Roblox Studio.
	Экземпляры — обычные таблицы, но классы и свойства сверяются с базой отражения Roblox:
	опечатка в свойстве или неверный тип значения сразу дают ошибку, как в настоящем движке.
	Время виртуальное, поэтому целый матч проигрывается за секунды.
]]
local roblox = require("@lune/roblox")
local luau = require("@lune/luau")
local fs = require("@lune/fs")

local Vector3, Vector2, CFrame, Color3, Enum = roblox.Vector3, roblox.Vector2, roblox.CFrame, roblox.Color3, roblox.Enum
local db = roblox.getReflectionDatabase()

local Engine = { time = 1000, frame = 0, errors = {}, warnings = {}, errorCount = 0, counters = {} }
Engine.suppressed, Engine.supCount = {}, 0
-- Engine.rawWarn = {} — и каждое первое предупреждение запоминается с настоящим
-- адресом и стеком: маскировка цифр удобна для сводки, но по ней не найти строку.
local function count(name)
	Engine.counters[name] = (Engine.counters[name] or 0) + 1
end

-- Планировщик ---------------------------------------------------------------------
local queue = {}
local serial = 0 -- одновременные дела идут в порядке постановки, как в Roblox
local function nextSerial()
	serial += 1
	return serial
end
local function report(where, err)
	Engine.errorCount += 1
	local key = tostring(err)
	if not Engine.errors[key] then
		Engine.errors[key] = 0
		print("ОШИБКА [" .. where .. "] " .. key)
	end
	Engine.errors[key] += 1
end
--[[
	Молчаливые pcall. Игра оборачивает в pcall около семидесяти мест — от хранилища
	до лучей, — и ошибка внутри такой обёртки наружу не выходит вовсе: сим доложил бы
	«ошибок 0» там, где половина кода падает и проглатывается на месте. Подавленное
	считается отдельно, чтобы не путать с настоящими падениями, но и не терять их.
]]
local function noteSuppressed(err)
	Engine.supCount = (Engine.supCount or 0) + 1
	local key = (tostring(err) .. "|" .. (debug.traceback("", 3):gsub(":%d+:", ":N:"))):sub(1, 260)
	Engine.suppressed = Engine.suppressed or {}
	local n = Engine.suppressed[key]
	Engine.suppressed[key] = (n or 0) + 1
	if n == nil and Engine.verbose then
		print("  ⊘ подавлено pcall:", tostring(err))
	end
end

local function resume(thread, ...)
	local ok, err = coroutine.resume(thread, ...)
	if not ok then
		report("поток", tostring(err) .. "\n" .. debug.traceback(thread))
	end
end
local task = {}
function task.spawn(fn, ...)
	local thread = if type(fn) == "thread" then fn else coroutine.create(fn)
	resume(thread, ...)
	return thread
end
Engine.main = coroutine.running()
function task.wait(t)
	local thread = coroutine.running()
	if thread == Engine.main or Engine.mainThreads and Engine.mainThreads[thread] then
		local stop = Engine.time + math.max(t or 0, 1 / 60)
		while Engine.time < stop do
			Engine.step(1 / 60)
		end
		return t
	end
	local from = Engine.time
	table.insert(queue, { at = Engine.time + math.max(t or 0, 1 / 60), run = thread, n = nextSerial() })
	coroutine.yield()
	return Engine.time - from
end
function task.delay(t, fn, ...)
	local args = table.pack(...)
	local item = { at = Engine.time + (t or 0), run = fn, args = args, n = nextSerial() }
	table.insert(queue, item)
	return item
end
function task.defer(fn, ...)
	return task.delay(0, fn, ...)
end
function task.cancel() end
local function pump()
	local due = {}
	for i = #queue, 1, -1 do
		if queue[i].at <= Engine.time + 1e-6 then
			table.insert(due, table.remove(queue, i))
		end
	end
	table.sort(due, function(a, b)
		return if a.at == b.at then a.n < b.n else a.at < b.at
	end)
	for _, item in due do
		if type(item.run) == "thread" then
			resume(item.run)
		else
			task.spawn(item.run, table.unpack(item.args, 1, item.args.n))
		end
	end
end

-- Сигналы -----------------------------------------------------------------------------
local Signal = {}
Signal.__index = Signal
local function newSignal()
	return setmetatable({ fns = {}, waiting = {} }, Signal)
end
function Signal:Connect(fn)
	assert(type(fn) == "function", "Connect ждёт функцию")
	local link = { fn = fn, Connected = true }
	function link.Disconnect()
		link.Connected = false
		local i = table.find(self.fns, link)
		if i then
			table.remove(self.fns, i)
		end
	end
	table.insert(self.fns, link)
	return link
end
function Signal:Once(fn)
	local link
	link = self:Connect(function(...)
		link.Disconnect()
		fn(...)
	end)
	return link
end
function Signal:Wait()
	table.insert(self.waiting, coroutine.running())
	return coroutine.yield()
end
function Signal:Fire(...)
	for _, link in table.clone(self.fns) do
		task.spawn(link.fn, ...)
	end
	local w = self.waiting
	self.waiting = {}
	for _, thread in w do
		resume(thread, ...)
	end
end

-- Классы ---------------------------------------------------------------------------------
local classes = {}
local EXTRA = { -- чего нет в базе или что доступно только в игре
	BasePart = { AssemblyMass = "number", CollisionGroup = "string", LocalTransparencyModifier = "number", AssemblyLinearVelocity = "Vector3", AssemblyAngularVelocity = "Vector3" },
	Sound = { IsPlaying = "boolean", TimePosition = "number" },
	AudioTextToSpeech = { IsPlaying = "boolean" },
	Humanoid = { Jump = "boolean", MoveDirection = "Vector3", FloorMaterial = "Enum" },
	Player = { Character = "any", DisplayName = "string", UserId = "number" },
	Camera = { ViewportSize = "Vector2" },
	Attachment = { WorldPosition = "Vector3", WorldCFrame = "CFrame" },
	Motor6D = { Transform = "CFrame" },
	JointInstance = { Part0 = "any", Part1 = "any" },
	Constraint = { Attachment0 = "any", Attachment1 = "any" },
	ValueBase = {},
	Lighting = { Technology = "any" },
	UserInputService = { MouseBehavior = "any", MouseIconEnabled = "boolean", TouchEnabled = "boolean", KeyboardEnabled = "boolean" },
}
local SIGNALS = {
	Instance = { "ChildAdded", "ChildRemoved", "DescendantAdded", "AncestryChanged", "Destroying", "Changed", "AttributeChanged" },
	RemoteEvent = { "OnServerEvent", "OnClientEvent" },
	UnreliableRemoteEvent = { "OnServerEvent", "OnClientEvent" },
	GuiObject = { "MouseEnter", "MouseLeave", "InputBegan", "InputEnded" },
	GuiButton = { "Activated" },
	TextBox = { "Focused", "FocusLost" },
	Sound = { "Ended" },
	Players = { "PlayerAdded", "PlayerRemoving" },
	Player = { "CharacterAdded" },
	RunService = { "Heartbeat", "PreSimulation", "RenderStepped", "Stepped" },
	UserInputService = { "InputBegan", "InputEnded", "InputChanged" },
	TextChatService = { "MessageReceived" },
	TeleportService = { "TeleportInitFailed" },
}
local function classInfo(name)
	if classes[name] then
		return classes[name]
	end
	local info = db:FindClass(name)
	if not info then
		return nil
	end
	local out = { name = name, locked = {}, props = {}, defaults = {}, signals = {}, chain = {} }
	local at = info
	while at do
		out.chain[at.Name] = true
		for key, prop in at.Properties do
			out.props[key] = out.props[key] or prop.Datatype
			out.locked[key] = prop.Locked
		end
		for key, value in at.DefaultProperties do
			if out.defaults[key] == nil then
				out.defaults[key] = value
			end
		end
		for key, kind in EXTRA[at.Name] or {} do
			out.props[key] = kind
			out.locked[key] = nil
		end
		for _, key in SIGNALS[at.Name] or {} do
			out.signals[key] = true
		end
		at = at.Superclass and db:FindClass(at.Superclass)
	end
	classes[name] = out
	return out
end

local function kindOf(v)
	local t = typeof(v)
	if t == "table" and rawget(v, "_class") then
		return "Instance"
	end
	return t
end
local NUMBERS = { Float32 = true, Float64 = true, Int32 = true, Int64 = true, number = true }
local function accepts(kind, v)
	local got = kindOf(v)
	if kind == nil or kind == "any" then
		return true
	end
	if NUMBERS[kind] then
		return got == "number" and v == v
	elseif kind == "String" or kind == "string" or kind == "ContentId" or kind == "Content" or kind == "BinaryString" then
		return got == "string"
	elseif kind == "Bool" or kind == "boolean" then
		return got == "boolean"
	elseif kind == "Ref" then
		return got == "Instance" or v == nil
	elseif kind:sub(1, 4) == "Enum" then
		return got == "EnumItem"
	end
	return got == kind or not table.find({ "Vector3", "Vector2", "CFrame", "Color3", "UDim2", "UDim", "Font", "NumberRange", "NumberSequence", "ColorSequence", "PhysicalProperties" }, kind)
end

local MT = {}
local Methods = {}
local id = 0
local function make(class, creatable)
	local info = classInfo(class)
	if not info then
		error("нельзя создать экземпляр класса " .. tostring(class), 3)
	end
	id += 1
	count(class)
	return setmetatable({ _class = class, _info = info, _props = {}, _kids = {}, _attrs = {}, _sig = {}, _attrSig = {}, _name = class, _id = id }, MT)
end
Engine.make = make

local function signalOf(self, key)
	local sig = self._sig[key]
	if not sig then
		sig = newSignal()
		self._sig[key] = sig
	end
	return sig
end
Engine.signal = signalOf

local GET = {}
local SET = {}
function GET.Name(self)
	return self._name
end
function SET.Name(self, v)
	assert(type(v) == "string", "Name должен быть строкой")
	self._name = v
end
function GET.ClassName(self)
	return self._class
end
function GET.Parent(self)
	return self._parent
end
local function inWorld(self)
	local at = self
	while at do
		if at == Engine.workspace then
			return true
		end
		at = at._parent
	end
	return false
end
function SET.Parent(self, v)
	if self._dead then
		error("The Parent property of " .. self._name .. " is locked", 3)
	end
	local old = self._parent
	if old == v then
		return
	end
	if old then
		local i = table.find(old._kids, self)
		if i then
			table.remove(old._kids, i)
		end
	end
	self._parent = v
	if not v and self._box then -- снятое с карты больше не ловит пули и не держит бойца
		self._box.query, self._box.solid = false, false
	end
	if v then
		assert(kindOf(v) == "Instance", "Parent должен быть экземпляром")
		table.insert(v._kids, self)
		if v._sig.ChildAdded then
			v._sig.ChildAdded:Fire(self)
		end
		local at = v
		while at do
			if at._sig.DescendantAdded then
				at._sig.DescendantAdded:Fire(self)
			end
			at = at._parent
		end
	end
	if v and v._name == "Geometry" and v._parent and v._parent._name == "Map" and self._info.chain.BasePart then
		Engine.indexPart(self) -- осколок в раме
	end
	if self._name == "Music" and v and v._name == "Map" then -- магнитолу ставят на уже загруженную карту
		for _, d in self._kids do
			if d._info.chain.BasePart then
				Engine.indexPart(d)
			end
		end
	end
	if self._name == "Map" and self._class == "Model" then
		Engine.indexMap()
	end
end
local function cframeOf(self)
	return self._props.CFrame or CFrame.new()
end
GET.CFrame = cframeOf
for _, joint in { "C0", "C1" } do
	GET[joint] = function(self)
		return self._props[joint] or CFrame.new()
	end
end
function SET.CFrame(self, v)
	assert(typeof(v) == "CFrame", "CFrame ждёт CFrame, а не " .. typeof(v))
	assert(v.X == v.X and v.Y == v.Y and v.Z == v.Z,
		"NaN в CFrame у " .. self._class .. " \"" .. self._name .. "\" (родитель " .. tostring(self._parent) .. ")")
	self._props.CFrame = v
end
function GET.Position(self)
	if self._info.chain.BasePart then
		return cframeOf(self).Position
	elseif self._info.chain.Attachment then
		return cframeOf(self).Position
	end
	return self._props.Position or self._info.defaults.Position
end
function SET.Position(self, v)
	if self._info.chain.BasePart or self._info.chain.Attachment then
		self._props.CFrame = CFrame.new(v) * cframeOf(self).Rotation
	else
		assert(typeof(v) == "UDim2", self._class .. ".Position ждёт UDim2, получил " .. typeof(v))
		self._props.Position = v
	end
end
function GET.WorldCFrame(self)
	local p = self._parent
	return if p and p._info.chain.BasePart then cframeOf(p) * cframeOf(self) else cframeOf(self)
end
function SET.WorldCFrame(self, v)
	self._props.CFrame = v
end
function GET.WorldPosition(self)
	return GET.WorldCFrame(self).Position
end
function SET.WorldPosition(self, v)
	assert(typeof(v) == "Vector3", "WorldPosition ждёт Vector3")
	self._props.CFrame = CFrame.new(v)
end
local LIVE = {
	AssemblyLinearVelocity = Vector3.new(),
	AssemblyAngularVelocity = Vector3.new(),
	AssemblyMass = 5,
	LocalTransparencyModifier = 0,
	CollisionGroup = "Default",
	IsPlaying = false,
	TimePosition = 0,
	MoveDirection = Vector3.new(),
	FloorMaterial = Enum.Material.Concrete,
	Transform = CFrame.new(),
	Jump = false,
	ViewportSize = Vector2.new(1920, 1080),
	TouchEnabled = false,
	KeyboardEnabled = true,
	Archivable = true,
	Visible = true,
}

-- Счёт обращений к движку: чтения, записи, из них впустую, методы. Включается проверкой «speed»
local calls_ = { on = false, get = 0, set = 0, same = 0, call = 0, ray = 0, calls = {}, same_ = {} }
Engine.count = calls_
MT.__index = function(self, key)
	if type(key) == "string" and key:byte(1) == 95 then
		return nil
	end
	calls_.get += 1
	local method = Methods[key]
	if method then
		calls_.call += 1
		if calls_.on then
			calls_.calls[key] = (calls_.calls[key] or 0) + 1
		end
		return method
	end
	if GET[key] and (key ~= "CFrame" and key ~= "Position" and key:sub(1, 5) ~= "World" or self._info.props[key]) then
		return GET[key](self)
	end
	local v = self._props[key]
	if v ~= nil then
		return v
	end
	local info = self._info
	if info.signals[key] then
		return signalOf(self, key)
	end
	if rawget(self._sig, key) then
		-- сигнал добавлен самим симулятором (ScriptContext.Error), в базе классов его нет
		return self._sig[key]
	end
	if info.props[key] ~= nil then
		if info.defaults[key] ~= nil then
			return info.defaults[key]
		end
		return LIVE[key]
	end
	for _, kid in self._kids do
		if kid._name == key then
			return kid
		end
	end
	error(("%s is not a valid member of %s \"%s\""):format(tostring(key), self._class, self._name), 2)
end
--[[
	Права на запись во время исполнения. В базе классов такие свойства числятся
	ReadWrite, но движок закрывает их уже в рантайме: скрипт получает
	«The current thread cannot write 'X' (lacking capability PluginOrOpenCloud)».
	Список ведётся вручную по настоящим отказам Studio — иначе сим разрешает то,
	что на игре рвёт целый шаг скрипта.
]]
local CAPABILITY: { [string]: { [string]: boolean } } = {
	Lighting = { LightAttenuationMode = true },
}
MT.__newindex = function(self, key, v)
	if type(key) == "string" and key:byte(1) == 95 then
		rawset(self, key, v)
		return
	end
	calls_.set += 1
	if calls_.on and self._props[key] == v and v ~= nil then
		calls_.same += 1
		local id = calls_.who .. " " .. self._class .. "." .. key
		calls_.same_[id] = (calls_.same_[id] or 0) + 1
	end
	local info = self._info
	if key ~= "Name" and key ~= "Parent" and info.props[key] == nil then
		error(("%s is not a valid member of %s \"%s\""):format(tostring(key), self._class, self._name), 2)
	end
	local cap = CAPABILITY[self._class]
	if cap and cap[key] then
		error("The current thread cannot write '" .. key .. "' (lacking capability PluginOrOpenCloud)", 2)
	end
	if info.locked[key] and Engine.strict then
		error(("%s.%s скрипту недоступно"):format(self._class, key), 2)
	end
	if SET[key] then
		SET[key](self, v)
	else
		if not accepts(info.props[key], v) then
			error(("%s.%s ждёт %s, получил %s"):format(self._class, key, tostring(info.props[key]), kindOf(v)), 2)
		end
		self._props[key] = v
	end
	local sig = self._sig["p:" .. key]
	if sig then
		sig:Fire()
	end
end
MT.__tostring = function(self)
	return self._name
end

-- Методы экземпляров ------------------------------------------------------------------------
local function descendants(self, out)
	for _, kid in self._kids do
		table.insert(out, kid)
		descendants(kid, out)
	end
	return out
end
function Methods:GetChildren()
	return table.clone(self._kids)
end
function Methods:GetDescendants()
	return descendants(self, {})
end
function Methods:FindFirstChild(name)
	for _, kid in self._kids do
		if kid._name == name then
			return kid
		end
	end
	return nil
end
function Methods:FindFirstChildOfClass(name)
	for _, kid in self._kids do
		if kid._class == name then
			return kid
		end
	end
	return nil
end
function Methods:FindFirstAncestorOfClass(name)
	local at = self._parent
	while at do
		if at._class == name then
			return at
		end
		at = at._parent
	end
	return nil
end
function Methods:FindFirstAncestor(name)
	local at = self._parent
	while at do
		if at._name == name then
			return at
		end
		at = at._parent
	end
	return nil
end
function Methods:FindFirstChildWhichIsA(name)
	for _, kid in self._kids do
		if kid:IsA(name) then
			return kid
		end
	end
	return nil
end
function Methods:FindFirstDescendant(name)
	local out = descendants(self, {})
	for _, kid in out do
		if kid._name == name then
			return kid
		end
	end
	return nil
end
function Methods:WaitForChild(name, timeout)
	local stop = Engine.time + (timeout or 20)
	while true do
		local kid = self:FindFirstChild(name)
		if kid then
			return kid
		end
		if Engine.time > stop then
			if not timeout then
				error("Infinite yield possible on " .. self._name .. ":WaitForChild(\"" .. name .. "\")", 2)
			end
			return nil
		end
		task.wait()
	end
end
function Methods:IsA(name)
	return self._info.chain[name] == true
end
function Methods:IsDescendantOf(other)
	local at = self._parent
	while at do
		if at == other then
			return true
		end
		at = at._parent
	end
	return false
end
function Methods:Destroy()
	if not self._dead and self._sig and self._sig.Destroying then
		self._sig.Destroying:Fire()
	end
	for _, kid in table.clone(self._kids) do
		kid:Destroy()
	end
	if not self._dead then
		self.Parent = nil
		self._dead = true
		if self._box then -- разбитое на карте больше не ловит пули и не держит бойца
			self._box.query, self._box.solid = false, false
		end
	end
end
function Methods:Clone()
	local map = {}
	local function copy(from)
		local to = make(from._class)
		map[from] = to
		to._name = from._name
		to._props = table.clone(from._props)
		to._attrs = table.clone(from._attrs)
		to._file, to._source = from._file, from._source
		for _, kid in from._kids do
			local k = copy(kid)
			k._parent = to
			table.insert(to._kids, k)
		end
		return to
	end
	local out = copy(self)
	for _, to in map do
		for key, v in to._props do
			if map[v] then
				to._props[key] = map[v]
			end
		end
	end
	return out
end
function Methods:SetAttribute(name, v)
	assert(type(name) == "string" and name:match("^[%w_]+$"), "плохое имя атрибута " .. tostring(name))
	local kind = typeof(v)
	assert(v == nil or kind == "number" or kind == "string" or kind == "boolean" or kind == "Vector3" or kind == "Color3" or kind == "CFrame", "атрибут " .. name .. " не умеет хранить " .. kind)
	assert(v == v, "NaN в атрибуте " .. name)
	if self._attrs[name] ~= v then
		self._attrs[name] = v
		if self._attrSig[name] then
			self._attrSig[name]:Fire()
		end
		if self._sig.AttributeChanged then
			self._sig.AttributeChanged:Fire(name)
		end
	end
end
function Methods:GetAttributes()
	return table.clone(self._attrs)
end
function Methods:AddPersistentPlayer(player)
	assert(self._class == "Model" and player._class == "Player")
end
function Methods:RemovePersistentPlayer() end
function Methods:GetJoinData()
	return {}
end
function Methods:GetAttribute(name)
	return self._attrs[name]
end
function Methods:GetAttributeChangedSignal(name)
	self._attrSig[name] = self._attrSig[name] or newSignal()
	return self._attrSig[name]
end
function Methods:GetPropertyChangedSignal(name)
	assert(self._info.props[name] ~= nil, "нет свойства " .. name)
	return signalOf(self, "p:" .. name)
end
function Methods:GetPivot()
	assert(self._class == "Model", "GetPivot не у модели")
	return self._props.PrimaryPart and self._props.PrimaryPart.CFrame or CFrame.identity
end
function Methods:PivotTo(cf)
	assert(self._class == "Model" and self.PrimaryPart, "PivotTo без PrimaryPart")
	Engine.moveModel(self, cf)
end
function Engine.moveModel(model, cf)
	local root = model._props.PrimaryPart
	local delta = cf * cframeOf(root):Inverse()
	for _, d in descendants(model, {}) do
		if d._info.chain.BasePart then
			d._props.CFrame = delta * cframeOf(d)
		end
	end
end
function Methods:SetNetworkOwner() end
function Methods:ApplyImpulseAtPosition() end
function Methods:ApplyImpulse(v)
	assert(typeof(v) == "Vector3" and v.X == v.X, "импульс")
end
function Methods:ApplyAngularImpulse(v)
	assert(typeof(v) == "Vector3")
end
function Methods:WorldToViewportPoint(pos)
	local v = self.CFrame:PointToObjectSpace(pos)
	local k = 540 / math.tan(math.rad(self.FieldOfView or 70) / 2) / math.max(0.01, -v.Z)
	return Vector3.new(960 + v.X * k, 540 - v.Y * k, -v.Z), v.Z < 0 and math.abs(v.X * k) < 960 and math.abs(v.Y * k) < 540
end
function Methods:ClearAllChildren()
	for _, d in self:GetChildren() do
		d:Destroy()
	end
end
function Methods:Kick(text)
	print("КИК:", text)
end
function Methods:GetNetworkPing()
	return 0.06
end
function Methods:MoveTo(pos)
	assert(typeof(pos) == "Vector3")
	self._goal = pos
end
function Methods:Move(dir)
	assert(typeof(dir) == "Vector3")
	self._goal = nil
	self._move = if dir.Magnitude > 1 then dir.Unit else dir
end
function Methods:SetStateEnabled(_state, _on: boolean) end
function Methods:ChangeState(_state) end
function Methods:Play()
	self._props.IsPlaying = true
	self._endAt = Engine.time + (if self.Name == "Music" then 90 else 1.5)
	count("звук")
	Engine.sounds[self] = true
end
function Methods:Stop()
	self._props.IsPlaying = false
end
function Methods:Pause()
	self._props.IsPlaying = false
end
function Methods:Resume()
	self:Play()
end
function Methods:Emit(n)
	assert(type(n) == "number")
	count("частицы")
end
function Methods:CaptureFocus()
	Engine.focused = self
	signalOf(self, "Focused"):Fire()
end
function Methods:ReleaseFocus()
	Engine.focused = nil
	signalOf(self, "FocusLost"):Fire(false)
end
Engine.sounds = {}

-- Сеть
local function checkArg(v, depth)
	if type(v) == "function" or type(v) == "thread" then
		error("через RemoteEvent нельзя передать " .. type(v))
	end
	if type(v) == "table" and not rawget(v, "_class") and depth < 4 then
		for _, sub in v do
			checkArg(sub, depth + 1)
		end
	end
end
local function deliver(sig, ...)
	local args = table.pack(...)
	for i = 1, args.n do
		checkArg(args[i], 0)
	end
	count("пакеты")
	task.delay(0.03, function()
		sig:Fire(table.unpack(args, 1, args.n))
	end)
end
function Methods:FireServer(...)
	deliver(signalOf(self, "OnServerEvent"), Engine.player, ...)
end
function Methods:FireClient(player, ...)
	assert(player._class == "Player", "FireClient не игроку")
	if player ~= Engine.player then
		return -- второй игрок ненастоящий: клиента у него нет
	end
	deliver(signalOf(self, "OnClientEvent"), ...)
end
function Methods:FireAllClients(...)
	deliver(signalOf(self, "OnClientEvent"), ...)
end

-- Лучи ------------------------------------------------------------------------------------------
local GRID = 8
local cells = {}
local staticParts = {}
Engine.tall = {}
local function boxOf(part)
	local cf, s = cframeOf(part), part.Size
	local x, y, z, r00, r01, r02, r10, r11, r12, r20, r21, r22 = cf:GetComponents()
	local hx, hy, hz = s.X / 2, s.Y / 2, s.Z / 2
	local ex = math.abs(r00) * hx + math.abs(r01) * hy + math.abs(r02) * hz
	local ey = math.abs(r10) * hx + math.abs(r11) * hy + math.abs(r12) * hz
	local ez = math.abs(r20) * hx + math.abs(r21) * hy + math.abs(r22) * hz
	return { part = part, x = x, y = y, z = z, r = { r00, r01, r02, r10, r11, r12, r20, r21, r22 }, h = { hx, hy, hz }, x1 = x - ex, x2 = x + ex, y1 = y - ey, y2 = y + ey, z1 = z - ez, z2 = z + ez, solid = part.CanCollide, query = part.CanQuery }
end
function Engine.indexPart(d)
	local b = boxOf(d)
	d._box = b
	table.insert(staticParts, b)
	if b.query then
		for i = b.x1 // GRID, b.x2 // GRID do
			for j = b.z1 // GRID, b.z2 // GRID do
				local key = i * 4096 + j
				cells[key] = cells[key] or {}
				table.insert(cells[key], b)
			end
		end
	end
end
function Engine.indexMap()
	table.clear(cells)
	table.clear(staticParts)
	Engine.nav = nil
	for _, hall in Engine.workspace._kids do
		local map = if hall._name == "Map" then hall elseif hall._name:find("^Hall") then hall:FindFirstChild("Map") else nil
		for _, d in if map then descendants(map, {}) else {} do
			if d._info.chain.BasePart and d._props.Anchored then
				Engine.indexPart(d)
			end
		end
	end
end
Engine.boxOf = boxOf
Engine.staticParts = staticParts

local function hitBox(b, ox, oy, oz, dx, dy, dz, best)
	local px, py, pz = ox - b.x, oy - b.y, oz - b.z
	local r, h = b.r, b.h
	local t0, t1, axis, sign = 0, best, 0, 1
	for i = 1, 3 do
		local a, bb, c = r[i], r[i + 3], r[i + 6]
		local o = px * a + py * bb + pz * c
		local d = dx * a + dy * bb + dz * c
		if math.abs(d) < 1e-9 then
			if math.abs(o) > h[i] then
				return nil
			end
		else
			local u, v = (-h[i] - o) / d, (h[i] - o) / d
			local s = -1
			if u > v then
				u, v = v, u
				s = 1
			end
			if u > t0 then
				t0, axis, sign = u, i, s
			end
			if v < t1 then
				t1 = v
			end
			if t0 > t1 then
				return nil
			end
		end
	end
	if axis == 0 then
		return nil -- начало внутри: движок такие попадания не считает
	end
	return t0, r[axis] * sign, r[axis + 3] * sign, r[axis + 6] * sign
end

local function raycast(origin, dir, params)
	count("лучи")
	assert(typeof(origin) == "Vector3" and typeof(dir) == "Vector3", "Raycast ждёт Vector3")
	assert(origin.X == origin.X and dir.X == dir.X, "NaN в луче")
	local ox, oy, oz, dx, dy, dz = origin.X, origin.Y, origin.Z, dir.X, dir.Y, dir.Z
	local best, nx, ny, nz, part = 1, 0, 0, 0, nil
	local include = params and params.FilterType == Enum.RaycastFilterType.Include
	local solidOnly = params and params.RespectCanCollide
	local seen = {}
	local function try(b)
		if seen[b] or not b.query or (solidOnly and not b.solid) then
			return
		end
		seen[b] = true
		local t, a, bb, c = hitBox(b, ox, oy, oz, dx, dy, dz, best)
		if t and t < best then
			best, nx, ny, nz, part = t, a, bb, c, b.part
		end
	end
	if include then
		for _, root in params.FilterDescendantsInstances do
			local list = descendants(root, {})
			table.insert(list, root)
			for _, d in list do
				if d._info.chain.BasePart then
					try(boxOf(d))
				end
			end
		end
	else
		local len = math.sqrt(dx * dx + dz * dz)
		local n = math.ceil(len / (GRID * 0.5)) + 1
		local last = nil
		for i = 0, n do
			local k = i / n
			local cx, cz = (ox + dx * k) // GRID, (oz + dz * k) // GRID
			local key = cx * 4096 + cz
			if key ~= last then
				last = key
				for a = -1, 1 do
					for c = -1, 1 do
						local list = cells[(cx + a) * 4096 + cz + c]
						if list then
							for _, b in list do
								try(b)
							end
						end
					end
				end
				if part and k > best + (GRID * 2) / math.max(len, 0.01) then
					break
				end
			end
		end
	end
	if not part then
		return nil
	end
	local pos = Vector3.new(ox + dx * best, oy + dy * best, oz + dz * best)
	return { Position = pos, Normal = Vector3.new(nx, ny, nz), Instance = part, Material = part.Material, Distance = best * dir.Magnitude }
end

-- Проходимость: сетка с несколькими уровнями пола ------------------------------------------------------
local STEP = 1
local function buildNav()
	local nav = { cells = {} }
	local solids, buckets = {}, {}
	for _, b in staticParts do
		if b.solid and b.y2 > -20 then
			table.insert(solids, b)
			for i = (b.x1 - 1) // 4, (b.x2 + 1) // 4 do
				for j = (b.z1 - 1) // 4, (b.z2 + 1) // 4 do
					local key = i * 4096 + j
					buckets[key] = buckets[key] or {}
					table.insert(buckets[key], b)
				end
			end
		end
	end
	local function covers(b, x, z, grow)
		local px, pz = x - b.x, z - b.z
		local r = b.r
		if math.abs(r[5]) > 0.99 then -- поворот только вокруг Y
			local lx, lz = px * r[1] + pz * r[7], px * r[3] + pz * r[9]
			return math.abs(lx) <= b.h[1] + grow and math.abs(lz) <= b.h[3] + grow
		end
		return x >= b.x1 - grow and x <= b.x2 + grow and z >= b.z1 - grow and z <= b.z2 + grow
	end
	function nav.levels(i, j)
		local key = i * 8192 + j
		local list = nav.cells[key]
		if list then
			return list
		end
		list = {}
		nav.cells[key] = list
		local x, z = i * STEP, j * STEP
		local near = buckets[(x // 4) * 4096 + z // 4] or {}
		for _, b in near do
			if covers(b, x, z, 0) then
				local top = b.y2
				local free = true
				for _, o in near do
					if o ~= b and o.y2 > top + 1.3 and o.y1 < top + 5.2 and covers(o, x, z, 0.75) then
						free = false
						break
					end
				end
				if free and not table.find(list, top) then
					-- ступенька выше перекрывает нижнюю
					table.insert(list, top)
				end
			end
		end
		table.sort(list)
		-- уровни ближе 1,3 стада считаем одним, остаётся верхний
		for k = #list - 1, 1, -1 do
			if list[k + 1] - list[k] < 1.3 then
				table.remove(list, k)
			end
		end
		return list
	end
	function nav.floor(x, y, z, up)
		local best, bestD = nil, math.huge
		for _, top in nav.levels(math.round(x / STEP), math.round(z / STEP)) do
			local d = top - y
			if d <= (up or 1.35) and d > -9 and math.abs(d) < bestD then
				best, bestD = top, math.abs(d)
			end
		end
		return best
	end
	return nav
end
function Engine.navigation()
	Engine.nav = Engine.nav or buildNav()
	return Engine.nav
end

local DIRS = { { 1, 0 }, { -1, 0 }, { 0, 1 }, { 0, -1 }, { 1, 1 }, { 1, -1 }, { -1, 1 }, { -1, -1 } }
function Engine.path(from, to)
	local nav = Engine.navigation()
	local si, sj = math.round(from.X / STEP), math.round(from.Z / STEP)
	local gi, gj = math.round(to.X / STEP), math.round(to.Z / STEP)
	local sy = nav.floor(from.X, from.Y - 3, from.Z, 3)
	local gy = nav.floor(to.X, to.Y - 1, to.Z, 3)
	if not sy or not gy then
		return nil, if sy then "цель вне пола" else "старт вне пола"
	end
	local function key(i, j, y)
		return i .. "," .. j .. "," .. math.floor(y * 2)
	end
	local open = { [0] = { { i = si, j = sj, y = sy, g = 0 } } }
	local bestG = { [key(si, sj, sy)] = 0 }
	local goalKey = key(gi, gj, gy)
	local f, steps = 0, 0
	while f < 900 do
		local bucket = open[f]
		if not bucket or #bucket == 0 then
			f += 1
			continue
		end
		local at = table.remove(bucket)
		local k = key(at.i, at.j, at.y)
		if bestG[k] < at.g then
			continue
		end
		steps += 1
		if k == goalKey then
			local out = {}
			while at do
				table.insert(out, 1, Vector3.new(at.i * STEP, at.y + 0.1, at.j * STEP))
				at = at.from
			end
			return out, steps
		end
		if steps > 60000 then
			return nil, "слишком долго"
		end
		for _, d in DIRS do
			local i, j = at.i + d[1], at.j + d[2]
			for _, y in nav.levels(i, j) do
				local dy = y - at.y
				if dy <= 1.35 and dy > -6 then
					if d[1] ~= 0 and d[2] ~= 0 and not (nav.floor((at.i + d[1]) * STEP, at.y, at.j * STEP) and nav.floor(at.i * STEP, at.y, (at.j + d[2]) * STEP)) then
						continue
					end
					local g = at.g + (if d[1] ~= 0 and d[2] ~= 0 then 1.41 else 1)
					local kk = key(i, j, y)
					if not bestG[kk] or g < bestG[kk] - 1e-3 then
						bestG[kk] = g
						local h = math.max(math.abs(i - gi), math.abs(j - gj))
						local b = math.floor(g + h)
						open[b] = open[b] or {}
						table.insert(open[b], { i = i, j = j, y = y, g = g, from = at })
						if b < f then
							f = b
						end
					end
				end
			end
		end
	end
	return nil, "нет пути"
end

-- Службы ---------------------------------------------------------------------------------------------
local game = make("DataModel")
game._name = "game"
Engine.game = game
game._props.JobId = ""
local services = {}
local function service(name)
	if not services[name] then
		local s = make(name)
		s.Parent = game
		if name == "UserGameSettings" then
			-- UserSettings():GetService("UserGameSettings").SavedQualityLevel.Value —
			-- оттуда игра узнаёт качество картинки и экономит тени на слабых машинах.
			-- SavedQualityLevel — перечисление (Enum.QualityLevel), а не дочерний объект,
			-- поэтому значение подвешиваем свойством: .Value игра читает с него сама.
			s._props.SavedQualityLevel = { Value = Engine.qualityLevel or 0 }
		end
		if name == "TextChatService" then
			-- окно и строка ввода есть в реальном TextChatService всегда; без них
			-- клиентское скрытие стандартного чата падало внутрь pcall
			for _, kind in { "ChatWindowConfiguration", "ChatInputBarConfiguration" } do
				local cfg = make(kind)
				cfg.Name = kind
				cfg.Parent = s
			end
		end
		if name == "ScriptContext" then
			-- игра вешает на ctx.Error свой репорт ошибок; без сигнала проверка
			-- «ctx.Error ~= nil» рвёт загрузку клиента, и тест молчит о настоящих падениях
			s._sig.Error = newSignal()
		end
		services[name] = s
	end
	return services[name]
end
function Methods:GetService(name)
	return service(name)
end
function Methods:IsStudio()
	return true
end
function Methods:BindToClose() end
local workspace = service("Workspace")
Engine.workspace = workspace
Engine.service = service
make("Terrain").Parent = workspace
local camera = make("Camera")
camera.Parent = workspace
workspace._props.CurrentCamera = camera
function Methods:GetServerTimeNow()
	return Engine.time + 1766480000
end
function Methods:Raycast(origin, dir, params)
	local get, set, call, at = calls_.get, calls_.set, calls_.call, os.clock()
	local hit = raycast(origin, dir, params)
	calls_.get, calls_.set, calls_.call = get, set, call -- поддельный луч сам читает мир, в счёт игры это не идёт
	calls_.ray += os.clock() - at
	return hit
end
function Methods:GetPartBoundsInBox(cf, size, params)
	local p = cf.Position
	local out = {}
	if size.Magnitude > 1.5 then -- место для дыры или опоры: рамка детали против рамки запроса, в осях запроса
		local h = size / 2
		local seen = {}
		local reach = size.Magnitude / 2
		for i = (p.X - reach) // GRID, (p.X + reach) // GRID do
			for j = (p.Z - reach) // GRID, (p.Z + reach) // GRID do
				for _, b in cells[i * 4096 + j] or {} do
					if not seen[b] and b.query and #out < (params and params.MaxParts and params.MaxParts > 0 and params.MaxParts or 1e9) then
						seen[b] = true
						local rel = cf:Inverse() * b.part.CFrame
						local r, u, l, s = rel.RightVector, rel.UpVector, rel.LookVector, b.part.Size / 2
						local at = rel.Position
						if
							math.abs(at.X) <= h.X + math.abs(r.X) * s.X + math.abs(u.X) * s.Y + math.abs(l.X) * s.Z
							and math.abs(at.Y) <= h.Y + math.abs(r.Y) * s.X + math.abs(u.Y) * s.Y + math.abs(l.Y) * s.Z
							and math.abs(at.Z) <= h.Z + math.abs(r.Z) * s.X + math.abs(u.Z) * s.Y + math.abs(l.Z) * s.Z
						then
							table.insert(out, b.part)
						end
					end
				end
			end
		end
		return out
	end
	for _, b in cells[(p.X // GRID) * 4096 + p.Z // GRID] or {} do
		if b.solid and p.X > b.x1 + 0.3 and p.X < b.x2 - 0.3 and p.Y > b.y1 + 0.3 and p.Y < b.y2 - 0.3 and p.Z > b.z1 + 0.3 and p.Z < b.z2 - 0.3 and math.abs(b.r[5]) > 0.99 and math.abs(b.r[1]) > 0.99 then
			table.insert(out, b.part)
		end
	end
	return out
end
function Methods:BulkMoveTo(parts, cfs)
	assert(#parts == #cfs)
	for i, p in parts do
		p.CFrame = cfs[i]
	end
	count("кадр деталей")
end
-- Players
function Methods:GetPlayers()
	return if Engine.player and Engine.player._parent then { Engine.player, table.unpack(Engine.guests or {}) } else {}
end
function Methods:GetPlayerByUserId(uid)
	return if Engine.player and Engine.player.UserId == uid then Engine.player else nil
end
function Methods:BanAsync() end
-- Физика столкновений, звук, интерфейс
function Methods:RegisterCollisionGroup() end
function Methods:CollisionGroupSetCollidable(a, b, on)
	assert(type(a) == "string" and type(b) == "string" and type(on) == "boolean")
end
function Methods:PreloadAsync(list)
	Engine.preloaded = #list
end
function Methods:SetCoreGuiEnabled() end
function Methods:SetCore() end
-- Облако: по умолчанию недоступно, как в новой копии плейса. Engine.cloud = true включает хранилище в памяти
Engine.stores = {}
local function deep(v)
	if type(v) ~= "table" then
		assert(type(v) == "string" or type(v) == "number" or type(v) == "boolean" or v == nil, "DataStore не хранит " .. type(v))
		return v
	end
	local out = {}
	for k, x in v do
		out[k] = deep(x)
	end
	return out
end
local function storage(name)
	local rows = Engine.stores[name] or {}
	Engine.stores[name] = rows
	return {
		GetAsync = function(_, key)
			return deep(rows[key])
		end,
		SetAsync = function(_, key, value)
			rows[key] = deep(value)
		end,
		UpdateAsync = function(_, key, fn)
			local new = fn(deep(rows[key]))
			if new == nil then
				return nil
			end
			rows[key] = deep(new)
			return deep(new)
		end,
		GetRangeAsync = function(_, _dir, count)
			local out = {}
			for key, value in rows do
				table.insert(out, { key = key, value = deep(value) })
			end
			return out
		end,
	}
end
function Methods:GetDataStore(name)
	if not Engine.cloud then
		error("нет доступа к DataStore")
	end
	return storage("ds:" .. name)
end
function Methods:GetSortedMap(name)
	if not Engine.cloud then
		error("нет доступа к MemoryStore")
	end
	return storage("ms:" .. name)
end
function Methods:GenerateGUID()
	Engine.guid = (Engine.guid or 0) + 1
	return "guid-" .. Engine.guid
end
-- Ввод
Engine.keys = {}
Engine.mouse = Vector2.new(0, 0)
function Methods:IsKeyDown(key)
	assert(typeof(key) == "EnumItem")
	return Engine.keys[key.Name] == true
end
function Methods:GetMouseDelta()
	return Engine.mouse
end
function Methods:GetFocusedTextBox()
	return Engine.focused
end
-- Кадр клиента
Engine.binds = {}
function Methods:BindToRenderStep(name, priority, fn)
	assert(type(priority) == "number")
	table.insert(Engine.binds, { priority = priority, fn = fn, name = name })
end
-- Анимация свойств: сразу проверяем цели
function Methods:Create(inst, info, goal)
	assert(kindOf(inst) == "Instance", "TweenService:Create без экземпляра")
	return {
		Play = function()
			for key, v in goal do
				if not inst._dead then
					inst[key] = v
				end
			end
		end,
		Cancel = function() end,
		Completed = newSignal(),
	}
end
-- Поиск пути
function Methods:CreatePath(agent)
	local path = { Status = Enum.PathStatus.NoPath }
	function path:ComputeAsync(a, b)
		count("пути")
		local list = Engine.path(a, b)
		task.wait(0.02)
		if list then
			path.Status = Enum.PathStatus.Success
			local out = {}
			for i, p in list do
				if i % 4 == 1 or i == #list then
					table.insert(out, { Position = p, Action = Enum.PathWaypointAction.Walk })
				end
			end
			path._list = out
		else
			count("путь не найден")
			path.Status = Enum.PathStatus.NoPath
		end
	end
	function path:GetWaypoints()
		return path._list
	end
	return path
end

-- Глобальные типы --------------------------------------------------------------------------------------
local Random = {}
Random.__index = Random
function Random.new(seed)
	return setmetatable({ s = (seed or math.random(1, 2 ^ 30)) % 2147483647 + 1 }, Random)
end
function Random:NextNumber(a, b)
	self.s = (self.s * 48271) % 2147483647
	local v = self.s / 2147483647
	return if a then a + (b - a) * v else v
end
function Random:NextInteger(a, b)
	return math.floor(self:NextNumber() * (b - a + 1)) + a
end
function Random:NextUnitVector()
	local v
	repeat
		v = Vector3.new(self:NextNumber(-1, 1), self:NextNumber(-1, 1), self:NextNumber(-1, 1))
	until v.Magnitude > 0.05
	return v.Unit
end

local function params()
	return { FilterType = Enum.RaycastFilterType.Exclude, FilterDescendantsInstances = {}, CollisionGroup = "Default", RespectCanCollide = false }
end

local function typeofMock(v)
	return kindOf(v)
end

-- Загрузка кода игры -------------------------------------------------------------------------------------
local function environment(side)
	local env = {
		game = game, workspace = workspace, task = task, typeof = typeofMock,
		Instance = { new = function(class, parent)
			local inst = make(class)
			if parent then
				inst.Parent = parent
			end
			return inst
		end },
		Vector3 = Vector3, Vector2 = Vector2, CFrame = CFrame, Color3 = Color3, Enum = Enum,
		UDim2 = roblox.UDim2, UDim = roblox.UDim, Font = roblox.Font,
		NumberSequence = roblox.NumberSequence, NumberSequenceKeypoint = roblox.NumberSequenceKeypoint,
		ColorSequence = roblox.ColorSequence, ColorSequenceKeypoint = roblox.ColorSequenceKeypoint,
		NumberRange = roblox.NumberRange, PhysicalProperties = roblox.PhysicalProperties,
		TweenInfo = { new = function(...)
			return { ... }
		end },
		RaycastParams = { new = params }, OverlapParams = { new = params }, Random = Random,
		DateTime = { now = function()
			return { FormatUniversalTime = function(_, f)
				return f
			end }
		end },
		os = { clock = function()
			return Engine.time
		end,
		-- Настоящие часы привязывают прогон к тому, когда его запустили: лоток
		-- аукциона и цены считаются как os.time() // HouseTime, и один и тот же
		-- сценарий утром и вечером ждёт уже другого набора лотов. Осевое время
		-- то же, что у workspace:GetServerTimeNow()
		time = function()
			return 1766480000 + math.floor(Engine.time)
		end, date = os.date },
		utf8 = setmetatable({ nfcnormalize = function(text)
			return text
		end }, { __index = utf8 }),
		warn = function(...)
			local text = table.concat({ ... }, " ")
			-- «... сорвался: Ragdoll:808: attempt …» — адрес (слово:число:) оставляем
			-- целиком, иначе разные места склеиваются в одну строку и баг не найти;
			-- цифры в самом тексте — в N, чтобы один и тот же бой не плодил десятки строк.
			local parts, pos = {}, 1
			while true do
				local a, b = text:find("[%w_]+:%d+:?", pos)
				if a == nil then
					break
				end
				table.insert(parts, (text:sub(pos, a - 1):gsub("[%d%.]+", "N")))
				table.insert(parts, text:sub(a, b))
				pos = b + 1
			end
			table.insert(parts, (text:sub(pos):gsub("[%d%.]+", "N")))
			local key = table.concat(parts)
			Engine.warnings[key] = (Engine.warnings[key] or 0) + 1
			if Engine.rawWarn and Engine.rawWarn[key] == nil then
				Engine.rawWarn[key] = debug.traceback(text, 2)
			end
			if Engine.verbose then
				print("  ⚠", text)
			end
		end,
		print = print,
		UserSettings = function()
			local out = {}
			function out:GetService(name: string)
				return service(name)
			end
			return out
		end,
		-- игра видит обёрнутые pcall: падения внутри них становятся видны
		pcall = function(fn, ...)
			-- четыре слота, а не два: pcall возвращает всё, что вернула функция,
			-- и обрезанные значения тихо поменяли бы поведение игры под прогоном
			local ok, a, b, c = pcall(fn, ...)
			if not ok then
				noteSuppressed(a)
			end
			return ok, a, b, c
		end,
		xpcall = function(fn, handler, ...)
			local ok, err = xpcall(fn, handler, ...)
			if not ok then
				noteSuppressed(err)
			end
			return ok, err
		end,
	}
	env.side = side
	return env
end

function Engine.loader(side, folders)
	-- folders: { Shared = путь, Server = путь } → модули, доступные этой стороне
	local env = environment(side)
	local loaded = {}
	local function moduleScript(dir, name, parent)
		local inst = make("ModuleScript")
		inst._name = name
		inst._file = dir .. "/" .. name .. ".luau"
		inst._source = fs.readFile(inst._file)
		inst._parent = parent
		return inst
	end
	local function runner(inst)
		if loaded[inst] ~= nil then
			return loaded[inst]
		end
		assert(inst and inst._file, "require не модуля")
		loaded[inst] = "…"
		local scope = table.clone(env)
		scope.script = inst
		scope.require = runner
		local chunk = luau.load(inst._source, { debugName = inst._name, environment = scope, injectGlobals = true, optimizationLevel = 1 })
		loaded[inst] = chunk()
		return loaded[inst]
	end
	function Engine.addModules(parent, dir)
		for _, file in fs.readDir(dir) do
			local name = file:match("^([%w]+)%.luau$")
			if name then
				table.insert(parent._kids, moduleScript(dir, name, parent))
			end
		end
	end
	return runner, function(parent, file)
		local inst = make("Script")
		inst._name = "Main"
		inst._file = file
		inst._source = fs.readFile(file)
		inst._parent = parent
		return task.spawn(runner, inst)
	end
end

-- Шаг мира --------------------------------------------------------------------------------------------------
local function moveHumans(dt)
	local list = {}
	for _, hall in workspace._kids do
		local folder = if hall._name:find("^Hall") then hall:FindFirstChild("Characters") else nil
		for _, char in if folder then folder._kids else {} do
			table.insert(list, char)
		end
	end
	if #list == 0 then
		return
	end
	local nav = Engine.navigation()
	for _, char in list do
		local hum = char:FindFirstChildOfClass("Humanoid")
		local root = char._props.PrimaryPart
		if hum and root then
			local cf = cframeOf(root)
			local pos = cf.Position
			local want = Vector3.new()
			if hum._goal then
				local d = hum._goal - pos
				local flat = Vector3.new(d.X, 0, d.Z)
				if flat.Magnitude > 0.4 then
					want = flat.Unit
				else
					hum._goal = nil
				end
			elseif hum._move then
				want = hum._move
			end
			hum._props.MoveDirection = want
			local speed = hum.WalkSpeed
			local step = want * math.min(speed * dt, 4)
			local nx, nz = pos.X + step.X, pos.Z + step.Z
			local floor = nav.floor(nx, pos.Y - 3, nz)
			if not floor then -- скользим вдоль стены
				floor = nav.floor(nx, pos.Y - 3, pos.Z)
				if floor then
					nz = pos.Z
				else
					floor = nav.floor(pos.X, pos.Y - 3, nz)
					if floor then
						nx = pos.X
					else
						nx, nz = pos.X, pos.Z
						floor = nav.floor(nx, pos.Y - 3, nz, 3) or (pos.Y - 3)
					end
				end
			end
			local ny = floor + 3
			if ny < pos.Y then
				ny = math.max(ny, pos.Y - 40 * dt)
			end
			local at = Vector3.new(nx, ny, nz)
			root._props.AssemblyLinearVelocity = Vector3.new((at.X - pos.X) / dt, 0, (at.Z - pos.Z) / dt)
			local turn = cf.Rotation
			local align = root:FindFirstChildOfClass("AlignOrientation")
			if align and align.Enabled then
				turn = align.CFrame.Rotation
			end
			Engine.moveModel(char, CFrame.new(at) * turn)
		end
	end
end

function Engine.step(dt)
	Engine.time += dt
	Engine.frame += 1
	pump()
	if Engine.input then
		Engine.input(dt)
	end
	for _, bind in Engine.binds do
		local ok, err = xpcall(bind.fn, function(e)
			return tostring(e) .. "\n" .. debug.traceback()
		end, dt)
		if not ok then
			report("кадр", err)
		end
	end
	local run = service("RunService")
	signalOf(run, "PreSimulation"):Fire(dt)
	moveHumans(dt)
	signalOf(run, "Heartbeat"):Fire(dt)
	for sound in Engine.sounds do
		if sound._dead then
			Engine.sounds[sound] = nil
		elseif Engine.time > sound._endAt and not (if sound.ClassName == "AudioTextToSpeech" then sound.Looping else sound.Looped) then
			sound._props.IsPlaying = false
			Engine.sounds[sound] = nil
			signalOf(sound, "Ended"):Fire()
		end
	end
end

function Engine.report(where, err)
	report(where, err)
end

Engine.task = task
Engine.kindOf = kindOf
Engine.make = make
return Engine
