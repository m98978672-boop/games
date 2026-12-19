-- Offline test: board ordering, cross-server atomic updates, filtering and failure handling.
local Board = dofile('src/server/SuggestionBoard.lua')
local board = nil
board = Board.submit(board, 1, 'a', 'Пещеры', 100)
board = Board.submit(board, 1, 'b', 'Новая идея', 120)
assert(#board.entries==7, 'one-minute submission limit must persist in the board')
board = Board.submit(board, 2, 'b', 'Мобы', 121)
board = Board.vote(board, 2, 'a')
board = Board.vote(board, 2, 'a')
board = Board.vote(board, 3, 'a')
board = Board.vote(board, 1, 'b')
local ranked=Board.ranked(board, 2)
assert(ranked[1].id=='a' and ranked[1].votes==2 and ranked[1].voted)
assert(ranked[2].id=='b' and ranked[2].votes==1 and not ranked[2].voted)
board=Board.submit(board,1,'c','Новая идея',160)
assert(#board.entries==9)
for i=4,Board.LIMIT+1 do board=Board.submit(board,i,'i'..i,'item',200) end
assert(#board.entries==Board.LIMIT, 'board must remain bounded')
board=Board.submit(board,999,'new','Новая идея',200+Board.RETENTION)
assert(#board.entries==7 and board.entries[7].id=='new', 'old player ideas expire while fixed topics stay')

local now = 0
os.clock=function() return now end
os.time=function() return 1000+now end
warn=function() end
local function signal()
    local s={}
    function s:Connect(fn) self.fn=fn end
    function s:Fire(...) if self.fn then self.fn(...) end end
    return s
end
local stored, writes, version = nil, 0, 0
local store={}
function store:GetAsync() return stored end
function store:UpdateAsync(_, transform) writes=writes+1; stored=transform(stored); return stored end
local players={PlayerRemoving=signal()}
local rs={}
local filterFail, permit = false, true
local textService={}
function textService:FilterStringAsync(text, author)
    assert(author==1)
    if filterFail then error('filter unavailable') end
    return {GetNonChatStringForBroadcastAsync=function() return 'filtered-'..version end}
end
local chatService={}
function chatService:CanUserChatAsync() return permit end
local guid=0
local http={}
function http:GenerateGUID() guid=guid+1; return tostring(guid) end
local services={Players=players, ReplicatedStorage=rs, TextService=textService, TextChatService=chatService,
    HttpService=http, DataStoreService={GetDataStore=function() return store end}}
game={GetService=function(_,name) return assert(services[name],name) end}
workspace={FindFirstChild=function() return nil end}
local remote
Instance={new=function(class)
    assert(class=='RemoteEvent')
    remote={OnServerEvent=signal(), sent={}}
    function remote:FireClient(player, action, value) table.insert(self.sent,{action=action,value=value}) end
    return remote
end}
script={Parent={WaitForChild=function() return {} end}}
require=function() return Board end
dofile('src/server/Suggestions.server.lua')
local player={Parent=players,UserId=1}
function player:GetAttribute() return false end
local function send(action,value) now=now+4; remote.OnServerEvent:Fire(player,action,value) end
local function lastList()
    for i=#remote.sent,1,-1 do if remote.sent[i].action=='List' then return remote.sent[i].value end end
end
send('Submit','Предложение на русском')
assert(writes==1 and #stored.entries==7)
local function submittedRow()
    for _,row in ipairs(lastList()) do if row.id=='1' then return row end end
    error('missing submitted row')
end
assert(submittedRow().text=='filtered-0')
assert(submittedRow().text~=stored.entries[7].text, 'raw text must never reach clients')
send('Submit','Второе предложение')
assert(writes==1, 'cannot send twice in a minute')
send('Vote','1')
send('Vote','1')
assert(submittedRow().votes==1 and submittedRow().voted, 'one account can vote once per idea')
version=1; now=now+6; send('Read')
assert(submittedRow().text=='filtered-1', 'stored text must be re-filtered on read')
filterFail=true; now=now+6; send('Read')
assert(submittedRow().text=='[Текст временно недоступен]', 'filter failure must fail closed')
filterFail=false; permit=false; now=now+65; local before=writes; send('Submit','Другая идея')
assert(writes==before, 'platform communication restriction must be respected')
print('Suggestions: ranking, limits, filtered Russian input, votes and failure handling passed')
