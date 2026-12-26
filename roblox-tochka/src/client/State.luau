-- Общее состояние клиента: кто я, что в руках, куда смотрю, какие окна открыты.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Signal = require(Shared.Signal)

local State = {
	player = Players.LocalPlayer,
	-- Матчей на сервере несколько. match — своя копия атрибутов того зала, где воюет игрок: на неё можно
	-- подписаться один раз. roster — карточки бойцов этого же зала
	match = Instance.new("Folder"),
	roster = Instance.new("Folder") :: Instance,
	lobby = ReplicatedStorage:WaitForChild("Lobby"),

	char = nil :: any,
	hum = nil :: any,
	root = nil :: any,
	alive = false,
	spectating = nil :: any, -- чьими глазами смотрим после гибели

	slot = 2,
	slots = {} :: { any },
	item = nil :: any, -- { id, mag, reserve, optic }
	weapon = nil :: any, -- описание из Weapons
	optic = nil :: any, -- включённый прицел или nil
	money = 0,
	vest = nil :: any,
	bandages = 0,
	refund = nil :: any, -- { id, price }: что можно вернуть в магазин

	yaw = 0,
	pitch = 0,
	eye = Vector3.zero,
	look = Vector3.new(0, 0, -1),
	aim = false,
	crouch = false,
	sprint = false,
	slow = false,
	prone = false,
	lean = 0,
	leanK = 0,
	bipod = false, -- ствол стоит на сошках
	bipodK = 0,
	mount = nil :: any, -- где стоит оружие на сошках: { foot, hinge, yaw, pitch }, точки в мире
	hinge = Vector3.new(0.4, -0.6, -2.7), -- где шарнир сошек относительно глаз, пишет ViewModel
	tall = 0.72, -- на сколько шарнир выше пола, когда ноги стоят
	legs = false, -- сошки разложены
	legsK = 0,
	restable = false, -- перед бойцом есть куда их поставить
	breath = false, -- задержал дыхание в прицеле
	winded = 0, -- отдышка после задержки, 0…1
	load = 0, -- вес снаряжения, кг
	aimK = 0,
	crouchK = 0,
	downK = 0,
	sprintK = 0,
	speed = 0,
	air = false,
	phase = 0,
	heat = 0,
	stamina = 1,
	fatigue = 0,
	spent = false,

	pilot = false, -- летит FPV-дрон: ходьба и оружие отключены
	menu = true, -- открыто лобби
	free = false, -- на экране кнопки: курсор отпущен
	buy = false,
	chat = false, -- панель быстрого чата
	typing = false,

	settings = {
		sens = Config.Camera.Sensitivity,
		fov = Config.Camera.Fov,
		volume = 1,
		edge = Config.Camera.EdgeDarkness,
		fluids = true,
		assist = true, -- подсказки о помощи: «перевязать», «позвать на помощь», «к вам идёт медик»
		cross = true,
		marks = true,
		bob = true,
		touch = 1, -- размер кнопок на телефоне
		smooth = true, -- на низких кадрах мышь ведёт взгляд плавно, см. Cam.mouse
		graphics = "auto",
		lang = "", -- пусто — игрок ещё не выбирал
		fiction = false, -- прочитал, что всё в игре вымысел
		tutor = false, -- уже спрашивали, нужно ли обучение: второй раз не спросим
	},

	Spawned = Signal.new(),
	Died = Signal.new(),
	Armed = Signal.new(), -- сменилось оружие
	Ammo = Signal.new(),
	Settings = Signal.new(),
	Menu = Signal.new(),
	Hall = Signal.new(), -- вошёл в матч или вышел из него
}
State.match:SetAttribute("Phase", "Lobby")

local room: Instance? = nil
local nowhere = Instance.new("Folder")
local empty = State.roster
local links: { RBXScriptConnection } = {}

-- Папка своего зала: Characters, Drops, Drones. Вне матча — пустая
local folders: { [string]: Instance } = {} -- спрашивают десятки раз за кадр, поэтому найденное помним
function State.at(name: string): Instance
	if not room then
		return nowhere
	end
	local known = folders[name]
	if not known or known.Parent ~= room then
		known = room:FindFirstChild(name) :: Instance
		folders[name] = known
	end
	return known or nowhere
end

function State.map(): Model?
	return if room then room:FindFirstChild("Map") :: Model? else nil
end

function State.hall(): number
	return State.player:GetAttribute("Hall") or 0
end

local function follow()
	local n = State.hall()
	for _, link in links do
		link:Disconnect()
	end
	table.clear(links)
	if n == 0 then
		room, State.roster = nil, empty
		State.match:SetAttribute("EndsAt", 0)
		State.match:SetAttribute("Map", "")
		State.match:SetAttribute("Phase", "Lobby")
		State.Hall:Fire()
		return
	end
	local folder = ReplicatedStorage:WaitForChild("Hall" .. n)
	local real = folder:WaitForChild("Match")
	State.roster = folder:WaitForChild("Roster")
	room = workspace:WaitForChild("Hall" .. n)
	if State.hall() ~= n then
		return -- пока ждали, игрок уже ушёл
	end
	local function copy(name: string)
		State.match:SetAttribute(name, real:GetAttribute(name))
	end
	table.insert(links, real.AttributeChanged:Connect(copy))
	for name in real:GetAttributes() do
		if name ~= "Phase" then
			copy(name)
		end
	end
	State.Hall:Fire()
	copy("Phase") -- последней: на неё подписаны, а остальное к этому времени уже верно
end

function State.start()
	State.player:GetAttributeChangedSignal("Hall"):Connect(follow)
	if State.hall() ~= 0 then
		task.spawn(follow)
	end
end

function State.now(): number
	return workspace:GetServerTimeNow()
end

function State.current(): string
	return State.match:GetAttribute("Phase") or "Lobby"
end

local mine: Instance? = nil
function State.card(): any
	if mine and mine.Parent == State.roster then
		return mine
	end
	mine = nil
	for _, card in State.roster:GetChildren() do
		if card:GetAttribute("UserId") == State.player.UserId then
			mine = card
			return card
		end
	end
	return nil
end

function State.team(): string?
	local card = State.card()
	local team = card and card:GetAttribute("Team")
	return if team == "T" or team == "G" then team else nil
end

-- Мышь и клавиши заняты окном
function State.blocked(): boolean
	return State.menu or State.buy or State.typing or State.free
end

function State.attr(name: string): number
	local v = State.char and State.char:GetAttribute(name)
	return if type(v) == "number" then v else 0
end

return State
