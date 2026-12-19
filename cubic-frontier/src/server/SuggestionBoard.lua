-- Pure, bounded operations. Call only inside DataStore UpdateAsync transforms.
local Board = {}
Board.LIMIT = 24
Board.MAX_VOTERS = 5000
Board.COOLDOWN = 60
Board.RETENTION = 30 * 24 * 60 * 60
-- Developer-authored topics are available for voting even if custom writing is restricted.
Board.presets = {
    mobs = "Новые мобы", caves = "Больше пещер", crafting = "Больше крафтов и предметов",
    building = "Новые блоки для строительства", modes = "Новые режимы", technology = "Больше технологий",
}
function Board.empty(raw)
    if type(raw) ~= "table" or type(raw.entries) ~= "table" then
        local entries = {}
        for _, id in ipairs({"mobs", "caves", "crafting", "building", "modes", "technology"}) do
            table.insert(entries, {id = "preset_" .. id, text = Board.presets[id], author = 0, created = 0, voters = {}})
        end
        return {entries = entries}
    end
    return raw
end
function Board.submit(raw, userId, id, text, now)
    local board = Board.empty(raw)
    for i = #board.entries, 1, -1 do
        local entry = board.entries[i]
        if entry.author ~= 0 and type(entry.created) == "number" and now - entry.created >= Board.RETENTION then
            table.remove(board.entries, i)
        end
    end
    for _, entry in ipairs(board.entries) do
        if entry.id == id then return board end
        if entry.author == userId and now - entry.created < Board.COOLDOWN then return board end
    end
    if #board.entries >= Board.LIMIT then return board end
    table.insert(board.entries, {id = id, text = text, author = userId, created = now, voters = {}})
    return board
end
function Board.vote(raw, userId, id)
    local board = Board.empty(raw)
    for _, entry in ipairs(board.entries) do
        if entry.id == id then
            entry.voters = type(entry.voters) == "table" and entry.voters or {}
            local key = tostring(userId)
            if not entry.voters[key] then
                local count = 0
                for _ in pairs(entry.voters) do count = count + 1 end
                if count < Board.MAX_VOTERS then entry.voters[key] = true end
            end
            break
        end
    end
    return board
end
function Board.ranked(raw, userId)
    local board = Board.empty(raw)
    local result = {}
    for _, entry in ipairs(board.entries) do
        local votes = 0
        for _, voted in pairs(entry.voters or {}) do if voted == true then votes = votes + 1 end end
        table.insert(result, {id = entry.id, text = entry.text, author = entry.author,
            created = entry.created, votes = votes, voted = (entry.voters or {})[tostring(userId)] == true})
    end
    table.sort(result, function(a, b)
        if a.votes ~= b.votes then return a.votes > b.votes end
        if a.created ~= b.created then return a.created < b.created end
        return a.id < b.id
    end)
    return result
end
return Board
