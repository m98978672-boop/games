-- Original 16x16 artwork drawn with ordinary UI, without uploaded images.
-- Coverage is local and budgeted; this is presentation only, never physics.
local PixelMaterials = require(script.Parent:WaitForChild("PixelMaterials"))
local PixelTiles = {}
PixelTiles.LIMITS = {terrain=18, objects=10, scenery=8, actors=12}
PixelTiles.MAX_PARTS = 48
PixelTiles.MAX_REBUILDS = 6
PixelTiles.MAX_TILES_PER_FACE = 16
PixelTiles.MAX_FRAMES = 10000
PixelTiles.FRAME_LIMITS = {terrain=5000, objects=1800, scenery=1800, actors=1400}

local sceneryArt = {
    ArenaGround="Dirt", GrassTop="Grass", GrassTile="Grass", HillBase="Dirt", HillMiddle="Stone", HillTop="Grass",
    VoxelBedrock="Bedrock", VoxelWall="Bedrock", BaseFloor="Brick", CornerStone="Brick",
    LobbyBase="Dirt", LobbyGrass="Grass", LobbyTile="Grass", LobbySpawn="Grass", LobbyPath="Cobble",
    LobbyPillar="Brick", PillarLight="Crystal", LobbyShrub="Leaf", TreeTrunk="Wood", TreeLeaves="Leaf",
    IdeaStandBase="Reinforced", IdeaStandPost="Wood", IdeaStandBoard="Planks",
}
local actorParts = {Body=true, Torso=true, LeftArm=true, RightArm=true, LeftLeg=true, RightLeg=true, RearLeg=true,
    ["Left Arm"]=true, ["Right Arm"]=true, ["Left Leg"]=true, ["Right Leg"]=true}
local function patternName(part, face, category)
    local kind = part:GetAttribute("VoxelKind") or part:GetAttribute("ResourceKind")
    local name
    if category=="actors" then
        local model=part.Parent
        local mob=model and model:GetAttribute("MobKind")
        if mob=="Zombie" or mob=="Skeleton" or mob=="Creeper" or mob=="Boss" then name=mob
        elseif part.Name=="LeftArm" or part.Name=="RightArm" or part.Name=="Left Arm" or part.Name=="Right Arm" then name="Skin"
        else name="Cloth" end
    elseif category=="scenery" then name=sceneryArt[part.Name]
    elseif kind=="Top" then name="Grass"
    elseif kind=="Dirt" or kind=="Ore" or kind=="Wood" or kind=="Leaf" then name=kind
    elseif part.Name=="TreeWood" then name="Wood"
    elseif part.Name=="TreeLeaf" then name="Leaf"
    elseif part.Name=="Crystal" or part.Name=="HealingBeacon" then name="Crystal"
    elseif part.Name=="CrystalPedestal" or part.Name=="MobGateBlock" then name="Brick"
    elseif part.Name:sub(1,4)=="Clay" or part.Name=="DirtBlock" then name="Dirt"
    elseif part.Name:sub(1,7)=="Masonry" then name="Brick"
    elseif part.Name:sub(1,5)=="Alloy" or part.Name=="ReinforcedBlock" then name="Reinforced"
    else name="Stone" end
    if name=="Grass" and face~=Enum.NormalId.Top and face~=Enum.NormalId.Bottom then return "GrassSide" end
    if name=="Wood" and (face==Enum.NormalId.Top or face==Enum.NormalId.Bottom) then return "WoodTop" end
    return name
end
local function pixelColor(part, material, colorIndex)
    local rgb, ref = material.palette[colorIndex], material.base
    if material==PixelMaterials.GrassSide then ref=PixelMaterials.Grass.base end
    if part.Name=="OreDeposit" then return Color3.fromRGB(rgb[1],rgb[2],rgb[3]) end
    local tint=part.Color
    return Color3.new(math.min(1,tint.R*rgb[1]/ref[1]),math.min(1,tint.G*rgb[2]/ref[2]),math.min(1,tint.B*rgb[3]/ref[3]))
end
local function facePlan(part, camera)
    -- CFrame conversion handles rotated crystals and moving character limbs.
    local c,s=part.CFrame:PointToObjectSpace(camera.CFrame.Position),part.Size
    local function plan(face,width,height,u,v)
        local w=math.max(1,math.floor(width/4+0.5))
        local h=math.max(1,math.floor(height/4+0.5))
        local cols,rows=math.min(4,w),math.min(4,h)
        local x=math.max(0,math.min(w-cols,math.floor((u+width/2)/4)-math.floor(cols/2)))
        local y=math.max(0,math.min(h-rows,math.floor((v+height/2)/4)-math.floor(rows/2)))
        return {face=face,w=w,h=h,x=x,y=y,cols=cols,rows=rows}
    end
    return {
        plan(c.Y>=0 and Enum.NormalId.Top or Enum.NormalId.Bottom,s.X,s.Z,c.X,c.Z),
        plan(c.Z>=0 and Enum.NormalId.Back or Enum.NormalId.Front,s.X,s.Y,c.X,-c.Y),
        plan(c.X>=0 and Enum.NormalId.Right or Enum.NormalId.Left,s.Z,s.Y,c.Z,-c.Y),
    }
end
local function prepare(part,camera,category)
    local plans=facePlan(part,camera)
    local result,cost={},0
    for _,p in ipairs(plans) do
        local name=patternName(part,p.face,category)
        p.material=assert(PixelMaterials[name],"missing pixel material "..tostring(name))
        p.rectangles,p.background=PixelMaterials.rectangles(p.material)
        cost=cost+1+p.rows*p.cols*#p.rectangles
        result[#result+1]=tostring(p.face)..":"..p.w..":"..p.h..":"..p.x..":"..p.y..":"..name
    end
    return plans,table.concat(result,"|"),cost
end
function PixelTiles.new()
    local self={active={},available=true,frameCount=0,framesByGroup={terrain=0,objects=0,scenery=0,actors=0},turn=0}
    local function clear(part)
        local record=self.active[part]
        if not record then return end
        if record.colorChanged then record.colorChanged:Disconnect() end
        for _,surface in ipairs(record.surfaces) do surface:Destroy() end
        self.frameCount=self.frameCount-record.cost
        self.framesByGroup[record.category]=self.framesByGroup[record.category]-record.cost
        self.active[part]=nil
    end
    local function add(part,plans,key,cost,category)
        local record={surfaces={},colored={},signature=key,cost=cost,category=category}
        self.active[part]=record; self.frameCount=self.frameCount+cost
        self.framesByGroup[category]=self.framesByGroup[category]+cost
        for _,p in ipairs(plans) do
            local surface=Instance.new("SurfaceGui")
            surface.Name="CubicPixelTile"; surface.Face=p.face
            surface.SizingMode=Enum.SurfaceGuiSizingMode.FixedSize
            surface.CanvasSize=Vector2.new(p.w*16,p.h*16)
            surface.LightInfluence=1; surface.AlwaysOnTop=false; surface.Parent=part
            record.surfaces[#record.surfaces+1]=surface
            local function paint(frame,color)
                frame.BackgroundColor3=pixelColor(part,p.material,color)
                record.colored[#record.colored+1]={frame=frame,color=color,material=p.material}
            end
            local base=Instance.new("Frame")
            base.Name="PixelBase"; base.BorderSizePixel=0; paint(base,p.background)
            base.Size=UDim2.fromScale(1,1); base.ZIndex=1; base.Parent=surface
            for y=p.y,p.y+p.rows-1 do for x=p.x,p.x+p.cols-1 do
                for _,mark in ipairs(p.rectangles) do
                    local pixel=Instance.new("Frame")
                    pixel.Name="PixelInk"; pixel.BorderSizePixel=0; paint(pixel,mark.color); pixel.ZIndex=2
                    pixel.Position=UDim2.fromOffset(x*16+mark.x,y*16+mark.y)
                    pixel.Size=UDim2.fromOffset(mark.w,mark.h); pixel.Parent=surface
                end
            end end
        end
        record.colorChanged=part:GetPropertyChangedSignal("Color"):Connect(function()
            for _,entry in ipairs(record.colored) do entry.frame.BackgroundColor3=pixelColor(part,entry.material,entry.color) end
        end)
    end
    -- Heads are left alone so Roblox faces and enemy eyes remain visible.
    -- Visuals excludes the local rig while the camera is in first person.
    function self:update(round,camera,scenery,characters)
        local groups={terrain={},objects={},scenery={},actors={}}
        local function collect(part,category)
            if not camera or not part:IsA("BasePart") or part.Transparency>=1 then return end
            local p,s,c=part.Position,part.Size,camera.CFrame.Position
            local dx=math.max(0,math.abs(p.X-c.X)-s.X/2)
            local dy=math.max(0,math.abs(p.Y-c.Y)-s.Y/2)
            local dz=math.max(0,math.abs(p.Z-c.Z)-s.Z/2)
            local distance=dx*dx+dy*dy+dz*dz
            if distance<=80*80 then groups[category][#groups[category]+1]={part=part,distance=distance,category=category} end
        end
        local function collectActor(model)
            for _,part in ipairs(model:GetChildren()) do if actorParts[part.Name] then collect(part,"actors") end end
        end
        if round and camera then
            for _,child in ipairs(round:GetChildren()) do
                if child.Name=="VoxelWorld" then
                    for _,chunk in ipairs(child:GetChildren()) do for _,part in ipairs(chunk:GetChildren()) do
                        if part:GetAttribute("VoxelChunk") then collect(part,"terrain") end
                    end end
                elseif child:IsA("Model") and (child.Name=="AllyBot" or child.Name=="Enemy") then collectActor(child)
                elseif child:IsA("BasePart") and (child:GetAttribute("Constructed") or child:GetAttribute("ResourceKind")
                    or child.Name=="Crystal" or child.Name=="CrystalPedestal" or child.Name=="HealingBeacon") then collect(child,"objects") end
            end
        end
        if scenery and camera then for _,part in ipairs(scenery:GetChildren()) do
            if sceneryArt[part.Name] then collect(part,"scenery") end
        end end
        if camera then for _,model in ipairs(characters or {}) do collectActor(model) end end
        local selected,ordered={},{}
        local categories={"objects","actors","terrain","scenery"}
        for _,category in ipairs(categories) do
            local group=groups[category]
            table.sort(group,function(a,b) return a.distance<b.distance end)
            for i=1,math.min(#group,PixelTiles.LIMITS[category]) do selected[group[i].part]=true end
        end
        -- Interleave and rotate categories so moving actors cannot starve terrain.
        self.turn=(self.turn+1)%#categories
        for i=1,PixelTiles.MAX_PARTS do
            for offset=0,#categories-1 do
                local category=categories[(self.turn+offset)%#categories+1]
                if i<=PixelTiles.LIMITS[category] and groups[category][i] then
                    ordered[#ordered+1]=groups[category][i]
                end
            end
        end
        for part in pairs(self.active) do if not selected[part] or not part.Parent then clear(part) end end
        local budget=PixelTiles.MAX_REBUILDS
        for _,entry in ipairs(ordered) do
            local part=entry.part
            local plans,key,cost=prepare(part,camera,entry.category)
            local record=self.active[part]
            local previous=record and record.cost or 0
            local groupPrevious=record and record.category==entry.category and previous or 0
            if (not record or record.signature~=key or record.category~=entry.category) and budget>0
                and self.frameCount-previous+cost<=PixelTiles.MAX_FRAMES
                and self.framesByGroup[entry.category]-groupPrevious+cost<=PixelTiles.FRAME_LIMITS[entry.category] then
                clear(part); add(part,plans,key,cost,entry.category); budget=budget-1
            end
        end
    end
    function self:destroy()
        for part in pairs(self.active) do clear(part) end
    end
    return self
end
return PixelTiles
