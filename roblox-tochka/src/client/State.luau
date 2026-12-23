-- Общее состояние клиента: кто я, что в руках, куда смотрю, какие окна открыты.
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Shared = ReplicatedStorage:WaitForChild("Shared")
local Config = require(Shared.Config)
local Signal = require(Shared.Signal)

local State = {
	player = Players.LocalPlayer,
	match = ReplicatedStorage:WaitForChild("Match"),
	roster = ReplicatedStorage:WaitForChild("Roster"),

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
		cross = true,
		marks = true,
		bob = true,
		graphics = "auto",
		lang = "", -- пусто — игрок ещё не выбирал
	},

	Spawned = Signal.new(),
	Died = Signal.new(),
	Armed = Signal.new(), -- сменилось оружие
	Ammo = Signal.new(),
	Settings = Signal.new(),
	Menu = Signal.new(),
}

function State.now(): number
	return workspace:GetServerTimeNow()
end

function State.current(): string
	return State.match:GetAttribute("Phase") or "Lobby"
end

function State.card(): any
	for _, card in State.roster:GetChildren() do
		if card:GetAttribute("UserId") == State.player.UserId then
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
