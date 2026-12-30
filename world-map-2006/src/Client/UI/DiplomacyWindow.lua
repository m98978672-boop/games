-- Окно дипломатии (этап 7, раздел 14): список стран, отношения и договоры,
-- кнопки предложений: союз, мир на 10 ходов, торговый договор, покупка еды
-- за деньги, разрыв действующих договоров. Входящие предложения приходят
-- тем же окном, что обычные (ShowProposal с флагом diplo).

local Shared = game:GetService("ReplicatedStorage"):WaitForChild("Shared")
local Config = require(Shared:WaitForChild("Config"))

local Style = require("./Style")

local DiplomacyWindow = {}
DiplomacyWindow.__index = DiplomacyWindow

local function relationKey(a: number, b: number): string
	if a < b then
		return tostring(a) .. "-" .. tostring(b)
	end
	return tostring(b) .. "-" .. tostring(a)
end

function DiplomacyWindow.new(
	playerGui: PlayerGui,
	onOffer: (number, string, string, number, string, number) -> (),
	onBreak: (number, string) -> ()
)
	local self = setmetatable({}, DiplomacyWindow)
	local gui = playerGui:FindFirstChild("WorldMap2006Gui")
	assert(gui, "DiplomacyWindow требует ScreenGui WorldMap2006Gui (создаётся TopBar)")
	local panel, content = Style.makeWindow(gui, "Дипломатия и торговля", UDim2.new(0, 560, 0, 400), function()
		self:hide()
	end)
	panel.AnchorPoint = Vector2.new(0.5, 0.5)
	panel.Position = UDim2.new(0.5, 0, 0.5, 0)
	local sizeConstraint = Instance.new("UISizeConstraint")
	sizeConstraint.MinSize = Vector2.new(360, 260)
	sizeConstraint.MaxSize = Vector2.new(700, 520)
	sizeConstraint.Parent = panel
	self.panel = panel
	self.onOffer = onOffer
	self.onBreak = onBreak
	self.myCountryId = 0

	self.hint = Style.makeLabel(
		content,
		"Союз: мир между вами и проход по союзным землям. Торговый договор: монеты каждый месяц.",
		UDim2.new(1, 0, 0, 30),
		false,
		12
	)

	local scroll = Instance.new("ScrollingFrame")
	scroll.Name = "DiploScroll"
	scroll.Size = UDim2.new(1, 0, 1, -34)
	scroll.Position = UDim2.new(0, 0, 0, 32)
	scroll.BackgroundColor3 = BrickColor.new("White").Color
	scroll.BorderSizePixel = 2
	scroll.BorderColor3 = BrickColor.new("Black").Color
	scroll.AutomaticCanvasSize = Enum.AutomaticSize.Y
	scroll.CanvasSize = UDim2.new(0, 0, 0, 0)
	scroll.ScrollBarThickness = 10
	scroll.Parent = content
	self.scroll = scroll

	panel.Visible = false
	return self
end

function DiplomacyWindow:refresh(gameState: any, myCountryId: number)
	self.myCountryId = myCountryId
	for _, child in ipairs(self.scroll:GetChildren()) do
		if child:IsA("Frame") or child:IsA("TextLabel") or child:IsA("TextButton") then
			child:Destroy()
		end
	end
	if gameState == nil or myCountryId == 0 then
		return
	end
	local others: { any } = {}
	for id, country in pairs(gameState.countries) do
		if country.alive and id ~= myCountryId then
			table.insert(others, country)
		end
	end
	-- Союзники — вверху списка, затем мирные договоры, торговля, прочие.
	local function rankOf(country: any): number
		local rel = if gameState.relations
			then gameState.relations[relationKey(myCountryId, country.id)]
			else nil
		if rel and rel.alliance then
			return 0
		end
		if rel and rel.nonAggressionUntil and rel.nonAggressionUntil >= (gameState.turn or 0)
			and rel.nonAggressionUntil > 0 then
			return 1
		end
		if rel and rel.tradePact then
			return 2
		end
		return 3
	end
	table.sort(others, function(a: any, b: any)
		local rankA, rankB = rankOf(a), rankOf(b)
		if rankA ~= rankB then
			return rankA < rankB
		end
		return a.id < b.id
	end)
	local y = 6
	for _, country in ipairs(others) do
		local rel = nil
		if gameState.relations then
			rel = gameState.relations[relationKey(myCountryId, country.id)]
		end
		local opinion = if rel then rel.opinion else 0
		local statusParts: { string } = { "отношения: " .. tostring(opinion) }
		if rel and rel.alliance then
			table.insert(statusParts, "СОЮЗ")
		end
		if rel and rel.nonAggressionUntil and rel.nonAggressionUntil >= (gameState.turn or 0) and rel.nonAggressionUntil > 0 then
			local monthsLeft = rel.nonAggressionUntil - (gameState.turn or 0)
			table.insert(statusParts, "мир ещё ~" .. tostring(monthsLeft * Config.Realtime.MonthSeconds) .. " с")
		end
		if rel and rel.tradePact then
			table.insert(statusParts, "ТОРГОВЛЯ")
		end
		local label = Style.makeLabel(
			self.scroll,
			country.name .. "  —  " .. table.concat(statusParts, ", "),
			UDim2.new(1, -8, 0, 18),
			true,
			13
		)
		label.BackgroundTransparency = 0
		label.BackgroundColor3 = if rel and rel.alliance
			then BrickColor.new("Bright green").Color
			elseif rel and rel.nonAggressionUntil and rel.nonAggressionUntil >= (gameState.turn or 0)
				and rel.nonAggressionUntil > 0
			then BrickColor.new("Bright yellow").Color
			elseif rel and rel.tradePact
			then Color3.fromRGB(170, 200, 255)
			else Color3.fromRGB(255, 255, 255)
		label.Position = UDim2.new(0, 6, 0, y)
		local targetId = country.id
		local bx = 6
		local function smallButton(text: string, width: number, fn: () -> ())
			local button = Style.makeButton(self.scroll, text, UDim2.new(0, width, 0, 26), fn)
			button.Position = UDim2.new(0, bx, 0, y + 20)
			bx += width + 4
			return button
		end
		smallButton("Союз", 52, function()
			self.onOffer(targetId, "alliance", "", 0, "", 0)
		end)
		smallButton("Мир", 44, function()
			self.onOffer(targetId, "pact", "", 0, "", 0)
		end)
		smallButton("Торговля", 76, function()
			self.onOffer(targetId, "trade", "", 0, "", 0)
		end)
		smallButton("Купить еду", 92, function()
			-- Купить 50 еды за 60 монет (пресет честного обмена).
			self.onOffer(targetId, "exchange", "money", 60, "food", 50)
		end)
		smallButton("Продать металл", 108, function()
			self.onOffer(targetId, "exchange", "metal", 30, "money", 90)
		end)
		if rel and (rel.alliance or rel.tradePact
			or (rel.nonAggressionUntil and rel.nonAggressionUntil > 0)) then
			smallButton("Разорвать всё", 104, function()
				if rel.alliance then
					self.onBreak(targetId, "alliance")
				end
				if rel.tradePact then
					self.onBreak(targetId, "trade")
				end
				if rel.nonAggressionUntil and rel.nonAggressionUntil >= (gameState.turn or 0) then
					self.onBreak(targetId, "pact")
				end
			end)
		end
		y += 52
	end
	if #others == 0 then
		local empty = Style.makeLabel(self.scroll, "Других живых стран нет.", UDim2.new(1, -8, 0, 20), false, 13)
		empty.Position = UDim2.new(0, 6, 0, 6)
	end
end

function DiplomacyWindow:show(gameState: any, myCountryId: number)
	self:refresh(gameState, myCountryId)
	self.panel.Visible = true
end

function DiplomacyWindow:hide()
	self.panel.Visible = false
end

return DiplomacyWindow
