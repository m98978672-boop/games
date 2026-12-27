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

local function restoreInstance(inst: Instance): ()
	local tags = inst:GetAttribute("Tags")
	-- Tags come as a pipe-separated string ("WaterVolume|AirPocketModel")
	-- because Rojo cannot set array attributes. Split and apply each tag.
	if type(tags) ~= "string" then
		return
	end
	for tag in string.gmatch(tags, "[^|]+") do
		if #tag > 0 and not CollectionService:HasTag(inst, tag) then
			CollectionService:AddTag(inst, tag)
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
end

return Tags
