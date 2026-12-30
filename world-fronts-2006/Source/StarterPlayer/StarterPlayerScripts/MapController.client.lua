--!strict
-- World Fronts: 2006 — StarterPlayerScripts/MapController.client.lua
-- Визуализация карты на клиенте: кольцо выбора, маршрут, метки осады, цвета владельцев.
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local Workspace = game:GetService("Workspace")

local StateStore = require(script.Parent:WaitForChild("StateStore"))
local UIBuilder = require(script.Parent:WaitForChild("UIBuilder"))
local RtsCamera = require(script.Parent:WaitForChild("RtsCamera"))

local player = Players.LocalPlayer
local effectsFolder = Workspace:FindFirstChild("Effects")
if effectsFolder == nil then
	effectsFolder = Instance.new("Folder")
	effectsFolder.Name = "Effects"
	effectsFolder.Parent = Workspace
end

local selectionRing = Instance.new("Part")
selectionRing.Name = "SelectionRing"
selectionRing.Shape = Enum.PartType.Cylinder
selectionRing.Size = Vector3.new(1, 46, 46)
selectionRing.Color = Color3.fromRGB(230, 240, 180)
selectionRing.Material = Enum.Material.Neon
selectionRing.Transparency = 0.5
selectionRing.Anchored = true
selectionRing.CanCollide = false
selectionRing.CanQuery = false
selectionRing.CanTouch = false
selectionRing.Visible = false
selectionRing.Parent = effectsFolder

local routePart = Instance.new("Part")
routePart.Name = "RoutePreview"
routePart.Size = Vector3.new(2, 0.4, 2)
routePart.Anchored = true
routePart.CanCollide = false
routePart.CanQuery = false
routePart.Material = Enum.Material.Neon
routePart.Color = Color3.fromRGB(220, 200, 120)
routePart.Transparency = 0.4
routePart.Visible = false
routePart.Parent = effectsFolder

local siegeMarkers: { [number]: Part } = {}

local function territoryPosition(id: number): Vector3?
	local world = Workspace:FindFirstChild("World")
	if world == nil then return nil end
	local terrFolder = world:FindFirstChild("Territories")
	if terrFolder == nil then return nil end
	local part = terrFolder:FindFirstChild("Territory_" .. tostring(id))
	if part ~= nil and part:IsA("BasePart") then
		return part.Position
	end
	return nil
end

local function updateSelectionRing()
	local id = UIBuilder.selectedId
	if id == nil then
		selectionRing.Visible = false
		routePart.Visible = false
		return
	end
	local pos = territoryPosition(id)
	if pos == nil then
		selectionRing.Visible = false
		return
	end
	selectionRing.Visible = true
	selectionRing.CFrame = CFrame.new(pos + Vector3.new(0, 1.6, 0)) * CFrame.Angles(0, 0, math.rad(90))
	-- Маршрут от армии игрока (если она уже на этой территории — маршрут скрыт)
	routePart.Visible = false
	local me = StateStore.me()
	if me ~= nil and me.armies ~= nil then
		for _, a in ipairs(me.armies) do
			if a.locationId ~= id then
				local from = territoryPosition(a.locationId)
				if from ~= nil then
					local mid = (from + pos) / 2
					local len = (pos - from).Magnitude
					routePart.Visible = true
					routePart.Size = Vector3.new(2, 0.4, len)
					routePart.CFrame = CFrame.lookAt(mid + Vector3.new(0, 2.4, 0), pos + Vector3.new(0, 2.4, 0))
					break
				end
			end
		end
	end
end

local function nationColor(snapshot: any, ownerId: number?): Color3?
	if ownerId == nil or snapshot == nil or snapshot.nations == nil then return nil end
	for _, n in ipairs(snapshot.nations) do
		if n.id == ownerId then
			return n.color
		end
	end
	return nil
end

local function updateOwnership(snapshot: any)
	if snapshot == nil or snapshot.territories == nil then return end
	local world = Workspace:FindFirstChild("World")
	if world == nil then return end
	local terrFolder = world:FindFirstChild("Territories")
	if terrFolder == nil then return end
	for _, t in ipairs(snapshot.territories) do
		local part = terrFolder:FindFirstChild("Territory_" .. tostring(t.id))
		if part ~= nil and part:IsA("BasePart") then
			local color = nationColor(snapshot, t.ownerId)
			if color ~= nil then
				part.Color = color
			end
		end
	end
end

local function updateSiegeMarkers(snapshot: any)
	if snapshot == nil or snapshot.territories == nil then return end
	for _, t in ipairs(snapshot.territories) do
		local marker = siegeMarkers[t.id]
		if t.status == "Besieged" then
			if marker == nil then
				marker = Instance.new("Part")
				marker.Name = "Siege_" .. tostring(t.id)
				marker.Shape = Enum.PartType.Ball
				marker.Size = Vector3.new(6, 6, 6)
				marker.Color = Color3.fromRGB(220, 90, 70)
				marker.Material = Enum.Material.Neon
				marker.Anchored = true
				marker.CanCollide = false
				marker.CanQuery = false
				marker.Parent = effectsFolder
				siegeMarkers[t.id] = marker
			end
			local pos = territoryPosition(t.id)
			if pos ~= nil then
				marker.Position = pos + Vector3.new(0, 18, 0)
			end
		elseif marker ~= nil then
			marker:Destroy()
			siegeMarkers[t.id] = nil
		end
	end
end

UIBuilder.onSelect(function(id)
	updateSelectionRing()
	if id ~= nil then
		local pos = territoryPosition(id)
		if pos ~= nil and UIBuilder.focusSelected then
			RtsCamera.focusOn(pos)
		end
	end
end)

StateStore.subscribe(function(snapshot)
	updateOwnership(snapshot)
	updateSiegeMarkers(snapshot)
	updateSelectionRing()
end)

RunService.RenderStepped:Connect(function()
	if selectionRing.Visible then
		local t = os.clock()
		selectionRing.Transparency = 0.42 + math.sin(t * 2) * 0.08
	end
end)

-- Первичный фокус камеры на столице игрока
local centered = false
StateStore.subscribe(function(snapshot)
	if centered or snapshot == nil or snapshot.me == nil then return end
	local me = snapshot.me
	if me.territories == nil or #me.territories == 0 then return end
	local pos = territoryPosition(me.territories[1])
	if pos == nil then return end
	centered = true
	RtsCamera.focusOn(pos, 240)
end)

return nil
