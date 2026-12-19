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
    return setmetatable({props={ClassName=class,Name=name or class,Transparency=0,Color='green',Position={X=0,Y=0,Z=0},Size={X=4,Y=4,Z=4}},children={},attrs={},signals={}},meta)
end
function methods:IsA(k) return self.ClassName==k or k=='BasePart' and self.ClassName=='Part' end
function methods:GetChildren() return self.children end
function methods:GetAttribute(k) return self.attrs[k] end
function methods:GetPropertyChangedSignal(k) self.signals[k]=self.signals[k] or signal();return self.signals[k] end
function methods:Destroy() while #self.children>0 do self.children[#self.children]:Destroy() end; self.Parent=nil; self.destroyed=true end
Instance={new=function(k) return object(k) end}
Vector2={new=function(x,y) return {X=x,Y=y} end}
UDim2={fromOffset=function(x,y) return {X=x,Y=y} end,fromScale=function(x,y) return {X=x,Y=y} end}
Color3={fromRGB=function(r,g,b) return {R=r,G=g,B=b} end}
Enum={NormalId={Top='Top',Bottom='Bottom',Front='Front',Back='Back',Left='Left',Right='Right'},SurfaceGuiSizingMode={FixedSize='FixedSize'}}
game={GetService=function() error('pixel patterns must not use AssetService') end}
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
for _=1,16 do tiles:update(round,camera) end
count=0
for _,b in ipairs(blocks) do if #b.children>0 then
    count=count+1;assert(#b.children==3,'only camera-facing axes need pixel surfaces')
    for _,face in ipairs(b.children) do
        assert(face.ClassName=='SurfaceGui' and face.CanvasSize.X==16 and face.CanvasSize.Y==16)
        assert(face.SizingMode=='FixedSize' and #face.children>0)
        for _,ink in ipairs(face.children) do
            if ink.Name=='PixelBase' then assert(ink.BackgroundColor3=='green')
            else assert(ink.Position.X>=0 and ink.Position.Y>=0 and ink.Position.X+ink.Size.X<=16 and ink.Position.Y+ink.Size.Y<=16,
                'all marks must align to the 16x16 pixel tile') end
        end
    end
end end
assert(count==Tiles.MAX_PARTS,'must respect the nearby part budget')
blocks[1].Color='brown';blocks[1].signals.Color:Fire()
assert(blocks[1].children[1].children[1].BackgroundColor3=='brown','surface colour must follow dust and dirt changes')
-- A large merged part still has one 16x16 tile per four studs, but only a
-- bounded window is drawn to avoid thousands of UI objects on long cave walls.
local large=object('Part','VoxelChunk');large.attrs.VoxelChunk=true;large.attrs.VoxelKind='Dirt'
large.Size={X=16,Y=176,Z=16};large.Position={X=0,Y=-88,Z=0};large.Parent=chunk
camera.CFrame.Position={X=0,Y=-20,Z=0}
for _=1,8 do tiles:update(round,camera) end
assert(#large.children==3,'nearby merged terrain must receive pixel surfaces')
for _,face in ipairs(large.children) do
    assert(face.CanvasSize.X%16==0 and face.CanvasSize.Y%16==0)
    assert(#face.children<=Tiles.MAX_TILES_PER_FACE*16+1,'long faces must respect the tile budget')
end
local old=large.children[2]
camera.CFrame.Position.Y=-52
for _=1,8 do tiles:update(round,camera) end
assert(old.destroyed,'moving underground should retarget the bounded texture window')
camera.CFrame.Position={X=1000,Y=1000,Z=1000};tiles:update(round,camera)
for _,b in ipairs(blocks) do assert(#b.children==0,'distant pixel surfaces must be cleaned up') end
assert(#large.children==0)
tiles:destroy()
print('Pixel tiles: 16x16 UI patterns, tiled voxel scale, bounded updates and no image APIs passed')
