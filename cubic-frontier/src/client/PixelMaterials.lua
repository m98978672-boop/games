-- Original, asset-free pixel patterns for the five resource blocks only.
-- Kept client-side and bounded: 5 faces × 16 pixels per deposit, no per-build-block GUIs.
local PixelMaterials = {}
local palettes = {
    Dirt = {{110, 75, 51}, {126, 86, 57}, {142, 100, 65}, {96, 65, 46}},
    Stone = {{108, 113, 109}, {125, 130, 123}, {95, 101, 99}, {143, 147, 137}},
    Ore = {{108, 113, 109}, {125, 130, 123}, {95, 101, 99}, {143, 147, 137}},
}
local kinds = {DirtDeposit = "Dirt", StoneDeposit = "Stone", OreDeposit = "Ore"}
local faces = {Enum.NormalId.Top, Enum.NormalId.Front, Enum.NormalId.Back, Enum.NormalId.Left, Enum.NormalId.Right}
function PixelMaterials.decorate(node)
    local kind = kinds[node.Name]
    if not kind or not node:IsA("BasePart") or node:FindFirstChild("CubicPixelFace1") then return end
    local guis = {}
    for faceIndex, face in ipairs(faces) do
        local surface = Instance.new("SurfaceGui")
        surface.Name = "CubicPixelFace" .. faceIndex
        surface.Face = face
        surface.CanvasSize = Vector2.new(64, 64)
        surface.LightInfluence = 1
        surface.AlwaysOnTop = false
        surface.Parent = node
        table.insert(guis, surface)
        for y = 0, 3 do
            for x = 0, 3 do
                local palette = palettes[kind]
                local swatch = palette[((x * 7 + y * 11 + faceIndex * 3) % #palette) + 1]
                if kind == "Ore" and (x * 7 + y * 11 + faceIndex * 3) % 11 < 2 then
                    swatch = {221, 180, 91}
                end
                local pixel = Instance.new("Frame")
                pixel.Name = "Pixel"
                pixel.BorderSizePixel = 0
                pixel.BackgroundColor3 = Color3.fromRGB(swatch[1], swatch[2], swatch[3])
                pixel.Size = UDim2.fromScale(0.25, 0.25)
                pixel.Position = UDim2.fromScale(x / 4, y / 4)
                pixel.Parent = surface
            end
        end
    end
    local function refresh()
        local remaining = node:GetAttribute("Remaining")
        for _, gui in ipairs(guis) do gui.Enabled = remaining == nil or remaining > 0 end
    end
    node:GetAttributeChangedSignal("Remaining"):Connect(refresh)
    refresh()
end
return PixelMaterials
