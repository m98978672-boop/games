-- Small UI/bootstrap stub: control flow only, not Roblox layout, rendering or replication.
local now = 20
os.clock = function() return now end
math.clamp = function(x,a,b) return math.max(a,math.min(x,b)) end
warn = function() end
task = {wait=function(t) now=now+(t or 0.1) end, delay=function() end}
local function signal()
    local s = {listeners={}}
    function s:Connect(fn) table.insert(self.listeners,fn); return {Disconnect=function() end} end
    function s:Fire(...) for _,fn in ipairs(self.listeners) do fn(...) end end
    return s
end
local methods, imeta = {}, {}
imeta.__index=function(self,k) return methods[k] or self.props[k] end
imeta.__newindex=function(self,k,v)
    if k=='Parent' then
        local old=self.props.Parent
        if old then for i,c in ipairs(old.children) do if c==self then table.remove(old.children,i); break end end end
        if v then table.insert(v.children,self) end
    end
    self.props[k]=v
end
function methods:GetChildren() return self.children end
function methods:FindFirstChild(name) for _,c in ipairs(self.children) do if c.Name==name then return c end end end
function methods:WaitForChild(name, timeout) local found=self:FindFirstChild(name); if not found and not timeout then error('missing '..name) end; return found end
function methods:Destroy() self.Parent=nil; self.destroyed=true end
function methods:GetAttribute(k) return self.attrs[k] end
function methods:SetAttribute(k,v) self.attrs[k]=v; if self.attrSignals[k] then self.attrSignals[k]:Fire() end; if self.AttributeChanged then self.AttributeChanged:Fire(k) end end
function methods:GetAttributeChangedSignal(k) self.attrSignals[k]=self.attrSignals[k] or signal(); return self.attrSignals[k] end
function methods:GetPropertyChangedSignal(k) return signal() end
function methods:IsA(k) return self.ClassName==k or (k=='GuiButton' and self.ClassName=='TextButton') or (k=='BasePart' and self.ClassName=='Part') end
function methods:GetGuiObjectsAtPosition() return {} end
local sent={}
function methods:FireServer(...) table.insert(sent,{...}) end
local function make(kind,name)
    local o=setmetatable({props={ClassName=kind,Name=name or kind},attrs={},attrSignals={},children={}},imeta)
    if kind=='TextButton' then o.Activated=signal() end
    return o
end
Instance={new=function(kind) return make(kind) end}
Vector2={new=function(x,y) return {X=x,Y=y} end}
local vmeta={}
vmeta.__mul=function(v,n) return Vector3.new(v.X*n,v.Y*n,v.Z*n) end
vmeta.__add=function(a,b) return Vector3.new(a.X+b.X,a.Y+b.Y,a.Z+b.Z) end
vmeta.__sub=function(a,b) return Vector3.new(a.X-b.X,a.Y-b.Y,a.Z-b.Z) end
Vector3={new=function(x,y,z) return setmetatable({X=x,Y=y,Z=z},vmeta) end}
RaycastParams={new=function() return {} end}
UDim={new=function(...) return {...} end}
UDim2={new=function(...) return {...} end,fromScale=function(...) return {...} end,fromOffset=function(...) return {...} end}
Color3={fromRGB=function(...) return {...} end}
TweenInfo={new=function(...) return {...} end}
Enum=setmetatable({}, {__index=function(t,k) local v=setmetatable({}, {__index=function(_,n) return n end}); rawset(t,k,v); return v end})
local services={}
for _,name in ipairs({'Players','ReplicatedStorage','UserInputService','RunService','TweenService','Workspace'}) do services[name]=make(name) end
services.TweenService.Create=function() return {Play=function() end} end
services.UserInputService.TouchEnabled=false; services.UserInputService.MouseEnabled=true; services.UserInputService.InputBegan=signal(); services.UserInputService.InputEnded=signal()
services.UserInputService.GetMouseLocation=function() return Vector2.new(0,0) end
services.RunService.RenderStepped=signal()
local camera=make('Camera'); camera.ViewportSize=Vector2.new(1024,768)
camera.ScreenPointToRay=function() return {Origin=Vector3.new(0,0,0), Direction=Vector3.new(0,0,-1)} end
services.Workspace.CurrentCamera=camera
services.Workspace.Raycast=function(self) return self.nextRayHit end
local player=make('Player'); services.Players.LocalPlayer=player
local playerGui=make('PlayerGui'); playerGui.Parent=player
local boot=make('ScreenGui','CubicBoot'); boot.Parent=playerGui
local status=make('TextLabel','Status'); status.Parent=boot
local shared=make('Folder','Shared'); shared.Parent=services.ReplicatedStorage
local rules=make('ModuleScript','Rules'); rules.Parent=shared
local voxels=make('ModuleScript','VoxelGrid'); voxels.Parent=shared
local remote=make('RemoteEvent','CubicAction'); remote.OnClientEvent=signal(); remote.Parent=services.ReplicatedStorage
local state=make('Folder','CubicState'); state.AttributeChanged=signal(); state.Parent=services.ReplicatedStorage
state:SetAttribute('ServerReady',true)
if arg and arg[1]=='no-server' then remote.Parent=nil end
if arg and arg[1]=='no-state' then state.Parent=nil end
if arg and arg[1]=='not-ready' then state:SetAttribute('ServerReady',false) end
if arg and arg[1]=='no-rules' then rules.Parent=nil end
local visuals=make('ModuleScript','Visuals')
script={Parent={WaitForChild=function(_,name) assert(name=='Visuals'); return visuals end}}
require=function(module)
    if module.Name=='Rules' then
        if arg and arg[1]=='broken-rules' then error('intentional module failure') end
        return dofile('src/shared/Rules.lua')
    end
    if module.Name=='VoxelGrid' then return dofile('src/shared/VoxelGrid.lua') end
    if module.Name=='Visuals' then return {start=function() return {play=function() end} end} end
    error('unexpected module')
end
game={GetService=function(_,name) return assert(services[name],name) end}
dofile('src/client/Main.client.lua')
if arg and arg[1] then
    assert(not boot.destroyed and status.Text and status.Text:find('ИГРА НЕ ЗАПУСТИЛАСЬ',1,true), 'startup failure must remain visible')
    assert(not playerGui:FindFirstChild('CubicFrontierUI'), 'UI must not pretend startup succeeded')
    print('Client bootstrap: startup failure is visible passed')
    return
end
assert(boot.destroyed, 'startup banner must clear after UI initialization')
local gui=assert(playerGui:FindFirstChild('CubicFrontierUI'))
local lobby=assert(gui:FindFirstChild('LobbyOverlay'))
local hud=assert(gui:FindFirstChild('GameHUD'))
assert(lobby.Visible and not hud.Visible, 'player must begin in the lobby')
local function search(node)
    if node.ClassName=='TextButton' and node.Text and node.Text:find('НАЧАТЬ ИГРУ',1,true) then return node end
    for _,child in ipairs(node:GetChildren()) do local found=search(child); if found then return found end end
end
local join=assert(search(lobby),'missing join button'); join.Activated:Fire()
assert(sent[1] and sent[1][1]=='Join' and sent[1][2]=='Survival', 'join button must start survival by default')
player:SetAttribute('InMatch',true)
assert(not lobby.Visible and hud.Visible, 'HUD must appear after the server joins the player')
local function findText(node, fragment)
    if node.ClassName=='TextLabel' and node.Text and node.Text:find(fragment,1,true) then return true end
    for _,child in ipairs(node:GetChildren()) do if findText(child, fragment) then return true end end
    return false
end
state:SetAttribute('Phase','Preparation'); assert(findText(hud,'ДЕНЬ'), 'preparation must be identified as daytime')
state:SetAttribute('Wave',1); state:SetAttribute('Phase','Wave'); assert(findText(hud,'НОЧЬ 1'), 'wave must be identified as nighttime')
local deposit=make('Part','StoneDeposit'); deposit.Position=Vector3.new(-36,4,-28)
deposit:SetAttribute('ResourceKind','Stone'); deposit:SetAttribute('Remaining',90); deposit:SetAttribute('Capacity',90)
services.Workspace.nextRayHit={Instance=deposit}
local click={UserInputType=Enum.UserInputType.MouseButton1,Position=Vector2.new(200,200)}
services.UserInputService.InputBegan:Fire(click,false)
assert(sent[2] and sent[2][1]=='Mine' and sent[2][2]==-36 and sent[2][3]==4 and sent[2][4]==-28, 'click on a resource must mine the aimed node')
now=now+0.8; services.RunService.RenderStepped:Fire(0.11)
assert(sent[3] and sent[3][1]=='Mine', 'held mouse should repeat mining at a bounded rate')
services.UserInputService.InputEnded:Fire(click)
now=now+0.8; services.RunService.RenderStepped:Fire(0.11)
assert(#sent==3, 'releasing the mouse must stop mining')
local touch={UserInputType=Enum.UserInputType.Touch,Position=Vector2.new(200,200)}
services.UserInputService.InputBegan:Fire(touch,false)
local function findMine(node)
    if node.ClassName=='TextButton' and node.Text and node.Text:find('ДОБЫТЬ',1,true) then return node end
    for _,child in ipairs(node:GetChildren()) do local found=findMine(child); if found then return found end end
end
assert(findMine(hud),'missing mobile mine button').Activated:Fire()
assert(sent[4] and sent[4][1]=='Mine' and sent[4][2]==-36, 'mobile mine button must use the selected node')
local voxel=make('Part','VoxelChunk'); voxel:SetAttribute('VoxelChunk',true)
services.Workspace.nextRayHit={Instance=voxel,Position=Vector3.new(66,0,-14),Normal=Vector3.new(0,1,0)}
services.UserInputService.InputBegan:Fire(click,false)
assert(sent[5] and sent[5][1]=='MineVoxel' and sent[5][2]==53 and sent[5][3]==0 and sent[5][4]==33, 'click should identify the surface voxel')
now=now+0.8; services.RunService.RenderStepped:Fire(0.11)
assert(sent[6] and sent[6][1]=='MineVoxel', 'held input must repeat voxel mining')
services.UserInputService.InputEnded:Fire(click)
local function findBuild(node)
    if node.ClassName=='TextButton' and node.Text=='ПОСТАВИТЬ' then return node end
    for _,child in ipairs(node:GetChildren()) do local found=findBuild(child); if found then return found end end
end
assert(findBuild(hud),'missing build button').Activated:Fire()
assert(sent[7] and sent[7][1]=='Place' and sent[7][3]==68 and sent[7][4]==2 and sent[7][5]==-12,
    'building target must remain available while aiming at terrain')
local inventory=assert(hud:FindFirstChild('Inventory'))
local recipeList=assert(inventory:FindFirstChild('RecipeList'))
local rows=0
for _,child in ipairs(recipeList:GetChildren()) do if child.Name:find('Recipe',1,true)==1 then rows=rows+1 end end
assert(rows==117,'inventory must show all 117 crafting recipes')
local function buttonNamed(node,name)
    if node.ClassName=='TextButton' and node.Text==name then return node end
    for _,child in ipairs(node:GetChildren()) do local found=buttonNamed(child,name); if found then return found end end
end
assert(buttonNamed(hud,'ИНВЕНТАРЬ')).Activated:Fire(); assert(inventory.Visible)
local gearrow=assert(recipeList:FindFirstChild('RecipePick1'))
local blockrow=assert(recipeList:FindFirstChild('RecipeClay1'))
assert(buttonNamed(inventory,'СНАРЯЖЕНИЕ')).Activated:Fire()
assert(gearrow.Visible and not blockrow.Visible,'equipment filter must hide blocks')
assert(buttonNamed(inventory,'БЛОКИ')).Activated:Fire()
assert(not gearrow.Visible and blockrow.Visible,'blocks filter must hide equipment')
assert(buttonNamed(inventory,'ВСЕ')).Activated:Fire()
assert(gearrow.Visible and blockrow.Visible,'all filter must show both kinds')
assert(buttonNamed(gearrow,'СОЗДАТЬ')).Activated:Fire()
assert(sent[8] and sent[8][1]=='Craft' and sent[8][2]=='Pick1')
assert(buttonNamed(gearrow,'ПРИМЕНИТЬ\n0')).Activated:Fire()
assert(sent[9] and sent[9][1]=='UseCraft' and sent[9][2]=='Pick1')
local row=assert(recipeList:FindFirstChild('RecipeClay1'))
assert(buttonNamed(row,'СОЗДАТЬ')).Activated:Fire()
assert(sent[10] and sent[10][1]=='Craft' and sent[10][2]=='Clay1')
assert(buttonNamed(row,'ВЫБРАТЬ\n0')).Activated:Fire(); assert(not inventory.Visible)
assert(buttonNamed(hud,'4\nОбычный глиняный блок')).Activated:Fire()
assert(findBuild(hud)).Activated:Fire()
assert(sent[11] and sent[11][1]=='Place' and sent[11][2]=='Clay1','crafted block must be usable from slot 4')
assert(buttonNamed(hud,'ЛОББИ')).Activated:Fire()
assert(sent[12] and sent[12][1]=='Leave','lobby navigation must send a leave request')
print('Client bootstrap: lobby, eight-slot hotbar, inventory recipes, resource and voxel mining passed')
