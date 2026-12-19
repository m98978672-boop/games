-- Runtime image and near-camera texture budget under an isolated API stub.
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
function methods:Destroy() self.Parent=nil end
Instance={new=function(k) return object(k) end}
Vector2={new=function(x,y) return {X=x,Y=y} end}
Enum={NormalId={Top=1,Bottom=2,Front=3,Back=4,Left=5,Right=6},ResamplerMode={Pixelated='pixelated'}}
buffer={create=function() return {} end, writeu8=function(b,i,v) b[i]=v end}
Content={fromObject=function(image) return image end}
local image={WritePixelsBuffer=function(self,_,size,data) self.size=size; self.data=data end,Destroy=function(self) self.destroyed=true end}
local enabled=true
game={GetService=function(_,name) assert(name=='AssetService');return {CreateEditableImage=function(_,settings) if not enabled then error('disabled') end;assert(settings.Size.X==16);return image end} end}
local Tiles=dofile('src/client/PixelTiles.lua')
enabled=false; local fallback=Tiles.new(); assert(not fallback.available, 'unavailable image APIs must fall back safely')
enabled=true; local tiles=Tiles.new();assert(tiles.available and image.size.X==16 and image.size.Y==16)
local round=object('Folder','Round');local voxel=object('Folder','VoxelWorld');voxel.Parent=round
local chunk=object('Folder','Chunk');chunk.Parent=voxel
local blocks={}
for i=1,100 do
    local p=object('Part','VoxelChunk');p.attrs.VoxelChunk=true;p.Position={X=i/2,Y=0,Z=0};p.Parent=chunk;blocks[i]=p
end
local camera={CFrame={Position={X=0,Y=0,Z=0}}}
tiles:update(round,camera)
local count=0
for _,b in ipairs(blocks) do if #b.children>0 then
    count=count+1;assert(#b.children==6 and b.children[1].StudsPerTileU==4 and b.children[1].ResampleMode=='pixelated')
end end
assert(count==Tiles.MAX_PARTS,'must respect nearby part budget')
blocks[1].Color='brown';blocks[1].signals.Color:Fire();assert(blocks[1].children[1].Color3=='brown','dust colour changes update tile tint')
camera.CFrame.Position.X=1000;tiles:update(round,camera)
for _,b in ipairs(blocks) do assert(#b.children==0,'distant textures must be cleaned up') end
tiles:destroy();assert(image.destroyed)
print('Pixel tiles: 16x16 image, nearest filtering, fallback, tint and bounded cleanup passed')
