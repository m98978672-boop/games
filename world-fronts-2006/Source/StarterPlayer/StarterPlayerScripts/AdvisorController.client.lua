--!strict
-- World Fronts: 2006 — StarterPlayerScripts/AdvisorController.client.lua
-- AI Advisor: сравнение вариантов, объяснение, стратегический совет. Решение принимает игрок.
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local StateStore = require(script.Parent:WaitForChild("StateStore"))
local UIBuilder = require(script.Parent:WaitForChild("UIBuilder"))

local Theme = UIBuilder.Theme

local panel = UIBuilder.panel("AI ADVISOR", "advisor", UDim2.new(0, 470, 0, 430))
panel.Position = UDim2.new(0, 112, 0, 66)
local body = panel:FindFirstChild("Body") :: Frame

local adviceLabel = UIBuilder.label(body, "Advisor ещё не получал данных.", UDim2.new(1, 0, 0, 60), UDim2.new(0, 0, 0, 0), 12)
adviceLabel.TextWrapped = true
adviceLabel.TextYAlignment = Enum.TextYAlignment.Top
adviceLabel.TextColor3 = Theme.text

local buttonRow = Instance.new("Frame")
buttonRow.BackgroundTransparency = 1
buttonRow.Size = UDim2.new(1, 0, 0, 28)
buttonRow.Position = UDim2.new(0, 0, 0, 64)
buttonRow.Parent = body

UIBuilder.button(buttonRow, "Стратегический совет", UDim2.new(0, 160, 0, 24), UDim2.new(0, 0, 0, 0), function()
	UIBuilder.fire("AdvisorRequest")
	UIBuilder.hint("Запрос совета отправлен")
end)
UIBuilder.button(buttonRow, "Совет по предложению", UDim2.new(0, 170, 0, 24), UDim2.new(0, 168, 0, 0), function()
	local me = StateStore.me()
	if me == nil or me.proposals == nil or #me.proposals == 0 then
		UIBuilder.hint("Нет активных предложений", true)
		return
	end
	UIBuilder.fire("AdvisorRequest", me.proposals[1].id)
	UIBuilder.hint("Запрос по предложению отправлен")
end)

local responseLabel = UIBuilder.label(body, "", UDim2.new(1, 0, 1, -104), UDim2.new(0, 0, 0, 98), 12)
responseLabel.TextWrapped = true
responseLabel.TextYAlignment = Enum.TextYAlignment.Top
responseLabel.TextColor3 = Theme.accent

-- Оценка государства (сервер присылает готовое объяснение + рекомендации по предложениям)
local function render(snapshot: any)
	local me = snapshot ~= nil and snapshot.me or nil
	if me == nil then return end
	local advice = me.advice or "Совет недоступен."
	adviceLabel.Text = "Стратегическая оценка:\n" .. tostring(advice)
	local proposals = me.proposals or {}
	if #proposals == 0 then
		responseLabel.Text = "Активных предложений нет. Advisor сравнивает варианты, когда появляется решение."
		return
	end
	local lines = {}
	for _, p in ipairs(proposals) do
		local rec = p.aiRecommendation
		if rec ~= nil then
			table.insert(lines, string.format("• %s — вариант %d: %s", tostring(p.title), rec.choiceIndex or 0, tostring(rec.explanation or "")))
			if rec.scores ~= nil and #rec.scores >= 2 then
				local parts = {}
				for i, sc in ipairs(rec.scores) do
					table.insert(parts, string.format("v%d=%d", i, math.floor(sc)))
				end
				table.insert(lines, "   Сравнение: " .. table.concat(parts, "  "))
			end
		end
	end
	responseLabel.Text = table.concat(lines, "\n")
end

StateStore.subscribe(render)

local remotes = ReplicatedStorage:WaitForChild("Remotes", 30)
if remotes ~= nil then
	local advisorResponse = remotes:WaitForChild("AdvisorResponse", 30)
	if advisorResponse ~= nil and advisorResponse:IsA("RemoteEvent") then
		advisorResponse.OnClientEvent:Connect(function(payload: any)
			if type(payload) == "table" and payload.text ~= nil then
				responseLabel.Text = tostring(payload.text)
				UIBuilder.hint("Совет получен")
			end
		end)
	end
end

return nil
