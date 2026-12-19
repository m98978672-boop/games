-- Exercises the client presentation controller against a deliberately small API stub.
local now = 10
os.clock = function() return now end
math.clamp = function(x,a,b) return math.max(a,math.min(x,b)) end
local vmeta = {}
vmeta.__index = function(v,k) if k=='Magnitude' then return math.sqrt(v.X*v.X+v.Y*v.Y+v.Z*v.Z) end end
vmeta.__add = function(a,b) return Vector3.new(a.X+b.X,a.Y+b.Y,a.Z+b.Z) end
vmeta.__sub = function(a,b) return Vector3.new(a.X-b.X,a.Y-b.Y,a.Z-b.Z) end
Vector3 = {new = function(x,y,z) return setmetatable({X=x,Y=y,Z=z},vmeta) end}
local cfmeta
cfmeta = {__mul=function(a,b) return setmetatable({Position=a.Position},cfmeta) end}
CFrame = {new=function(a,b,c) return setmetatable({Position=type(a)=='table' and a or Vector3.new(a,b,c)},cfmeta) end,
    Angles=function() return setmetatable({Position=Vector3.new(0,0,0)},cfmeta) end}
Vector2 = {new=function(x,y) return {X=x,Y=y} end}
Color3 = {fromRGB=function(...) return {...} end}
NumberRange = {new=function(...) return {...} end}
NumberSequence = {new=function(...) return {...} end}
ColorSequence = {new=function(...) return {...} end}
UDim2 = {fromOffset=function(...) return {...} end,fromScale=function(...) return {...} end}
TweenInfo = {new=function(...) return {...} end}
Enum = setmetatable({}, {__index=function(t,k) local v=setmetatable({}, {__index=function(_,n) return n end}); rawset(t,k,v); return v end})
local function signal()
    local s={listeners={}}
    function s:Connect(fn) local rec={fn=fn}; table.insert(self.listeners,rec); return {Disconnect=function() rec.fn=nil end} end
    function s:Fire(...) for _,rec in ipairs(self.listeners) do if rec.fn then rec.fn(...) end end end
    return s
end
local created, emitted, tweens, scheduled = {}, 0, 0, 0
local methods = {}
function methods:IsA(kind) return self.ClassName==kind or (kind=='BasePart' and self.ClassName=='Part') end
function methods:FindFirstChild(name) return self.children and self.children[name] end
function methods:WaitForChild(name) return assert(self:FindFirstChild(name), name) end
function methods:GetChildren() local list={}; for _,v in pairs(self.children or {}) do table.insert(list,v) end; return list end
function methods:GetAttribute(name) return self.attrs and self.attrs[name] end
function methods:Emit(count) emitted=emitted+count end
function methods:Destroy() self.Parent=nil; self.destroyed=true end
local function object(class,name)
    return setmetatable({ClassName=class,Name=name or class,children={},attrs={}}, {__index=methods})
end
Instance={new=function(class) local o=object(class); table.insert(created,o); return o end}
local workspace=object('Workspace')
workspace.CurrentCamera={CFrame=CFrame.new(0,6,0)}
local world=object('Folder','CubicFrontierWorld'); workspace.children[world.Name]=world
local round=object('Folder','Round'); round.Parent=world; world.children.Round=round
local scenery=object('Folder','Scenery'); scenery.Parent=world;world.children.Scenery=scenery
round.ChildAdded, round.ChildRemoved=signal(),signal()
local model=object('Model','AllyBot'); model.Parent=round; round.children.Bot=model
for _,name in ipairs({'Body','Head','LeftArm','RightArm','LeftLeg','RightLeg'}) do
    local p=object('Part',name); p.Position=Vector3.new(0,3,0); p.CFrame=CFrame.new(p.Position); model.children[name]=p
end
local crystal=object('Part','Crystal'); crystal.Parent=round; round.children.Crystal=crystal
local shared=object('Folder','Shared'); shared.children.VisualMath=object('ModuleScript','VisualMath')
local storage=object('ReplicatedStorage'); storage.children.Shared=shared
local frame=signal()
local roster,textureCalls={},{}
local services={Workspace=workspace,Players={GetPlayers=function() return roster end},RunService={RenderStepped=frame},ReplicatedStorage=storage,
    TweenService={Create=function(_,target,info,props) return {Play=function() tweens=tweens+1 end} end},
    Debris={AddItem=function(_,part,lifetime) assert(lifetime>0); scheduled=scheduled+1 end}}
game={GetService=function(_,name) return assert(services[name],name) end}
script={Parent={WaitForChild=function(_,name) assert(name=='PixelTiles'); return {Name=name} end}}
require=function(module)
    if module.Name=='VisualMath' then return dofile('src/shared/VisualMath.lua') end
    if module.Name=='PixelTiles' then return {new=function() return {available=true,update=function(_,r,c,s,characters) textureCalls[#textureCalls+1]={round=r,camera=c,scenery=s,characters=characters} end} end} end
    error('unknown module')
end
local player=object('Player'); player.attrs.InMatch=true
player.Character=object('Model','LocalCharacter')
local localHead=object('Part','Head');localHead.Position=Vector3.new(0,1,0);player.Character.children.Head=localHead
local other=object('Player');other.Character=object('Model','OtherCharacter')
roster={player,other}
local level=1
local visuals=dofile('src/client/Visuals.lua').start(player,function() return level end)
local original=model.children.LeftLeg.CFrame
frame:Fire(0.5)
assert(#textureCalls==1 and textureCalls[1].round==round and textureCalls[1].scenery==scenery and #textureCalls[1].characters==2 and textureCalls[1].characters[1]==player.Character and textureCalls[1].characters[2]==other.Character, 'renderer receives scenery, remote characters and local character in third person')
assert(model.children.LeftLeg.CFrame ~= original, 'nearby NPC must be animated')
localHead.Position=Vector3.new(0,6,0);frame:Fire(0.5)
assert(#textureCalls[2].characters==1 and textureCalls[2].characters[1]==other.Character,'local character must be excluded in first person')
local before=model.children.RightArm.CFrame
model.attrs.Swing=1; model.children.Body.Position=Vector3.new(1,3,0)
now=now+0.1; frame:Fire(0.1)
assert(model.children.RightArm.CFrame ~= before, 'movement and swing update the local pose')
visuals.play('Hit',Vector3.new(0,3,0),25)
visuals.play('BossPulse',Vector3.new(0,0,0))
visuals.play('MineFX',Vector3.new(0,0,0),'Ore')
assert(emitted > 0 and tweens >= 3 and scheduled >= 4, 'effects should emit, tween and clean up')
local count=emitted
level=0; visuals.play('BuildFX',Vector3.new(0,0,0),'Dirt')
assert(emitted==count, 'disabled effects must not emit')
level=2; visuals.play('BuildFX',Vector3.new(1000,0,0),'Dirt')
assert(emitted==count, 'distant effects must be culled')
player.attrs.InMatch=false; visuals.play('BuildFX',Vector3.new(0,0,0),'Dirt')
assert(emitted==count, 'lobby players must not see round effects')
player.attrs.InMatch=true
for _=1,100 do visuals.play('BlockHit',Vector3.new(0,0,0)) end
assert(emitted-count < 150, 'effect burst must be bounded')
print('Visual controller: pose, effects, culling, disable and budget passed')
