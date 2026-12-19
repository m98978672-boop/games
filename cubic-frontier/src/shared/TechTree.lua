-- Team research for the current match; dependencies and prices are server-owned.
local Tech = {}
Tech.list = {
    {id = "Mining1", name = "Каменная кирка", details = "+1 к добыче игрока", stone = 6, ore = 1},
    {id = "Mining2", name = "Рудная кирка", details = "+2 к добыче игрока", stone = 10, ore = 2, requires = "Mining1"},
    {id = "Combat1", name = "Заточка I", details = "+5 к урону игрока", stone = 6, ore = 1},
    {id = "Combat2", name = "Заточка II", details = "+10 к урону игрока", stone = 10, ore = 2, requires = "Combat1"},
    {id = "Masonry1", name = "Кладка I", details = "+25% прочности новых блоков", stone = 8, ore = 1},
    {id = "Masonry2", name = "Кладка II", details = "+25% прочности новых блоков", stone = 12, ore = 2, requires = "Masonry1"},
}
Tech.byId = {}
for _, node in ipairs(Tech.list) do Tech.byId[node.id] = node end
return Tech
