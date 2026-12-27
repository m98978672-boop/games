--!strict
--[[\
	Tags — восстановление CollectionService-тегов из атрибута "Tags".

	Зачем: CollectionService-теги НЕ сериализуются в rbxlx-файле места.
	Конвертор scene.json → .model.json кладёт теги в атрибут `Tags`
	(список строк). Этот модуль читает атрибут и переносит теги в
	CollectionService, чтобы GetTagged(...) работало на сервере и клиенте.

	Куда: ReplicatedStorage/Shared/Tags.luau (ModuleScript)
	Использование: Tags.restoreAll() — пройтись по иерархии и добавить теги.
]]

local CollectionService = game:GetService("CollectionService")

local Tags = {}

-- Иерархия, по которой искать теги. Workspace — мир и его теги.
-- ReplicatedStorage — инструменты, стартовое снаряжение, анимационные placeholder.
-- StarterGui — HUD/лобби/экран концовки (теги HorrorGui и т.д.).
-- ServerStorage — enemy-модели с тегами Vietcong/Monster.
local roots = {
	game:GetService("Workspace"),
	game:GetService("ReplicatedStorage"),
	game:GetService("StarterGui"),
	game:GetService("ServerStorage"),
}

local tagCount = 0
local instancesWithTags = 0

local function restoreInstance(inst: Instance): ()
	local tags = inst:GetAttribute("Tags")
	if tags == nil then
		return
	end
	local tagList: { string } = {}
	if type(tags) == "string" then
		-- Pipe-separated string: "WaterVolume|AirPocketModel"
		for tag in string.gmatch(tags, "[^|]+") do
			if #tag > 0 then
				tagList[#tagList + 1] = tag
			end
		end
	elseif type(tags) == "table" then
		-- Fallback: Tags came as a table (e.g. Tags variant from Rojo)
		for _, tag in ipairs(tags) do
			if type(tag) == "string" and #tag > 0 then
				tagList[#tagList + 1] = tag
			end
		end
	end
	if #tagList == 0 then
		return
	end
	instancesWithTags += 1
	for _, tag in ipairs(tagList) do
		if not CollectionService:HasTag(inst, tag) then
			CollectionService:AddTag(inst, tag)
			tagCount += 1
		end
	end
end

-- Recursively walk an instance and tag every descendant that carries a Tags attribute.
local function walk(inst: Instance): ()
	restoreInstance(inst)
	for _, child in ipairs(inst:GetChildren()) do
		walk(child)
	end
end

function Tags.restoreAll(): ()
	for _, root in ipairs(roots) do
		walk(root)
	end
	print("[Tags] restoreAll done: " .. instancesWithTags .. " instances, " .. tagCount .. " tags restored")
end

return Tags
