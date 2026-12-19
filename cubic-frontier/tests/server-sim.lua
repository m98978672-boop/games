-- Small deterministic Roblox API stub. This checks server control flow, not physics or networking.
local now, jobs = 0, {}
warn = function(...) end
os.clock = function() return now end
math.clamp = function(x, a, b) return math.max(a, math.min(x, b)) end
local function signal()
    local s = {listeners = {}}
    function s:Connect(fn) table.insert(self.listeners, fn); return {Disconnect = function() end} end
    function s:Fire(...) for _, fn in ipairs(self.listeners) do fn(...) end end
    return s
end
task = {}
function task.spawn(fn, ...)
    local args = {...}
    local co = coroutine.create(function() fn(table.unpack(args)) end)
    table.insert(jobs, {co = co, due = now})
end
task.defer = task.spawn
function task.wait(t) return coroutine.yield(t or 0.01) end
local function runJobs()
    local progressed = true
    while progressed do
        progressed = false
        for i = #jobs, 1, -1 do
            local job = jobs[i]
            if job.due <= now then
                progressed = true
                local ok, delay = coroutine.resume(job.co)
                assert(ok, delay)
                if coroutine.status(job.co) == 'dead' then table.remove(jobs, i)
                else job.due = now + (delay or 0.01) end
            end
        end
    end
end
local vmeta = {}
vmeta.__index = function(v, key)
    if key == 'Magnitude' then return math.sqrt(v.X*v.X + v.Y*v.Y + v.Z*v.Z) end
    if key == 'Unit' then local m = math.sqrt(v.X*v.X + v.Y*v.Y + v.Z*v.Z); return Vector3.new(v.X/m,v.Y/m,v.Z/m) end
end
vmeta.__add = function(a,b) return Vector3.new(a.X+b.X,a.Y+b.Y,a.Z+b.Z) end
vmeta.__sub = function(a,b) return Vector3.new(a.X-b.X,a.Y-b.Y,a.Z-b.Z) end
vmeta.__mul = function(a,b) if type(a)=='number' then return Vector3.new(a*b.X,a*b.Y,a*b.Z) end; return Vector3.new(a.X*b,a.Y*b,a.Z*b) end
Vector3 = {new = function(x,y,z) return setmetatable({X=x,Y=y,Z=z},vmeta) end}
Vector2 = {new = function(x,y) return {X=x,Y=y} end}
RaycastParams = {new = function() return {} end}
CFrame = {new = function(p) return {Position=p} end, lookAt = function(p) return {Position=p} end}
Color3 = {new = function(...) return {...} end, fromRGB = function(...) return {...} end}
TweenInfo = {new = function(...) return {...} end}
UDim2 = {fromOffset=function(...) return {...} end, fromScale=function(...) return {...} end, new=function(...) return {...} end}
local enum = setmetatable({}, {__index=function(t,k) local v = setmetatable({}, {__index=function(_,n) return n end}); rawset(t,k,v); return v end})
Enum = enum
local methods = {}
local bossSeen = false
local imeta = {}
imeta.__index = function(self, k) return methods[k] or self.props[k] end
imeta.__newindex = function(self,k,v)
    if k == 'Text' and v == 'СТРАЖ РАЗЛОМА' then bossSeen = true end
    if k == 'Parent' then
        local old = self.props.Parent
        if old then for i,c in ipairs(old.children) do if c == self then table.remove(old.children,i); break end end end
        if v then table.insert(v.children,self) end
    end
    self.props[k] = v
end
function methods:GetChildren() return self.children end
function methods:IsA(kind) return kind == self.props.ClassName or (kind == 'BasePart' and self.props.ClassName == 'Part') end
function methods:FindFirstChild(name) for _,c in ipairs(self.children) do if c.Name==name then return c end end end
function methods:FindFirstChildOfClass(name) for _,c in ipairs(self.children) do if c.ClassName==name then return c end end end
function methods:WaitForChild(name) return assert(self:FindFirstChild(name), 'missing '..name..' in '..tostring(self.Name)) end
function methods:ClearAllChildren() while #self.children > 0 do self.children[#self.children]:Destroy() end end
function methods:Destroy() self:ClearAllChildren(); self.Parent=nil end
local highestWave, resultPhase = 0, nil
local cycles = {}
function methods:SetAttribute(k,v)
    self.attrs[k]=v
    if k=='Wave' and type(v)=='number' then highestWave=math.max(highestWave,v) end
    if k=='Phase' and (v=='Victory' or v=='Defeat') then resultPhase=v end
    if k=='DayNight' and cycles[#cycles]~=v then table.insert(cycles,v) end
end
function methods:GetAttribute(k) return self.attrs[k] end
function methods:PivotTo(cf) if self.PrimaryPart then self.PrimaryPart.Position=cf.Position end end
function methods:ScaleTo(_) end
local visualEvents, lastVisual = {}, {}
function methods:FireAllClients(action, ...)
    visualEvents[action] = (visualEvents[action] or 0) + 1
    lastVisual[action] = {...}
end
function methods:FireClient(...) end
function methods:TakeDamage(n) self.Health = self.Health - n end
Instance = {new = function(kind)
    local v = setmetatable({props={ClassName=kind,Name=kind},children={},attrs={}}, imeta)
    if kind=='RemoteEvent' then v.OnServerEvent=signal() end
    return v
end}
local services = {}
for _,name in ipairs({'Players','ReplicatedStorage','RunService','Workspace','Lighting'}) do services[name]=Instance.new(name) end
services.Players.PlayerAdded,services.Players.PlayerRemoving=signal(),signal()
services.Players.list={}
function methods:GetPlayers() return self.list end
function methods:Raycast(origin, direction, params)
    if self.rayHit then return self.rayHit end
    if self.blockRay then return {Position=origin + Vector3.new(0,0,-1), Instance=self.blockRay} end
    return nil
end
services.RunService.Heartbeat=signal()
services.TweenService={Create=function(_,instance,_,properties)
    return {Cancel=function() end, Play=function() for key,value in pairs(properties) do instance[key]=value end end}
end}
local data = {u_1={coins=80, wins=0, matches=0, revision=0, receipts={}}}
local writes = 0
local guid = 0
services.DataStoreService={GetDataStore=function()
    if arg and arg[1]=='nostore' then error('DataStore unavailable') end
    return {
    GetAsync=function(_,key) return data[key] end,
    UpdateAsync=function(_,key,fn) data[key]=fn(data[key]); writes=writes+1; if arg and arg[2]=='lost-ack' and writes==1 then error('acknowledgement lost after commit') end; return data[key] end,
} end}
services.HttpService={GenerateGUID=function() guid=guid+1; return 'test-'..guid end}
game = {GetService=function(_,name) return assert(services[name]) end, BindToClose=function(_,fn) end}
script={Parent={WaitForChild=function(_,name) return {Name=name, server=true} end}}

local shared=Instance.new('Folder'); shared.Name='Shared'; shared.Parent=services.ReplicatedStorage
for _,name in ipairs({'Config','Rules','TechTree','VoxelGrid','Structure'}) do local m=Instance.new('ModuleScript'); m.Name=name; m.Parent=shared end
require = function(module)
    local value = dofile((module.server and 'src/server/' or 'src/shared/')..module.Name..'.lua')
    if arg and (arg[1]=='mobs' or arg[1]=='gate-spawn' or arg[1]=='gear' or arg[1]=='holes') and module.Name=='Config' then
        value.PreparationTime, value.WaveSpawnInterval = 1, 1
        if arg[1]=='gear' then value.BotTargetTeamSize,value.BotLimit=1,0 end
    elseif arg and arg[1]=='mobs' and module.Name=='Rules' then
        value.waveSize = function() return 3 end
        value.waveSpawnInterval = function() return 1 end
        value.enemyKind = function(_, index) return ({'Creeper', 'Skeleton', 'Zombie'})[index] end
    elseif arg and arg[1]=='survival' and module.Name=='Config' then
        value.PreparationTime, value.IntermissionTime, value.WaveSpawnInterval, value.CrystalHealth = 1, 1, 1, 1000000
    elseif arg and arg[1]=='survival' and module.Name=='Rules' then
        value.waveSize = function() return 1 end
        value.waveSpawnInterval = function() return 1 end
        value.enemyKind = function() return 'Zombie' end
    end
    return value
end
local player=Instance.new('Player'); player.Name='Tester'; player.UserId=1; player.Parent=services.Players; player.CharacterAdded=signal()
local character=Instance.new('Model'); character.Name='Character'
local root=Instance.new('Part'); root.Name='HumanoidRootPart'; root.Position=Vector3.new(0,4,20); root.Parent=character
local head=Instance.new('Part'); head.Name='Head'; head.Parent=character
local mesh=Instance.new('SpecialMesh'); mesh.Name='Mesh'; mesh.Parent=head
local humanoid=Instance.new('Humanoid'); humanoid.Health=100; humanoid.MaxHealth=100; humanoid.Parent=character
character.PrimaryPart=root; player.Character=character
services.Players.list={player}

-- The distributed place has static scenery already; ensure the server reuses it.
local prebuiltWorld, prebuiltScenery
if arg and (arg[1]=='prebuilt' or arg[1]=='survival') then
    prebuiltWorld=Instance.new('Folder'); prebuiltWorld.Name='CubicFrontierWorld'; prebuiltWorld.Parent=services.Workspace
    prebuiltScenery=Instance.new('Folder'); prebuiltScenery.Name='Scenery'; prebuiltScenery.Parent=prebuiltWorld
    local ground=Instance.new('Part'); ground.Name='ArenaGround'; ground.Parent=prebuiltScenery
    local sign=Instance.new('Part'); sign.Name='LobbySign'; sign.Parent=prebuiltScenery
    if arg[1]=='survival' then
        local grass=Instance.new('Part'); grass.Name='GrassTile'; grass.Color=Color3.fromRGB(1,2,3); grass.Material=Enum.Material.Grass; grass.Parent=prebuiltScenery
    end
end

dofile('src/server/Main.server.lua')
if prebuiltWorld then
    assert(services.Workspace:FindFirstChild('CubicFrontierWorld')==prebuiltWorld, 'server must reuse editor world')
    assert(prebuiltWorld:FindFirstChild('Scenery')==prebuiltScenery, 'server must reuse editor scenery')
    assert(#prebuiltScenery:GetChildren()==(arg[1]=='survival' and 3 or 2), 'server must not duplicate editor scenery')
    assert(prebuiltWorld:FindFirstChild('Round'), 'server must still create the round folder')
end
local state=services.ReplicatedStorage:WaitForChild('CubicState')
local remote=services.ReplicatedStorage:WaitForChild('CubicAction')
local function tick(seconds)
    local steps=math.floor(seconds/0.2 + 0.5)
    for _=1,steps do now=now+0.2; runJobs(); services.RunService.Heartbeat:Fire(0.2); runJobs() end
end
tick(0.4)
assert(state:GetAttribute('ServerReady')==true, 'server must signal readiness after initialization')
assert(head.Size.X==1.6 and head.Size.Y==1.6 and head.Size.Z==1.6 and not head:FindFirstChild('Mesh'), 'character head should be a cube')
assert(character:FindFirstChildOfClass('BodyColors'), 'character should have the game palette')
assert(state:GetAttribute('Phase')=='Lobby' and state:GetAttribute('DayNight')=='Day')
if arg and arg[1]=='nostore' then
    tick(8)
    assert(player:GetAttribute('ProfileStatus')=='Сохранение недоступно', 'failed store must be reported')
    remote.OnServerEvent:Fire(player,'Join'); tick(0.4)
    assert(player:GetAttribute('InMatch') and state:GetAttribute('Phase')=='Preparation', 'failed store must not block gameplay')
    print('Server simulation: unavailable DataStore does not block startup or joining passed')
    return
end
remote.OnServerEvent:Fire(player,'Join', arg and arg[1]=='survival' and 'Survival' or nil); tick(0.2)
assert(player:GetAttribute('InMatch') == true)
assert(state:GetAttribute('Phase') == 'Preparation' and state:GetAttribute('DayNight')=='Day' and services.Lighting.ClockTime==14)
assert(state:GetAttribute('Bots') == (arg and arg[1]=='gear' and 0 or 7))
if not (arg and arg[1]=='gear') then
    local bot=services.Workspace:WaitForChild('CubicFrontierWorld'):WaitForChild('Round'):WaitForChild('AllyBot')
    assert(bot:WaitForChild('Head').Size.X==head.Size.X and bot:WaitForChild('Head').Size.Y==head.Size.Y, 'players and ally bots must have matching head size')
    assert(bot:WaitForChild('Body').Size.X==2 and bot:WaitForChild('Body').Size.Y==2 and bot:WaitForChild('Head'):FindFirstChild('CubicFace'), 'ally rig and face should match player style')
end
if arg and arg[1]=='holes' then
    local round=services.Workspace:WaitForChild('CubicFrontierWorld'):WaitForChild('Round')
    local chunk=round:WaitForChild('VoxelWorld'):WaitForChild('Chunk_16_9')
    local top
    for _,part in ipairs(chunk:GetChildren()) do if part:GetAttribute('TopLayer') then top=part;break end end
    assert(top)
    root.Position=Vector3.new(112,4,8)
    services.Workspace.rayHit={Instance=top,Position=Vector3.new(112,0,0)}
    now=now+1;remote.OnServerEvent:Fire(player,'MineVoxel',64,0,36)
    assert(not top.Parent, 'surface cell in mob approach must be mined')
    services.Workspace.rayHit=nil
    root.Position=Vector3.new(0,4,20)
    local saw=false
    for _=1,80 do
        tick(0.2)
        for _,v in ipairs(round:GetChildren()) do
            if v.Name=='Enemy' and v.PrimaryPart then
                local p=v.PrimaryPart.Position
                if p.X>100 then saw=true end
                assert(not (p.X>=110 and p.X<114 and p.Z>=-2 and p.Z<2), 'mob must not walk through a surface hole')
            end
        end
    end
    assert(saw, 'the test must observe enemies near the hole')
    print('Server simulation: mobs avoid mined surface cells passed')
    return
elseif arg and arg[1]=='bridge' then
    local round=services.Workspace:WaitForChild('CubicFrontierWorld'):WaitForChild('Round')
    root.Position=Vector3.new(32,4,12)
    for _,build in ipairs({{'Reinforced',28,2,0},{'Stone',28,6,0},{'Dirt',32,6,0},{'Reinforced',36,2,0},{'Stone',36,6,0}}) do
        now=now+1;remote.OnServerEvent:Fire(player,'Place',table.unpack(build))
    end
    assert(state:GetAttribute('Blocks')==5,'beam should build between two supported columns')
    local beam
    for _,v in ipairs(round:GetChildren()) do if v.Name=='DirtBlock' and v.Position.X==32 and v.Position.Y==6 then beam=v end end
    assert(beam and beam:GetAttribute('Load')>=1)
    now=now+1;remote.OnServerEvent:Fire(player,'Remove',28,6,0)
    assert(beam.Parent and state:GetAttribute('Blocks')==4,'beam must remain supported by the other column')
    now=now+1;remote.OnServerEvent:Fire(player,'Remove',36,6,0)
    assert(not beam.Parent and state:GetAttribute('Blocks')==2,'beam must collapse when its last support is removed')
    print('Server simulation: horizontal beam, alternate support and collapse passed')
    return
elseif arg and arg[1]=='gear' then
    local round=services.Workspace:WaitForChild('CubicFrontierWorld'):WaitForChild('Round')
    for _,pos in ipairs({{-76,-56},{-76,0},{-76,56}}) do
        root.Position=Vector3.new(pos[1],4,pos[2]+8)
        now=now+1;remote.OnServerEvent:Fire(player,'Mine',pos[1],2,pos[2])
    end
    assert(state:GetAttribute('Wood')==9)
    root.Position=Vector3.new(0,4,14)
    for _,id in ipairs({'Pick1','Blade1','Vest1','Medkit1','CrystalKit1','Charge1'}) do
        now=now+1;remote.OnServerEvent:Fire(player,'Craft',id)
        assert(state:GetAttribute('Item'..id)==1,'each gameplay recipe must produce a real item: '..id)
    end
    for _,id in ipairs({'Pick1','Blade1','Vest1'}) do
        now=now+1;remote.OnServerEvent:Fire(player,'UseCraft',id)
        assert(state:GetAttribute('Item'..id)==0,'equipment must be consumed when equipped')
    end
    assert(state:GetAttribute('GearMining')==1 and state:GetAttribute('GearAttack')==3 and state:GetAttribute('GearArmor')==3)
    now=now+1;remote.OnServerEvent:Fire(player,'UseCraft','Pick10')
    assert(state:GetAttribute('GearMining')==1,'unowned equipment must not be usable')
    now=now+1;remote.OnServerEvent:Fire(player,'Craft','Pick1')
    now=now+1;remote.OnServerEvent:Fire(player,'UseCraft','Pick1')
    assert(state:GetAttribute('ItemPick1')==1,'non-upgrade must not consume an item')
    humanoid.Health=50
    now=now+1;remote.OnServerEvent:Fire(player,'UseCraft','Medkit1')
    assert(humanoid.Health==65 and state:GetAttribute('ItemMedkit1')==0,'medkit must heal')
    now=now+1;remote.OnServerEvent:Fire(player,'UseCraft','CrystalKit1')
    assert(state:GetAttribute('ItemCrystalKit1')==1,'crystal kit must not be lost at full health')
    now=now+1;remote.OnServerEvent:Fire(player,'UseCraft','Charge1')
    assert(state:GetAttribute('ItemCharge1')==1,'charge must not be lost without a target')
    root.Position=Vector3.new(-36,4,-20)
    local before=state:GetAttribute('Stone')
    now=now+1;remote.OnServerEvent:Fire(player,'Mine',-36,4,-28)
    assert(state:GetAttribute('Stone')==before+4,'pickaxe must boost mining')
    local enemy
    for _=1,20 do tick(0.2); enemy=round:FindFirstChild('Enemy'); if enemy then break end end
    assert(enemy and enemy.PrimaryPart)
    root.Position=enemy.PrimaryPart.Position+Vector3.new(0,0,2)
    local healthBefore=humanoid.Health
    tick(0.2)
    assert(math.abs(humanoid.Health-(healthBefore-9.7))<0.001,'equipped armour must reduce enemy damage')
    now=now+1;remote.OnServerEvent:Fire(player,'Attack')
    assert(lastVisual.Hit and lastVisual.Hit[2]==28,'sword must increase the actual attack damage')
    now=now+1;remote.OnServerEvent:Fire(player,'UseCraft','Charge1')
    assert(state:GetAttribute('ItemCharge1')==0 and lastVisual.Hit[2]>0,'charge must damage a nearby enemy')
    root.Position=Vector3.new(70,4,70)
    for _=1,300 do tick(0.2);if state:GetAttribute('CrystalHealth')<state:GetAttribute('CrystalMax') then break end end
    local damaged=state:GetAttribute('CrystalHealth')
    assert(damaged<state:GetAttribute('CrystalMax'),'test enemy must damage the crystal')
    root.Position=Vector3.new(0,4,14)
    now=now+1;remote.OnServerEvent:Fire(player,'UseCraft','CrystalKit1')
    assert(state:GetAttribute('ItemCrystalKit1')==0 and state:GetAttribute('CrystalHealth')==math.min(state:GetAttribute('CrystalMax'),damaged+25),'crystal kit must restore actual health')
    now=now+1;remote.OnServerEvent:Fire(player,'Leave');tick(10)
    assert(state:GetAttribute('Phase')=='Lobby' and not player:GetAttribute('InMatch'))
    now=now+2;remote.OnServerEvent:Fire(player,'Join');tick(0.2)
    assert(state:GetAttribute('GearMining')==0 and state:GetAttribute('GearAttack')==0 and state:GetAttribute('GearArmor')==0 and state:GetAttribute('ItemPick1')==0,'new match must reset gear and items')
    print('Server simulation: equipment, consumables, validation, gameplay effects and reset passed')
    return
elseif arg and arg[1]=='gate-spawn' then
    local round=services.Workspace:WaitForChild('CubicFrontierWorld'):WaitForChild('Round')
    local mob
    for _=1,50 do
        tick(0.2)
        mob=round:FindFirstChild('Enemy')
        if mob then break end
    end
    assert(mob and mob.PrimaryPart, 'wave must spawn an enemy')
    local p=mob.PrimaryPart.Position
    assert((math.abs(p.X)>110 and math.abs(p.Z)<2) or (math.abs(p.Z)>110 and math.abs(p.X)<2), 'mob must emerge from an actual cardinal gate')
    local gate
    for _,v in ipairs(round:GetChildren()) do if v.Name=='MobGateBlock' and v.Position.X==-8 and v.Position.Y==2 and v.Position.Z==-116 then gate=v;break end end
    assert(gate and gate:GetAttribute('Remaining')==3,'gate support must be a mineable block')
    root.Position=Vector3.new(-8,4,-110)
    now=now+1;remote.OnServerEvent:Fire(player,'Mine',-8,2,-116)
    assert(gate:GetAttribute('Remaining')==0 and not gate.CanCollide, 'gate support must be destroyable')
    print('Server simulation: enemies spawn at block exits; supports can be mined passed')
    return
elseif arg and arg[1]=='craft-inventory' then
    local round=services.Workspace:WaitForChild('CubicFrontierWorld'):WaitForChild('Round')
    local gates=0
    for _,obj in ipairs(round:GetChildren()) do if obj.Name=='MobGateBlock' then gates=gates+1 end end
    assert(gates==36, 'four exits must be constructed from 36 blocks')
    root.Position=Vector3.new(28,4,8)
    local before=state:GetAttribute('Dirt')
    now=now+1; remote.OnServerEvent:Fire(player,'Craft','Clay1')
    assert(state:GetAttribute('Dirt')==before and state:GetAttribute('ItemClay1')==0, 'crafting requires proximity')
    now=now+1; remote.OnServerEvent:Fire(player,'Place','Clay1',28,2,0)
    assert(state:GetAttribute('Blocks')==0, 'cannot place an uncrafted item')
    root.Position=Vector3.new(0,4,14)
    now=now+1; remote.OnServerEvent:Fire(player,'Craft','NotARecipe')
    now=now+1; remote.OnServerEvent:Fire(player,'Craft','Clay1')
    assert(state:GetAttribute('Dirt')==before-2 and state:GetAttribute('ItemClay1')==1, 'craft must charge and produce inventory')
    root.Position=Vector3.new(28,4,8)
    now=now+1; remote.OnServerEvent:Fire(player,'Place','Clay1',28,2,0)
    local block=round:WaitForChild('Clay1Block')
    assert(block:GetAttribute('Constructed') and state:GetAttribute('ItemClay1')==0 and state:GetAttribute('Blocks')==1)
    now=now+1; remote.OnServerEvent:Fire(player,'Remove',28,2,0)
    assert(state:GetAttribute('ItemClay1')==1 and state:GetAttribute('Blocks')==0, 'pristine item returns to inventory')
    now=now+1; remote.OnServerEvent:Fire(player,'Leave')
    assert(not player:GetAttribute('InMatch'), 'lobby button leaves match')
    print('Server simulation: block exits, validated crafting, inventory and lobby return passed')
    return
elseif arg and arg[1]=='tree' then
    local round=services.Workspace:WaitForChild('CubicFrontierWorld'):WaitForChild('Round')
    local trunk
    for _,obj in ipairs(round:GetChildren()) do
        if obj.Name=='TreeWood' and obj.Position.X==-76 and obj.Position.Y==2 and obj.Position.Z==-56 then trunk=obj; break end
    end
    assert(trunk)
    root.Position=Vector3.new(-76,4,-48)
    now=now+1; remote.OnServerEvent:Fire(player,'Mine',-76,2,-56)
    assert(state:GetAttribute('Wood')==3 and trunk:GetAttribute('Remaining')==0, 'tree trunk produces wood')
    for _,obj in ipairs(round:GetChildren()) do
        if (obj.Name=='TreeWood' or obj.Name=='TreeLeaf') and math.abs(obj.Position.X+76)<=4 and math.abs(obj.Position.Z+56)<=4 then
            assert(obj:GetAttribute('Remaining')==0, 'tree above a broken trunk must collapse')
        end
    end
    print('Server simulation: tree harvesting, wood and canopy collapse passed')
    return
elseif arg and arg[1]=='voxel' then
    local round=services.Workspace:WaitForChild('CubicFrontierWorld'):WaitForChild('Round')
    local mine=round:WaitForChild('VoxelWorld')
    local chunk=mine:WaitForChild('Chunk_13_8')
    local hitPart
    for _,part in ipairs(chunk:GetChildren()) do
        if part.Position.X-part.Size.X/2<=68 and part.Position.X+part.Size.X/2>=68
            and part.Position.Z-part.Size.Z/2<=-12 and part.Position.Z+part.Size.Z/2>=-12
            and part.Position.Y+part.Size.Y/2==0 then hitPart=part; break end
    end
    assert(hitPart and hitPart:GetAttribute('VoxelChunk'))
    root.Position=Vector3.new(68,4,-12)
    services.Workspace.rayHit={Instance=hitPart,Position=Vector3.new(68,0,-12)}
    local start=state:GetAttribute('Dirt')
    now=now+1; remote.OnServerEvent:Fire(player,'MineVoxel',53,1,33)
    assert(state:GetAttribute('Dirt')==start, 'cannot mine a hidden cell inside a merged cuboid')
    now=now+1; remote.OnServerEvent:Fire(player,'MineVoxel',53,0,33)
    assert(state:GetAttribute('Dirt')==start+1 and not hitPart.Parent, 'surface voxel is mined and chunk rebuilt')
    now=now+1; remote.OnServerEvent:Fire(player,'MineVoxel',53,0,33)
    assert(state:GetAttribute('Dirt')==start+1, 'removed voxel cannot be mined twice')
    services.Workspace.rayHit=nil
    print('Server simulation: voxel validation, hidden-cell rejection and chunk rebuild passed')
    return
elseif arg and arg[1]=='load' then
    root.Position=Vector3.new(28,4,8)
    now=now+1; remote.OnServerEvent:Fire(player,'Place','Dirt',28,2,0)
    local round=services.Workspace:WaitForChild('CubicFrontierWorld'):WaitForChild('Round')
    local lower=round:WaitForChild('DirtBlock')
    now=now+1; remote.OnServerEvent:Fire(player,'Place','Reinforced',28,6,0)
    assert(lower:GetAttribute('Load')==4 and lower:GetAttribute('Capacity')==4)
    now=now+1; remote.OnServerEvent:Fire(player,'Place','Stone',28,10,0)
    assert(state:GetAttribute('Blocks')==0 and lower:GetAttribute('Health')==0 and not lower.Parent, 'overloaded support and column must break')
    print('Server simulation: support load and overloaded-column collapse passed')
    return
elseif arg and arg[1]=='research' then
    root.Position=Vector3.new(0,4,14)
    now=now+2; remote.OnServerEvent:Fire(player,'Research','Mining2')
    assert(not state:GetAttribute('ResearchMining2') and state:GetAttribute('Stone')==35, 'dependency must be enforced')
    now=now+2; remote.OnServerEvent:Fire(player,'Research','Mining1')
    assert(state:GetAttribute('ResearchMining1') and state:GetAttribute('Stone')==29 and state:GetAttribute('Ore')==5)
    root.Position=Vector3.new(-36,4,-20)
    now=now+2; remote.OnServerEvent:Fire(player,'Mine')
    assert(state:GetAttribute('Stone')==33, 'first research improves mining')
    root.Position=Vector3.new(0,4,14)
    now=now+2; remote.OnServerEvent:Fire(player,'Research','Mining2')
    assert(state:GetAttribute('ResearchMining2') and state:GetAttribute('Stone')==23 and state:GetAttribute('Ore')==3)
    root.Position=Vector3.new(-36,4,-20)
    now=now+2; remote.OnServerEvent:Fire(player,'Mine')
    assert(state:GetAttribute('Stone')==29, 'second research adds another two mining units')
    now=now+2; remote.OnServerEvent:Fire(player,'Research','Masonry1')
    assert(not state:GetAttribute('ResearchMasonry1'), 'remote research must fail')
    root.Position=Vector3.new(0,4,14)
    now=now+2; remote.OnServerEvent:Fire(player,'Research','Masonry1')
    assert(state:GetAttribute('ResearchMasonry1') and state:GetAttribute('Stone')==21)
    root.Position=Vector3.new(28,4,8)
    now=now+2; remote.OnServerEvent:Fire(player,'Place','Stone',28,2,0)
    local round=services.Workspace:WaitForChild('CubicFrontierWorld'):WaitForChild('Round')
    local block=round:WaitForChild('StoneBlock')
    assert(block:GetAttribute('MaxHealth')==187, 'masonry must strengthen new blocks')
    print('Server simulation: tech dependencies, cost, mining and masonry bonuses, distance passed')
    return
elseif arg and arg[1]=='cave-craft' then
    root.Position=Vector3.new(0,4,-52)
    now=now+2; remote.OnServerEvent:Fire(player,'Mine')
    assert(state:GetAttribute('Ore')==9, 'surface ore can be mined')
    root.Position=Vector3.new(0,4,14)
    now=now+2; remote.OnServerEvent:Fire(player,'Workshop','Sword')
    assert(state:GetAttribute('Sword') and state:GetAttribute('Ore')==6, 'sword consumes ore once')
    local stoneBefore=state:GetAttribute('Stone')
    now=now+2; remote.OnServerEvent:Fire(player,'Workshop','Sword')
    assert(state:GetAttribute('Stone')==stoneBefore, 'duplicate sword must not consume resources')
    now=now+2; remote.OnServerEvent:Fire(player,'Workshop','Armor')
    assert(state:GetAttribute('Armor') and state:GetAttribute('Ore')==2, 'armor consumes ore')
    print('Server simulation: ore mining and crafting passed')
    return
elseif arg and arg[1]=='mobs' then
    local round=services.Workspace:WaitForChild('CubicFrontierWorld'):WaitForChild('Round')
    humanoid.Health=10000; humanoid.MaxHealth=10000
    for _=1,500 do
        tick(0.2)
        local wanted=(visualEvents.CreeperBlast or 0)==0 and 'Creeper' or 'Skeleton'
        for _,child in ipairs(round:GetChildren()) do
            if child.Name=='Enemy' and child:GetAttribute('MobKind')==wanted then
                root.Position=child.PrimaryPart.Position+Vector3.new(0,0,2)
                break
            end
        end
        if (visualEvents.CreeperBlast or 0)>0 and (visualEvents.Arrow or 0)>0 then break end
    end
    assert((visualEvents.CreeperFuse or 0)>0 and (visualEvents.CreeperBlast or 0)>0, 'creeper must warn and explode')
    assert((visualEvents.Arrow or 0)>0 and humanoid.Health<10000, 'skeleton must shoot a visible target')
    print('Server simulation: creeper fuse and blast, skeleton ranged attack passed')
    return
elseif arg and arg[1]=='survival' then
    local grass=prebuiltScenery:WaitForChild('GrassTile')
    local placed=false
    local sawDust, sawEarth, sawArtillery = false, false, false
    for _=1,10000 do
        tick(0.2)
        local wave=state:GetAttribute('Wave')
        if wave>=9 and wave<10 and not placed then
            root.Position=Vector3.new(28,4,8)
            remote.OnServerEvent:Fire(player,'Place','Reinforced',28,2,0)
            placed=true
        end
        if wave==20 and state:GetAttribute('Surface')=='Dust' then sawDust=true end
        if wave>=23 and state:GetAttribute('Surface')=='Dirt' then sawEarth=true end
        if (visualEvents.Artillery or 0)>0 then sawArtillery=true end
        if sawDust and sawEarth and sawArtillery then break end
    end
    assert(placed and sawArtillery, 'wave 10 artillery must strike a real shelter')
    assert(sawDust and sawEarth and highestWave>=23, 'dust must become dirt three waves later')
    assert(state:GetAttribute('Mode')=='Survival' and state:GetAttribute('Phase')~='Victory', 'survival continues beyond four waves')
    assert(grass.Material==Enum.Material.Ground, 'surface tile is converted to earth')
    print('Server simulation: survival, wave 10 artillery and wave 20-23 recovery passed')
    return
end
if arg and arg[1]=='deplete' then
    root.Position=Vector3.new(-36,4,-20)
    local round=services.Workspace:WaitForChild('CubicFrontierWorld'):WaitForChild('Round')
    local node=round:WaitForChild('StoneDeposit')
    assert(node:GetAttribute('ResourceKind')=='Stone' and node:GetAttribute('Remaining')==90)
    for _=1,30 do
        now=now+1
        remote.OnServerEvent:Fire(player,'Mine',node.Position.X,node.Position.Y,node.Position.Z)
    end
    assert(node:GetAttribute('Remaining')==0 and node.Transparency==1 and node.CanCollide==false and node.CanQuery==false, 'exhausted resource must disappear and release collision')
    assert(state:GetAttribute('Stone')==125, 'all mined resources must go to shared storage')
    now=now+1; remote.OnServerEvent:Fire(player,'Mine',node.Position.X,node.Position.Y,node.Position.Z)
    assert(state:GetAttribute('Stone')==125, 'empty nodes cannot produce more resources')
    print('Server simulation: targeted mining and complete resource depletion passed')
    return
end
root.Position=Vector3.new(28,4,8)
remote.OnServerEvent:Fire(player,'Place','Dirt',28,2,0)
assert(state:GetAttribute('Blocks')==1 and state:GetAttribute('Dirt')==44)
assert(visualEvents.BuildFX == 1, 'successful construction emits a visual event')
local firstBlock=services.Workspace:WaitForChild('CubicFrontierWorld'):WaitForChild('Round'):WaitForChild('DirtBlock')
assert(firstBlock:GetAttribute('Health')==50 and firstBlock:GetAttribute('MaxHealth')==50)
remote.OnServerEvent:Fire(player,'Place','Dirt',28,2,0)
assert(state:GetAttribute('Blocks')==1) -- cooldown and occupied cell cannot duplicate
now=now+1
remote.OnServerEvent:Fire(player,'Place','Reinforced',32,2,0)
assert(state:GetAttribute('Blocks')==2 and state:GetAttribute('Ore')==5 and state:GetAttribute('Stone')==31)
-- Upper blocks must be removed first, with exact pristine-cost refunds.
now=now+1; remote.OnServerEvent:Fire(player,'Place','Stone',28,6,0)
assert(state:GetAttribute('Blocks')==3 and state:GetAttribute('Stone')==28)
now=now+1; remote.OnServerEvent:Fire(player,'Remove',28,2,0)
assert(state:GetAttribute('Blocks')==3 and state:GetAttribute('Dirt')==44)
now=now+1; remote.OnServerEvent:Fire(player,'Remove',28,6,0)
assert(state:GetAttribute('Blocks')==2 and state:GetAttribute('Stone')==31)
now=now+1; remote.OnServerEvent:Fire(player,'Remove',28,2,0)
assert(state:GetAttribute('Blocks')==1 and state:GetAttribute('Dirt')==45)
now=now+1; remote.OnServerEvent:Fire(player,'Remove',28,2,0)
assert(state:GetAttribute('Blocks')==1 and state:GetAttribute('Dirt')==45, 'removal cannot refund twice')
now=now+1; remote.OnServerEvent:Fire(player,'Place','Dirt',28,2,0)
assert(state:GetAttribute('Blocks')==2 and state:GetAttribute('Dirt')==44)
services.Workspace.blockRay=Instance.new('Part')
now=now+1; remote.OnServerEvent:Fire(player,'Place','Dirt',36,2,0)
assert(state:GetAttribute('Blocks')==2 and state:GetAttribute('Dirt')==44, 'placement through a distant obstruction must fail')
services.Workspace.blockRay=nil
now=now+1
remote.OnServerEvent:Fire(player,'Place','Dirt',0/0,2,0)
assert(state:GetAttribute('Blocks')==2)
root.Position=Vector3.new(-36,4,-20)
local deposits = services.Workspace:WaitForChild('CubicFrontierWorld'):WaitForChild('Round')
local stoneDeposit = deposits:WaitForChild('StoneDeposit')
now=now+1; remote.OnServerEvent:Fire(player,'Mine',0/0,0,0)
assert(state:GetAttribute('Stone')==31, 'invalid target cannot fall back to nearest deposit')
now=now+1; remote.OnServerEvent:Fire(player,'Mine',999,4,-28)
assert(state:GetAttribute('Stone')==31, 'remote or nonexistent target must fail')
local farNode
for _, object in ipairs(deposits:GetChildren()) do
    if object.Name=='StoneDeposit' and object~=stoneDeposit then farNode=object end
end
assert(farNode, 'the second stone node should exist')
now=now+1; remote.OnServerEvent:Fire(player,'Mine',farNode.Position.X,farNode.Position.Y,farNode.Position.Z)
assert(state:GetAttribute('Stone')==31 and farNode:GetAttribute('Remaining')==90, 'a real but distant node must not be mineable')
services.Workspace.rayHit={Instance=stoneDeposit, Position=stoneDeposit.Position + Vector3.new(4,0,0)}
now=now+1
remote.OnServerEvent:Fire(player,'Mine',stoneDeposit.Position.X,stoneDeposit.Position.Y,stoneDeposit.Position.Z)
services.Workspace.rayHit=nil
assert(state:GetAttribute('Stone')==34 and stoneDeposit:GetAttribute('Remaining')==87, 'targeted mining should allow the node surface and update its reserve')
assert((visualEvents.MineFX or 0) > 0, 'successful mining emits a visual event')
remote.OnServerEvent:Fire(player,'Mine')
assert(state:GetAttribute('Stone')==34, 'mine cooldown should reject repeated requests')
root.Position=Vector3.new(0,4,24)
now=now+1
remote.OnServerEvent:Fire(player,'Place','Dirt',0,2,20)
assert(state:GetAttribute('Blocks')==2, 'spawn must remain clear')
now=now+1
remote.OnServerEvent:Fire(player,'Place','Dirt',60,2,60)
assert(state:GetAttribute('Blocks')==2, 'distant placement must be rejected')
root.Position=Vector3.new(0,4,14)
now=now+1
remote.OnServerEvent:Fire(player,'Workshop','Crystal')
assert(state:GetAttribute('CrystalLevel')==2 and state:GetAttribute('CrystalMax')==750 and state:GetAttribute('Ore')==2)
root.Position=Vector3.new(0,4,-52)
now=now+1
remote.OnServerEvent:Fire(player,'Mine')
assert(state:GetAttribute('Ore')==5)
root.Position=Vector3.new(0,4,14)
now=now+1
remote.OnServerEvent:Fire(player,'Workshop','Healer')
assert(state:GetAttribute('Healer')==true and state:GetAttribute('Ore')==2)
now=now+1; remote.OnServerEvent:Fire(player,'Workshop','Tools')
assert(state:GetAttribute('ToolLevel')==1, 'cannot upgrade without enough resources')
root.Position=Vector3.new(-36,4,-20)
for i=1,3 do now=now+1; remote.OnServerEvent:Fire(player,'Mine') end
assert(state:GetAttribute('Stone')==18)
root.Position=Vector3.new(0,4,14)
now=now+1; remote.OnServerEvent:Fire(player,'Workshop','Tools')
assert(state:GetAttribute('ToolLevel')==2 and state:GetAttribute('Stone')==2 and state:GetAttribute('Ore')==0)
root.Position=Vector3.new(-36,4,-20)
now=now+1; remote.OnServerEvent:Fire(player,'Mine')
assert(state:GetAttribute('Stone')==7, 'upgraded tools must mine five units')
root.Position=Vector3.new(0,4,14)
humanoid.Health=50
tick(3.2)
assert(humanoid.Health>50, 'beacon should heal nearby players')
tick(35)
assert(state:GetAttribute('Blocks') > 2, 'builders should place real blocks during preparation')
local second=Instance.new('Player'); second.Name='Second'; second.UserId=2; second.Parent=services.Players; second.CharacterAdded=signal()
local character2=Instance.new('Model')
local root2=Instance.new('Part'); root2.Name='HumanoidRootPart'; root2.Position=Vector3.new(0,4,20); root2.Parent=character2
local human2=Instance.new('Humanoid'); human2.Health=100; human2.MaxHealth=100; human2.Parent=character2
character2.PrimaryPart=root2; second.Character=character2
services.Players.list={player,second}; services.Players.PlayerAdded:Fire(second); tick(0.4)
assert(second:GetAttribute('InMatch') == false, 'new player starts in lobby')
remote.OnServerEvent:Fire(second,'Join'); tick(9)
assert(state:GetAttribute('Bots') == 6, 'one bot should retire after a new player joins')
root2.Position=Vector3.new(28,4,8)
local blocksBefore=state:GetAttribute('Blocks')
remote.OnServerEvent:Fire(second,'Remove',28,2,0)
assert(state:GetAttribute('Blocks')==blocksBefore, 'another player cannot remove an active owner’s block')
now=now+1; remote.OnServerEvent:Fire(second,'Place','Dirt',36,2,0)
assert(state:GetAttribute('Blocks')==blocksBefore+1)
root.Position=Vector3.new(28,4,8)
now=now+1; remote.OnServerEvent:Fire(player,'Remove',36,2,0)
assert(state:GetAttribute('Blocks')==blocksBefore+1, 'owner protection must apply to both players')
second.Parent=nil; services.Players.list={player}; services.Players.PlayerRemoving:Fire(second)
now=now+1; remote.OnServerEvent:Fire(player,'Remove',36,2,0)
assert(state:GetAttribute('Blocks')==blocksBefore, 'orphaned blocks should be removable')
tick(4)
assert(state:GetAttribute('Bots') == 7, 'a bot should return when a player leaves')
if arg and arg[1]=='collapse' then
    root.Position=Vector3.new(-28,4,8)
    now=now+1; remote.OnServerEvent:Fire(player,'Place','Dirt',-28,2,0)
    now=now+1; remote.OnServerEvent:Fire(player,'Place','Dirt',-28,6,0)
    now=now+1; remote.OnServerEvent:Fire(player,'Place','Dirt',-32,2,0)
    local round=services.Workspace:WaitForChild('CubicFrontierWorld'):WaitForChild('Round')
    local function hasBlock(y)
        for _,child in ipairs(round:GetChildren()) do
            if child.Name=='DirtBlock' and child.Position.X==-28 and child.Position.Y==y and child.Position.Z==0 then return true end
        end
        return false
    end
    assert(hasBlock(2) and hasBlock(6), 'test wall must be built')
    local lower, disposable
    for _,child in ipairs(round:GetChildren()) do
        if child.Name=='DirtBlock' and child.Position.Y==2 and child.Position.Z==0 then
            if child.Position.X==-28 then lower=child elseif child.Position.X==-32 then disposable=child end
        end
    end
    assert(lower and disposable)
    local members={player}
    for i=3,17 do
        local extra=Instance.new('Player'); extra.Name='Extra'..i; extra.UserId=i; extra.Parent=services.Players; extra.CharacterAdded=signal()
        local body=Instance.new('Model')
        local hrp=Instance.new('Part'); hrp.Name='HumanoidRootPart'; hrp.Position=Vector3.new(0,4,20); hrp.Parent=body
        local human=Instance.new('Humanoid'); human.Health=100; human.MaxHealth=100; human.Parent=body
        body.PrimaryPart=hrp; extra.Character=body
        table.insert(members,extra); services.Players.list=members; services.Players.PlayerAdded:Fire(extra)
        remote.OnServerEvent:Fire(extra,'Join')
    end
    for _=1,120 do
        tick(1)
        if lower:GetAttribute('Health') < 50 then break end
    end
    if disposable:GetAttribute('Health') > 0 and disposable:GetAttribute('Health') < 50 then
        local dirtBeforeRemoval=state:GetAttribute('Dirt')
        now=now+1; remote.OnServerEvent:Fire(player,'Remove',-32,2,0)
        assert(state:GetAttribute('Dirt')==dirtBeforeRemoval and not disposable.Parent, 'damaged blocks cannot be refunded')
    end
    local damaged=lower:GetAttribute('Health')
    assert(damaged > 0 and damaged < 50, 'enemy must damage the lower block')
    local dirtBefore=state:GetAttribute('Dirt')
    services.Workspace.blockRay=Instance.new('Part')
    now=now+1; remote.OnServerEvent:Fire(player,'Repair')
    assert(lower:GetAttribute('Health')==damaged and state:GetAttribute('Dirt')==dirtBefore, 'repair through an obstruction must fail')
    services.Workspace.blockRay=nil
    now=now+1; remote.OnServerEvent:Fire(player,'Repair')
    assert(lower:GetAttribute('Health')==math.min(50, damaged+35) and state:GetAttribute('Dirt')==dirtBefore-1, 'repair must consume one resource and restore health')
    assert((visualEvents.BlockHit or 0) > 0 and (visualEvents.RepairFX or 0) > 0, 'damage and repair should emit visual events')
    tick(30)
    assert(not hasBlock(2) and not hasBlock(6), 'destroyed support must collapse the upper block')
    assert(lower:GetAttribute('Health')==0, 'damage must update replicated block health')
    print('Server simulation: enemy damage, paid repair and supported-column collapse passed')
    return
end
tick(80)
assert(state:GetAttribute('Phase')=='Wave' and state:GetAttribute('DayNight')=='Night' and services.Lighting.ClockTime==21, 'expected first night after preparation')
assert(state:GetAttribute('Enemies')>0)
if arg and arg[1]=='stress' then
    local members = {player}
    for i=3,17 do
        local extra=Instance.new('Player'); extra.Name='Extra'..i; extra.UserId=i; extra.Parent=services.Players; extra.CharacterAdded=signal()
        local body=Instance.new('Model')
        local hrp=Instance.new('Part'); hrp.Name='HumanoidRootPart'; hrp.Position=Vector3.new(0,4,20); hrp.Parent=body
        local human=Instance.new('Humanoid'); human.Health=100; human.MaxHealth=100; human.Parent=body
        body.PrimaryPart=hrp; extra.Character=body
        table.insert(members,extra); services.Players.list=members
        services.Players.PlayerAdded:Fire(extra)
        remote.OnServerEvent:Fire(extra,'Join')
    end
    tick(55)
    assert(state:GetAttribute('Bots')==0, 'full team should retire all bots')
    assert(state:GetAttribute('Phase')=='Wave', 'stress test should exercise a live wave')
    local round=services.Workspace:WaitForChild('CubicFrontierWorld'):WaitForChild('Round')
    local count=0
    for _, child in ipairs(round:GetChildren()) do if child.Name=='Enemy' then count=count+1 end end
    assert(count<=24, 'active enemies must be capped')
    tick(400)
    assert(resultPhase=='Defeat' and state:GetAttribute('Phase')=='Lobby', 'undefended crystal should lose and return to lobby')
    assert(data.u_1 and data.u_1.matches==1 and data.u_1.wins==0, 'defeat must be saved once')
    print('Server simulation: 16 participants, bot retirement, enemy cap and defeat passed')
elseif arg and arg[1]=='full' then
    tick(1100)
    assert(state:GetAttribute('Phase')=='Lobby', 'complete round should return to lobby')
    assert(highestWave==4 and bossSeen and resultPhase=='Victory', 'full test should defeat the final boss')
    assert(table.concat(cycles,',')=='Day,Night,Day,Night,Day,Night,Day,Night,Day', 'each of the four nights must be separated by day')
    assert(data.u_1 and data.u_1.matches==1 and data.u_1.coins>0, 'result should be saved exactly once')
    assert(player:GetAttribute('Coins')==data.u_1.coins and player:GetAttribute('ProfileStatus')=='Сохранено')
    if arg[2]=='lost-ack' then assert(writes>=2, 'failed acknowledgement must be retried') end
    local balance = player:GetAttribute('Coins')
    remote.OnServerEvent:Fire(player, 'Cosmetic', 'Gold'); tick(0.4)
    assert(player:GetAttribute('OwnGold') and player:GetAttribute('Cosmetic')=='Gold')
    assert(player:GetAttribute('Coins')==balance-60 and character:FindFirstChild('CubicCosmetic'))
    tick(5.2); remote.OnServerEvent:Fire(player, 'Cosmetic', 'Default'); tick(0.4)
    assert(player:GetAttribute('Cosmetic')=='Default' and not character:FindFirstChild('CubicCosmetic'))
    tick(5.2); remote.OnServerEvent:Fire(player, 'Cosmetic', 'Gold'); tick(0.4)
    assert(player:GetAttribute('Coins')==balance-60 and player:GetAttribute('Cosmetic')=='Gold')
    print('Server simulation: full round, reward retry, cosmetic purchase and lobby return passed; highest wave: '..highestWave..'; result: '..tostring(resultPhase))
else
    services.Players.list={}; services.Players.PlayerRemoving:Fire(player)
    tick(10)
    assert(state:GetAttribute('Phase')=='Lobby' and state:GetAttribute('DayNight')=='Day' and services.Lighting.ClockTime==14, 'empty server should stop its match and return to day')
    print('Server simulation: lobby, mining, line of sight, building/removal, tool upgrades, healing, bots and empty-server reset passed')
end
