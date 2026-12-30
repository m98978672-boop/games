--!strict
-- World Fronts: 2006 — StarterPlayerScripts/DiplomacyController.client.lua
-- Дипломатия: отношения, союз/война/мир, передача ресурсов и подкреплений.
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Config = require(ReplicatedStorage.Shared.Config)
local StateStore = require(script.Parent:WaitForChild("StateStore"))
local UIBuilder = require(script.Parent:WaitForChild("UIBuilder"))

local Theme = UIBuilder.Theme

local panel = UIBuilder.panel("DIPLOMACY", "diplo", UDim2.new(0, 470, 0, 440))
panel.Position = UDim2.new(0, 112, 0, 66)
local body = panel:FindFirstChild("Body") :: Frame

local status = UIBuilder.label(body, "", UDim2.new(1, 0, 0, 18), UDim2.new(0, 0, 0, 0), 12)
status.TextColor3 = Theme.textDim

local scroller = UIBuilder.scroller(body, "Nations", UDim2.new(1, 0, 1, -100), UDim2.new(0, 0, 0, 20))

local hint = UIBuilder.label(body, "Передача: выберите государство и нажмите соответствующую кнопку.",
	UDim2.new(1, 0, 0, 24), UDim2.new(0, 0, 1, -72), 11)
hint.TextColor3 = Theme.textDim
hint.TextWrapped = true

local selectedNationId: number? = nil

local RELATION_COLORS: { [string]: Color3 } = {
	Allied = Theme.good,
	Friendly = Color3.fromRGB(150, 190, 130),
	Neutral = Theme.text,
	Suspicious = Theme.warn,
	Hostile = Color3.fromRGB(200, 150, 90),
	AtWar = Theme.bad,
}

local function relationOf(me: any, id: number): string
	if me ~= nil and me.relations ~= nil and me.relations[id] ~= nil then
		return tostring(me.relations[id])
	end
	return "Neutral"
end

local function sendResourcesTo(targetId: number)
	local me = StateStore.me()
	if me == nil then return end
	-- Отправляем фиксированный пакет 100 Gold / 50 Food (клиент не задаёт произвольные суммы)
	UIBuilder.fire("SendResources", targetId, { Gold = 100, Food = 50 })
end

local function sendArmyTo(targetId: number)
	local me = StateStore.me()
	if me == nil or me.armies == nil or #me.armies == 0 or me.territories == nil or #me.territories == 0 then
		UIBuilder.hint("Нет армии или территории для отправки", true)
		return
	end
	UIBuilder.fire("SendReinforcements", targetId, me.armies[1].id, me.territories[1])
end

local function render(snapshot: any)
	if snapshot == nil then return end
	local me = snapshot.me
	UIBuilder.clear(scroller)
	if me == nil then
		status.Text = "Ожидание данных государства..."
		return
	end
	status.Text = string.format("Репутация: %d · Союзов: %d", me.reputation or 0, #(me.alliances or {}))
	for _, nation in ipairs(snapshot.nations or {}) do
		if nation.id ~= me.id then
			local rel = relationOf(snapshot.me, nation.id)
			local row = Instance.new("Frame")
			row.BackgroundColor3 = Theme.panelAlt
			row.BorderSizePixel = 1
			row.BorderColor3 = Theme.border
			row.Size = UDim2.new(1, -8, 0, 46)
			row.Parent = scroller

			local swatch = Instance.new("Frame")
			swatch.Size = UDim2.new(0, 8, 1, 0)
			swatch.BackgroundColor3 = nation.color or Theme.border
			swatch.BorderSizePixel = 0
			swatch.Parent = row

			local name = UIBuilder.label(row, string.format("%s (%s)%s", nation.name, rel,
				nation.aiControlled and " [AI]" or ""), UDim2.new(1, -180, 0, 18), UDim2.new(0, 14, 0, 2), 12)
			name.TextColor3 = RELATION_COLORS[rel] or Theme.text
			name.Font = Theme.fontBold

			local info = UIBuilder.label(row, string.format("Территории: %d · Армия: %d · Влияние: %d",
				nation.territoryCount or 0, nation.armyCount or 0, nation.influence or 0),
				UDim2.new(1, -180, 0, 14), UDim2.new(0, 14, 0, 20), 10)
			info.TextColor3 = Theme.textDim

			local actions: { { text: string, action: string } } = {
				{ text = "Союз", action = "ProposeAlliance" },
				{ text = "Война", action = "DeclareWar" },
				{ text = "Мир", action = "ProposePeace" },
			}
			for i, entry in ipairs(actions) do
				UIBuilder.button(row, entry.text, UDim2.new(0, 46, 0, 16), UDim2.new(1, -196 + (i - 1) * 48, 0, 4), function()
					UIBuilder.fire("DiplomacyRequest", entry.action, nation.id, {})
					UIBuilder.hint(entry.action .. " -> " .. nation.name)
				end).TextSize = 10
			end
			UIBuilder.button(row, "Ресурсы", UDim2.new(0, 60, 0, 16), UDim2.new(1, -100, 0, 26), function()
				selectedNationId = nation.id
				sendResourcesTo(nation.id)
				UIBuilder.hint("Отправлены ресурсы: " .. nation.name)
			end).TextSize = 10
			UIBuilder.button(row, "Войска", UDim2.new(0, 52, 0, 16), UDim2.new(1, -40, 0, 26), function()
				sendArmyTo(nation.id)
				UIBuilder.hint("Отправлены подкрепления: " .. nation.name)
			end).TextSize = 10
		end
	end
end

StateStore.subscribe(render)

return nil
