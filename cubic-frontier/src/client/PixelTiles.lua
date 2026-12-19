-- One reusable, original 16×16 image tiled on nearby voxel/building faces.
-- Creation can be disabled by Roblox security settings; gameplay then falls
-- back to ordinary materials. The per-client part budget limits allocations.
local PixelTiles = {}
PixelTiles.MAX_PARTS = 96
local faces = {Enum.NormalId.Top,Enum.NormalId.Bottom,Enum.NormalId.Front,
    Enum.NormalId.Back,Enum.NormalId.Left,Enum.NormalId.Right}
function PixelTiles.new()
    local self = {active={}, available=false}
    local image
    local ok = pcall(function()
        image = game:GetService("AssetService"):CreateEditableImage({Size=Vector2.new(16,16)})
        assert(image)
        local pixels=buffer.create(16*16*4)
        for y=0,15 do for x=0,15 do
            -- Deterministic, tileable grayscale noise, tinted per block below.
            local n=(x*17+y*31+(x*y*7)%37)%17
            local value=195+n*3
            local at=(y*16+x)*4
            buffer.writeu8(pixels,at,value); buffer.writeu8(pixels,at+1,value)
            buffer.writeu8(pixels,at+2,value); buffer.writeu8(pixels,at+3,255)
        end end
        image:WritePixelsBuffer(Vector2.new(0,0),Vector2.new(16,16),pixels)
        self.content=Content.fromObject(image)
    end)
    if not ok then if image then pcall(function() image:Destroy() end) end; return self end
    self.available=true
    local function clear(part)
        local record=self.active[part]
        if not record then return end
        if record.connection then record.connection:Disconnect() end
        for _, texture in ipairs(record.textures) do texture:Destroy() end
        self.active[part]=nil
    end
    local function eligible(part)
        return part:IsA("BasePart") and (part:GetAttribute("VoxelChunk") or part:GetAttribute("Constructed")
            or part.Name=="TreeWood" or part.Name=="TreeLeaf" or part.Name=="MobGateBlock")
            and part.Transparency < 1
    end
    local function add(part)
        if self.active[part] then return end
        local record={textures={}}
        local success=pcall(function()
            for _,face in ipairs(faces) do
                local texture=Instance.new("Texture")
                table.insert(record.textures,texture)
                texture.Name="CubicPixelTile"
                texture.Face=face
                texture.ResampleMode=Enum.ResamplerMode.Pixelated
                texture.ColorMapContent=self.content
                texture.Color3=part.Color
                texture.StudsPerTileU=4; texture.StudsPerTileV=4
                texture.Parent=part
            end
            record.connection=part:GetPropertyChangedSignal("Color"):Connect(function()
                for _,texture in ipairs(record.textures) do texture.Color3=part.Color end
            end)
        end)
        if success then self.active[part]=record else
            for _,texture in ipairs(record.textures) do texture:Destroy() end
            -- Unsupported Content-on-Texture: do not repeatedly retry every frame.
            self.available=false
        end
    end
    function self:update(round,camera)
        if not self.available then return end
        local candidates={}
        local function collect(part)
            if not eligible(part) then return end
            local p,s,c=part.Position,part.Size,camera.CFrame.Position
            -- Distance to the cuboid, not its centre, for large merged chunks.
            local dx=math.max(0,math.abs(p.X-c.X)-s.X/2)
            local dy=math.max(0,math.abs(p.Y-c.Y)-s.Y/2)
            local dz=math.max(0,math.abs(p.Z-c.Z)-s.Z/2)
            local d=dx*dx+dy*dy+dz*dz
            if d<=80*80 then table.insert(candidates,{part=part,distance=d}) end
        end
        if round and camera then
            for _,child in ipairs(round:GetChildren()) do
                if child.Name=="VoxelWorld" then
                    for _,chunk in ipairs(child:GetChildren()) do
                        for _,part in ipairs(chunk:GetChildren()) do collect(part) end
                    end
                else collect(child) end
            end
        end
        table.sort(candidates,function(a,b) return a.distance<b.distance end)
        local selected={}
        for i=1,math.min(#candidates,PixelTiles.MAX_PARTS) do selected[candidates[i].part]=true end
        for part in pairs(self.active) do if not selected[part] or not part.Parent then clear(part) end end
        for part in pairs(selected) do if not self.available then break end; add(part) end
        if not self.available then for part in pairs(self.active) do clear(part) end end
    end
    function self:destroy()
        for part in pairs(self.active) do clear(part) end
        image:Destroy()
        self.available=false
    end
    return self
end
return PixelTiles
