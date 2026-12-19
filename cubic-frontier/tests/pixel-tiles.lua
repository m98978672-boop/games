-- Ordinary Roblox UI only: no AssetService, image uploads or API switches.
local function signal()
    local result={}
    function result:Connect(fn) self.fn=fn; return {Disconnect=function() result.fn=nil end} end
    function result:Fire() if self.fn then self.fn() end end
    return result
end
local meta,methods={},{}
meta.__index=function(o,k) return methods[k] or o.props[k] end
meta.__newindex=function(o,k,v)
    if k=='Parent' then
        local old=o.props.Parent
        if old then for i,c in ipairs(old.children) do if c==o then table.remove(old.children,i); break end end end
        if v then table.insert(v.children,o) end
    end
    o.props[k]=v
end
local function object(class,name)
    return setmetatable({props={ClassName=class,Name=name or class,Transparency=0,Color={R=111/255,G=120/255,B=117/255},Position={X=0,Y=0,Z=0},Size={X=4,Y=4,Z=4}},children={},attrs={},signals={}},meta)
end
function methods:IsA(k) return self.ClassName==k or k=='BasePart' and self.ClassName=='Part' end
function methods:GetChildren() return self.children end
function methods:GetAttribute(k) return self.attrs[k] end
function methods:GetPropertyChangedSignal(k) self.signals[k]=self.signals[k] or signal();return self.signals[k] end
function methods:Destroy() while #self.children>0 do self.children[#self.children]:Destroy() end; self.Parent=nil; self.destroyed=true end
Instance={new=function(k) return object(k) end}
Vector2={new=function(x,y) return {X=x,Y=y} end}
UDim2={fromOffset=function(x,y) return {X=x,Y=y} end,fromScale=function(x,y) return {X=x,Y=y} end}
Color3={new=function(r,g,b) return {R=r,G=g,B=b} end,fromRGB=function(r,g,b) return {R=r/255,G=g/255,B=b/255} end}
Enum={NormalId={Top='Top',Bottom='Bottom',Front='Front',Back='Back',Left='Left',Right='Right'},SurfaceGuiSizingMode={FixedSize='FixedSize'}}
game={GetService=function() error('pixel patterns must not use AssetService') end}
local art=dofile('src/client/PixelMaterials.lua')
script={Parent={WaitForChild=function(_,name) assert(name=='PixelMaterials');return {Name=name} end}}
require=function(module) assert(module.Name=='PixelMaterials');return art end
local Tiles=dofile('src/client/PixelTiles.lua')
local tiles=Tiles.new();assert(tiles.available)
local round=object('Folder','Round');local voxel=object('Folder','VoxelWorld');voxel.Parent=round
local chunk=object('Folder','Chunk');chunk.Parent=voxel
local blocks={}
for i=1,100 do
    local p=object('Part','VoxelChunk');p.attrs.VoxelChunk=true;p.attrs.VoxelKind='Stone';p.Position={X=i/2,Y=0,Z=0};p.Parent=chunk;blocks[i]=p
end
local camera={CFrame={Position={X=0,Y=10,Z=0}}}
tiles:update(round,camera)
local count=0
for _,b in ipairs(blocks) do if #b.children>0 then count=count+1 end end
assert(count==Tiles.MAX_REBUILDS,'one update must respect rebuild budget')
for _=1,math.ceil(Tiles.MAX_PARTS/Tiles.MAX_REBUILDS)+2 do tiles:update(round,camera) end
count=0
for _,b in ipairs(blocks) do if #b.children>0 then
    count=count+1;assert(#b.children==3,'only camera-facing axes need pixel surfaces')
    for _,face in ipairs(b.children) do
        assert(face.ClassName=='SurfaceGui' and face.CanvasSize.X==16 and face.CanvasSize.Y==16)
        assert(face.SizingMode=='FixedSize' and #face.children>0)
        local actual={}
        local base=assert(face.children[1]);assert(base.Name=='PixelBase')
        for y=0,15 do for x=0,15 do actual[y*16+x]=base.BackgroundColor3 end end
        for _,ink in ipairs(face.children) do
            if ink.Name=='PixelInk' then
                assert(ink.Position.X>=0 and ink.Position.Y>=0 and ink.Position.X+ink.Size.X<=16 and ink.Position.Y+ink.Size.Y<=16,
                    'all marks must align to the 16x16 pixel tile')
                for y=ink.Position.Y,ink.Position.Y+ink.Size.Y-1 do for x=ink.Position.X,ink.Position.X+ink.Size.X-1 do
                    actual[y*16+x]=ink.BackgroundColor3
                end end
            end
        end
        for y=0,15 do for x=0,15 do
            local index=tonumber(art.Stone.rows[y+1]:sub(x+1,x+1))+1
            local expected=art.Stone.palette[index]
            local value=actual[y*16+x]
            assert(math.abs(value.R*255-expected[1])<0.001 and math.abs(value.G*255-expected[2])<0.001 and math.abs(value.B*255-expected[3])<0.001,
                'rendered pixel must match the source PNG artwork')
        end end
    end
end end
assert(count==Tiles.MAX_PARTS,'must respect the nearby part budget')
local original=blocks[1].children[1].children[1].BackgroundColor3
blocks[1].Color=Color3.fromRGB(130,80,50);blocks[1].signals.Color:Fire()
local changed=blocks[1].children[1].children[1].BackgroundColor3
assert(original.R~=changed.R and original.G~=changed.G,'surface colour must follow dust and dirt changes')
-- A large merged part still has one 16x16 tile per four studs, but only a
-- bounded window is drawn to avoid thousands of UI objects on long cave walls.
local large=object('Part','VoxelChunk');large.attrs.VoxelChunk=true;large.attrs.VoxelKind='Dirt'
large.Size={X=16,Y=176,Z=16};large.Position={X=0,Y=-88,Z=0};large.Parent=chunk
camera.CFrame.Position={X=0,Y=-20,Z=0}
for _=1,8 do tiles:update(round,camera) end
assert(#large.children==3,'nearby merged terrain must receive pixel surfaces')
for _,face in ipairs(large.children) do
    assert(face.CanvasSize.X%16==0 and face.CanvasSize.Y%16==0)
    assert(#face.children<=Tiles.MAX_TILES_PER_FACE*40+1,'long faces must respect the tile budget')
end
local old=large.children[2]
camera.CFrame.Position.Y=-52
for _=1,8 do tiles:update(round,camera) end
assert(old.destroyed,'moving underground should retarget the bounded texture window')
camera.CFrame.Position={X=1000,Y=1000,Z=1000};tiles:update(round,camera)
for _,b in ipairs(blocks) do assert(#b.children==0,'distant pixel surfaces must be cleaned up') end
assert(#large.children==0)
tiles:destroy()
-- Verify actual names and attributes select the intended 256-pixel artwork.
local cases={
    {'VoxelChunk','VoxelKind','Top','Grass'}, {'VoxelChunk','VoxelKind','Dirt','Dirt'},
    {'VoxelChunk','VoxelKind','Stone','Stone'}, {'VoxelChunk','VoxelKind','Ore','Ore'},
    {'StoneDeposit','ResourceKind','Stone','Stone'}, {'DirtDeposit','ResourceKind','Dirt','Dirt'},
    {'OreDeposit','ResourceKind','Ore','Ore'}, {'TreeWood','ResourceKind','Wood','Wood'},
    {'TreeLeaf','ResourceKind','Leaf','Leaf'}, {'MobGateBlock','ResourceKind','Stone','Stone'},
    {'Clay1Block','Constructed',true,'Dirt'}, {'Masonry1Block','Constructed',true,'Stone'},
    {'Alloy1Block','Constructed',true,'Reinforced'},
}
for _,case in ipairs(cases) do
    local world=object('Folder','Round');local part=object('Part',case[1]);part.attrs[case[2]]=case[3]
    if case[1]=='VoxelChunk' then part.attrs.VoxelChunk=true end
    part.Color=Color3.fromRGB(table.unpack(art[case[4]].base));part.Parent=world
    local renderer=Tiles.new();local cam={CFrame={Position={X=0,Y=10,Z=0}}};renderer:update(world,cam)
    assert(#part.children==3,case[1]..' is not eligible')
    local face=part.children[1];local image=art[case[4]];local pixels={}
    for i=0,255 do pixels[i]=face.children[1].BackgroundColor3 end
    for _,frame in ipairs(face.children) do if frame.Name=='PixelInk' then
        for y=frame.Position.Y,frame.Position.Y+frame.Size.Y-1 do for x=frame.Position.X,frame.Position.X+frame.Size.X-1 do
            pixels[y*16+x]=frame.BackgroundColor3
        end end
    end end
    for y=0,15 do for x=0,15 do
        local rgb=image.palette[tonumber(image.rows[y+1]:sub(x+1,x+1))+1];local actual=pixels[y*16+x]
        assert(math.abs(actual.R*255-rgb[1])<0.001 and math.abs(actual.G*255-rgb[2])<0.001 and math.abs(actual.B*255-rgb[3])<0.001,case[1]..' uses incorrect image')
    end end
    renderer:destroy();assert(#part.children==0 and not part.signals.Color.fn,'render cleanup must disconnect and destroy')
end
print('Pixel tiles: complete 16x16 source image, exact rendering, bounded updates and no image APIs passed')
