-- Check generated, asset-free patterns and their bounded object count.
local function signal()
    local s={listeners={}}
    function s:Connect(f) table.insert(self.listeners,f) end
    function s:Fire() for _,f in ipairs(self.listeners) do f() end end
    return s
end
local methods, meta = {}, {}
meta.__index=function(o,k) return methods[k] or o.props[k] end
meta.__newindex=function(o,k,v)
    if k=='Parent' then if v then table.insert(v.children,o) end end
    o.props[k]=v
end
function methods:IsA(k) return k=='BasePart' and self.ClassName=='Part' end
function methods:FindFirstChild(name) for _,c in ipairs(self.children) do if c.Name==name then return c end end end
function methods:GetAttribute(k) return self.attrs[k] end
function methods:GetAttributeChangedSignal(k) self.signals[k]=self.signals[k] or signal(); return self.signals[k] end
local function new(class,name) return setmetatable({props={ClassName=class,Name=name or class},children={},attrs={},signals={}},meta) end
Instance={new=function(class) return new(class) end}
Vector2={new=function(...) return {...} end}
Color3={fromRGB=function(...) return {...} end}
UDim2={fromScale=function(...) return {...} end}
Enum={NormalId={Top='Top',Front='Front',Back='Back',Left='Left',Right='Right'}}
local pixels=dofile('src/client/PixelMaterials.lua')
for _,name in ipairs({'DirtDeposit','StoneDeposit','OreDeposit'}) do
    local node=new('Part',name); node.attrs.Remaining=90
    pixels.decorate(node)
    assert(#node.children==5, 'a deposit should have exactly five textured faces')
    for _,face in ipairs(node.children) do assert(#face.children==17 and face.Enabled and face.CanvasSize[1]==16 and face.CanvasSize[2]==16, 'each face is a 16x16 pattern with bounded accents') end
    pixels.decorate(node)
    assert(#node.children==5, 'decoration must not duplicate')
    node.attrs.Remaining=0; node.signals.Remaining:Fire()
    for _,face in ipairs(node.children) do assert(not face.Enabled, 'depleted blocks hide pixel surfaces') end
end
local ordinary=new('Part','StoneBlock'); pixels.decorate(ordinary); assert(#ordinary.children==0, 'placed blocks must not create unbounded GUI instances')
print('Pixel materials: bounded original patterns, deduplication and depletion passed')
