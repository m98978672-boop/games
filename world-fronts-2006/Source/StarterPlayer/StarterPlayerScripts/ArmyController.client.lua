--!strict
-- World Fronts: 2006 — StarterPlayerScripts/ArmyController.client.lua
-- Панель армии (найм, обучение, приказы) и панель строительства.
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Config = require(ReplicatedStorage.Shared.Config)
local StateStore = require(script.Parent:WaitForChild("StateStore"))
local UIBuilder = require(script.Parent:WaitForChild("UIBuilder"))

local Theme = UIBuilder.Theme

-- ============================ ПАНЕЛЬ АРМИИ ============================
local armyPanel = UIBuilder.panel("ARMY", "army", UDim2.new(0, 440, 0, 420))
armyPanel.Position = UDim2.new(0, 112, 0, 66)
local armyBody = armyPanel:FindFirstChild("Body") :: Frame

local recruitLabel = UIBuilder.label(armyBody, "НАЙМ", UDim2.new(1, 0, 0, 18), UDim2.new(0, 0, 0, 0), 14)
recruitLabel.Font = Theme.fontBold
recruitLabel.TextColor3 = Theme.accent

local recruitScroller = UIBuilder.scroller(armyBody, "Recruit", UDim2.new(1, 0, 0, 150), UDim2.new(0, 0, 0, 20))

local unitCountLabel = UIBuilder.label(armyBody, "ВОЙСКА", UDim2.new(1, 0, 0, 18), UDim2.new(0, 0, 0, 176), 14)
unitCountLabel.Font = Theme.fontBold
unitCountLabel.TextColor3 = Theme.accent

local armyScroller = UIBuilder.scroller(armyBody, "Armies", UDim2.new(1, 0, 0, 170), UDim2.new(0, 0, 0, 196))

local armyHint = UIBuilder.label(armyBody, "Найм идёт на вашей территории. Приказ на атаку — из панели TERRITORY.",
	UDim2.new(1, 0, 0, 30), UDim2.new(0, 0, 1, -34), 11)
armyHint.TextColor3 = Theme.textDim
armyHint.TextWrapped = true

local function recruitTarget(): number?
	local me = StateStore.me()
	if me == nil or me.territories == nil or #me.territories == 0 then return nil end
	local selected = UIBuilder.selectedId
	if selected ~= nil then
		for _, tid in ipairs(me.territories) do
			if tid == selected then return selected end
		end
	end
	return me.territories[1]
end

local function buildRecruitRows()
	UIBuilder.clear(recruitScroller)
	for _, unitType in ipairs(Config.UNIT_ORDER) do
		local def = Config.UNITS[unitType]
		if def ~= nil then
			local row = Instance.new("Frame")
			row.BackgroundTransparency = 1
			row.Size = UDim2.new(1, -8, 0, 26)
			row.Parent = recruitScroller
			local lbl = UIBuilder.label(row, string.format("%s  %d¤  содержание %d", def.display, def.price, def.upkeep),
				UDim2.new(1, -120, 1, 0), UDim2.new(0, 0, 0, 0), 12)
			local btn = UIBuilder.button(row, "x1", UDim2.new(0, 40, 0, 22), UDim2.new(1, -104, 0, 2), function()
				local tid = recruitTarget()
				if tid == nil then
					UIBuilder.hint("Нет собственной территории для найма", true)
					return
				end
				UIBuilder.fire("RecruitRequest", unitType, 1, tid)
				UIBuilder.hint("Запрос на найм: " .. def.display)
			end)
			btn.TextSize = 12
			local btn5 = UIBuilder.button(row, "x5", UDim2.new(0, 40, 0, 22), UDim2.new(1, -60, 0, 2), function()
				local tid = recruitTarget()
				if tid == nil then
					UIBuilder.hint("Нет собственной территории для найма", true)
					return
				end
				UIBuilder.fire("RecruitRequest", unitType, 5, tid)
				UIBuilder.hint("Запрос на найм x5: " .. def.display)
			end)
			btn5.TextSize = 12
			if lbl.TextColor3 == nil then lbl.TextColor3 = Theme.text end
		end
	end
end

local function refreshArmies(snapshot: any)
	UIBuilder.clear(armyScroller)
	local me = snapshot ~= nil and snapshot.me or nil
	if me == nil or me.armies == nil then return end
	if #me.armies == 0 then
		local empty = UIBuilder.label(armyScroller, "Армии нет. Наймите войска выше.", UDim2.new(1, -8, 0, 20), UDim2.new(0, 0, 0, 0), 12)
		empty.TextColor3 = Theme.textDim
		return
	end
	for _, a in ipairs(me.armies) do
		local def = Config.UNITS[a.unitType]
		local row = Instance.new("Frame")
		row.BackgroundTransparency = 1
		row.Size = UDim2.new(1, -8, 0, 32)
		row.Parent = armyScroller
		local terr = StateStore.territory(a.locationId)
		local text = string.format("%s #%d x%d  L%d  HP %d  мор.%d  %s",
			def ~= nil and def.display or a.unitType, a.id, a.count, a.level, math.floor(a.health),
			math.floor(a.morale), terr ~= nil and terr.name or ("#" .. tostring(a.locationId)))
		local lbl = UIBuilder.label(row, text, UDim2.new(1, -140, 0, 16), UDim2.new(0, 0, 0, 0), 11)
		local status = UIBuilder.label(row, "Приказ: " .. tostring(a.order) .. (a.targetId ~= nil and (" -> #" .. tostring(a.targetId)) or ""),
			UDim2.new(1, -140, 0, 14), UDim2.new(0, 0, 0, 16), 10)
		status.TextColor3 = Theme.textDim
		UIBuilder.button(row, "Train", UDim2.new(0, 54, 0, 22), UDim2.new(1, -126, 0, 4), function()
			UIBuilder.fire("TrainRequest", a.id)
			UIBuilder.hint("Обучение армии #" .. tostring(a.id))
		end).TextSize = 11
		UIBuilder.button(row, "Cancel", UDim2.new(0, 58, 0, 22), UDim2.new(1, -70, 0, 4), function()
			UIBuilder.fire("CancelOrder", a.id)
			UIBuilder.hint("Отмена приказа #" .. tostring(a.id))
		end).TextSize = 11
	end
end

buildRecruitRows()

-- ============================ ПАНЕЛЬ СТРОИТЕЛЬСТВА ============================
local buildPanel = UIBuilder.panel("CONSTRUCTION", "build", UDim2.new(0, 440, 0, 420))
buildPanel.Position = UDim2.new(0, 112, 0, 66)
local buildBody = buildPanel:FindFirstChild("Body") :: Frame
local buildTargetLabel = UIBuilder.label(buildBody, "Территория: выберите на карте", UDim2.new(1, 0, 0, 18), UDim2.new(0, 0, 0, 0), 13)
buildTargetLabel.TextColor3 = Theme.accent
local buildScroller = UIBuilder.scroller(buildBody, "Buildings", UDim2.new(1, 0, 1, -50), UDim2.new(0, 0, 0, 22))
local buildHint = UIBuilder.label(buildBody, "Строительство оплачивается сразу и занимает несколько тиков.",
	UDim2.new(1, 0, 0, 24), UDim2.new(0, 0, 1, -26), 11)
buildHint.TextColor3 = Theme.textDim

local function costText(cost: { [string]: number }): string
	local parts = {}
	for _, key in ipairs(Config.RESOURCES) do
		local v = cost[key]
		if v ~= nil and v > 0 then table.insert(parts, tostring(v) .. " " .. key) end
	end
	table.sort(parts)
	return table.concat(parts, ", ")
end

local function refreshBuild()
	local id = UIBuilder.selectedId
	local me = StateStore.me()
	local owned = false
	if id ~= nil and me ~= nil then
		for _, tid in ipairs(me.territories or {}) do
			if tid == id then owned = true end
		end
	end
	local terr = id ~= nil and StateStore.territory(id) or nil
	if terr == nil then
		buildTargetLabel.Text = "Территория: выберите на карте"
	else
		buildTargetLabel.Text = string.format("Территория: %s (%s)", terr.name, owned and "ваша" or "не ваша")
		buildTargetLabel.TextColor3 = owned and Theme.good or Theme.textDim
	end
	UIBuilder.clear(buildScroller)
	for buildingId, def in pairs(Config.BUILDINGS) do
		local row = Instance.new("Frame")
		row.BackgroundTransparency = 1
		row.Size = UDim2.new(1, -8, 0, 30)
		row.Parent = buildScroller
		local requirements = def.requires ~= nil and (" · требует " .. tostring(def.requires)) or ""
		local lbl = UIBuilder.label(row, string.format("%s — %s%s", def.display, costText(def.cost), requirements),
			UDim2.new(1, -70, 0, 16), UDim2.new(0, 0, 0, 0), 11)
		local sub = UIBuilder.label(row, string.format("%s · %d тик. · %d Gold/тик · макс L%d", def.desc or "", def.buildTime, def.upkeep, def.maxLevel),
			UDim2.new(1, -70, 0, 13), UDim2.new(0, 0, 0, 16), 10)
		sub.TextColor3 = Theme.textDim
		local btn = UIBuilder.button(row, "Build", UDim2.new(0, 58, 0, 24), UDim2.new(1, -62, 0, 3), function()
			local targetId = UIBuilder.selectedId
			if targetId == nil then
				UIBuilder.hint("Сначала выберите территорию", true)
				return
			end
			UIBuilder.fire("BuildRequest", targetId, buildingId)
			UIBuilder.hint("Запрос строительства: " .. def.display)
		end)
		btn.TextSize = 11
		btn.TextColor3 = owned and Theme.text or Theme.textDim
		if lbl.TextColor3 == nil then lbl.TextColor3 = Theme.text end
	end
end

UIBuilder.onSelect(function()
	refreshBuild()
end)

StateStore.subscribe(function(snapshot)
	refreshArmies(snapshot)
	refreshBuild()
end)

return nil
