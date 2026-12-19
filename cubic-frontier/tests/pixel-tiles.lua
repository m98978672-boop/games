-- Ordinary Roblox UI only: no AssetService, image uploads or API switches.
local function signal()
    local result={}
    function result:Connect(fn) self.fn=fn; return {Disconnect=function() result.fn=nil end} end
    function result:Fire() if self.fn then self.fn() end end
    return result
end
local meta,methods={},{}
meta.__index=function(o,k)
    if k=='CFrame' then return {PointToObjectSpace=function(_,c)
        if o.props.localPosition then return o.props.localPosition end
        local p=o.props.Position;return {X=c.X-p.X,Y=c.Y-p.Y,Z=c.Z-p.Z}
    end} end
    return methods[k] or o.props[k]
end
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
for _=1,math.ceil(Tiles.LIMITS.terrain/Tiles.MAX_REBUILDS)+2 do tiles:update(round,camera) end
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
assert(count==Tiles.LIMITS.terrain,'must respect the terrain quota')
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
    {'OreDeposit','ResourceKind','Ore','Ore'}, {'TreeWood','ResourceKind','Wood','WoodTop'},
    {'TreeLeaf','ResourceKind','Leaf','Leaf'}, {'MobGateBlock','ResourceKind','Stone','Brick'},
    {'Clay1Block','Constructed',true,'Dirt'}, {'Masonry1Block','Constructed',true,'Brick'},
    {'Alloy1Block','Constructed',true,'Reinforced'},
}
for _,case in ipairs(cases) do
    local world=object('Folder','Round');local part=object('Part',case[1]);part.attrs[case[2]]=case[3]
    if case[1]=='VoxelChunk' then
        part.attrs.VoxelChunk=true
        local vw=object('Folder','VoxelWorld');vw.Parent=world
        local ch=object('Folder','Chunk');ch.Parent=vw;part.Parent=ch
    else part.Parent=world end
    part.Color=Color3.fromRGB(table.unpack(art[case[4]].base))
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
-- Mixed environments, characters and all 20 materials are tested in one scene.
local function checkImage(face,name)
    local image=art[name];local pixels={}
    assert(face and face.CanvasSize.X==16 and face.CanvasSize.Y==16,name..' must fit one tile')
    for i=0,255 do pixels[i]=face.children[1].BackgroundColor3 end
    for _,frame in ipairs(face.children) do if frame.Name=='PixelInk' then
        for y=frame.Position.Y,frame.Position.Y+frame.Size.Y-1 do for x=frame.Position.X,frame.Position.X+frame.Size.X-1 do
            pixels[y*16+x]=frame.BackgroundColor3
        end end
    end end
    for y=0,15 do for x=0,15 do
        local rgb=image.palette[tonumber(image.rows[y+1]:sub(x+1,x+1))+1]; local color=pixels[y*16+x]
        assert(math.abs(color.R*255-rgb[1])<0.001 and math.abs(color.G*255-rgb[2])<0.001 and math.abs(color.B*255-rgb[3])<0.001,name..' pixel mismatch')
    end end
end
local scene=object('Folder','Scenery');local mix=object('Folder','Round')
local sceneryCases={{'LobbyPath','Cobble'},{'IdeaStandBoard','Planks'},{'VoxelWall','Bedrock'},{'LobbyPillar','Brick'}}
local sceneParts={}
for _,case in ipairs(sceneryCases) do
    local p=object('Part',case[1]); p.Color=Color3.fromRGB(table.unpack(art[case[2]].base));p.Parent=scene;sceneParts[#sceneParts+1]=p
end
local crystal=object('Part','Crystal');crystal.Color=Color3.fromRGB(table.unpack(art.Crystal.base));crystal.Parent=mix
local beacon=object('Part','HealingBeacon');beacon.Color=Color3.fromRGB(table.unpack(art.Crystal.base));beacon.Parent=mix
local actorCases={{'Zombie','Zombie'},{'Skeleton','Skeleton'},{'Creeper','Creeper'},{'Boss','Boss'}}
local actorParts={}
for _,case in ipairs(actorCases) do
    local npc=object('Model','Enemy');npc.attrs.MobKind=case[1];npc.Parent=mix
    local body=object('Part','Body');body.Color=Color3.fromRGB(128,128,128);body.Parent=npc
    local head=object('Part','Head');head.Parent=npc
    actorParts[#actorParts+1]={body=body,head=head,pattern=case[2]}
end
local ally=object('Model','AllyBot');ally.Parent=mix
local allyBody=object('Part','Body');allyBody.Color=Color3.fromRGB(128,128,128);allyBody.Parent=ally
local allyArm=object('Part','LeftArm');allyArm.Color=Color3.fromRGB(128,128,128);allyArm.Parent=ally
local other=object('Model','OtherPlayer')
local otherBody=object('Part','Torso');otherBody.Color=Color3.fromRGB(128,128,128);otherBody.Parent=other
local otherHead=object('Part','Head');otherHead.Parent=other
local renderer=Tiles.new();local cam={CFrame={Position={X=0,Y=10,Z=0}}}
for _=1,12 do renderer:update(mix,cam,scene,{other}) end
for i,case in ipairs(sceneryCases) do checkImage(sceneParts[i].children[1],case[2]) end
checkImage(crystal.children[1],'Crystal');checkImage(beacon.children[1],'Crystal')
for _,entry in ipairs(actorParts) do checkImage(entry.body.children[1],entry.pattern);assert(#entry.head.children==0,'enemy faces must remain visible') end
checkImage(allyBody.children[1],'Cloth');checkImage(allyArm.children[1],'Skin')
checkImage(otherBody.children[1],'Cloth');assert(#otherHead.children==0,'player face must remain visible')
-- Grass side and log end must select different images than the top/side.
local top=object('Part','VoxelChunk');top.attrs.VoxelKind='Top';top.attrs.VoxelChunk=true;top.Color=Color3.fromRGB(table.unpack(art.Grass.base))
local vw=object('Folder','VoxelWorld');vw.Parent=mix;local ch=object('Folder','Chunk');ch.Parent=vw;top.Parent=ch
local wood=object('Part','TreeWood');wood.attrs.ResourceKind='Wood';wood.Color=Color3.fromRGB(table.unpack(art.Wood.base));wood.Parent=mix
for _=1,8 do renderer:update(mix,cam,scene,{other}) end
checkImage(top.children[1],'Grass');checkImage(top.children[2],'GrassSide')
checkImage(wood.children[1],'WoodTop');checkImage(wood.children[2],'Wood')
-- Local camera coordinates, not world coordinates, choose rotated faces.
crystal.localPosition={X=-10,Y=-10,Z=-10};for _=1,8 do renderer:update(mix,cam,scene,{other}) end
assert(crystal.children[1].Face=='Bottom' and crystal.children[2].Face=='Front' and crystal.children[3].Face=='Left','rotated parts use local face coordinates')
assert(renderer.frameCount<=Tiles.MAX_FRAMES)
for group,count in pairs(renderer.framesByGroup) do assert(count<=Tiles.FRAME_LIMITS[group],group..' frame cap exceeded') end
-- Removing a character or a scenery group must remove frames and connections.
renderer:update(mix,cam,nil,{})
assert(#otherBody.children==0 and not otherBody.signals.Color.fn and #sceneParts[1].children==0,'unselected characters and scenery must be cleaned')
renderer:destroy();assert(renderer.frameCount==0)
-- Crowded, simultaneous groups retain independent quotas instead of letting
-- terrain or moving entities starve everything else.
local crowded=object('Folder','Round');local terrain=object('Folder','VoxelWorld');terrain.Parent=crowded
local cc=object('Folder','Chunk');cc.Parent=terrain
local map=object('Folder','Scenery')
for i=1,30 do
    local block=object('Part','VoxelChunk');block.attrs.VoxelChunk=true;block.attrs.VoxelKind='Stone';block.Position={X=i/10,Y=0,Z=0};block.Parent=cc
    local built=object('Part','StoneBlock');built.attrs.Constructed=true;built.Position={X=i/10,Y=0,Z=0};built.Parent=crowded
    local mapPart=object('Part','LobbyPillar');mapPart.Position={X=i/10,Y=0,Z=0};mapPart.Parent=map
    local bot=object('Model','AllyBot');bot.Parent=crowded
    local body=object('Part','Body');body.Position={X=i/10,Y=0,Z=0};body.Parent=bot
end
local stress=Tiles.new();cam.CFrame.Position={X=0,Y=10,Z=0}
for _=1,20 do stress:update(crowded,cam,map,{}) end
local counts={terrain=0,objects=0,scenery=0,actors=0}
for _,record in pairs(stress.active) do counts[record.category]=counts[record.category]+1 end
for category,limit in pairs(Tiles.LIMITS) do
    assert(counts[category]==limit,category..' must receive its reserved quota in a mixed scene')
    assert(stress.framesByGroup[category]<=Tiles.FRAME_LIMITS[category],category..' exceeds frame budget')
end
assert(stress.frameCount<=Tiles.MAX_FRAMES)
stress:update(nil,nil,nil,nil);assert(stress.frameCount==0,'loss of camera/world must release every UI frame')
stress:destroy()
print('Pixel tiles: 16x16 rendering, scenery, NPCs, players, rotated faces, quotas and cleanup passed')
