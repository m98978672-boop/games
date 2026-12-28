--!strict
-- Shared character geometry, authoritative crawl collision, and procedural R6/R15 motion.
-- No Humanoid.Sit/PlatformStand and no root-part pitch are used.  The root stays
-- vertical; the visible body is posed through Motor6D joints instead.
local CollectionService = game:GetService("CollectionService")
local Workspace = game:GetService("Workspace")

local Character = {}
local records: { [Instance]: any } = setmetatable({}, { __mode = "k" })

local CRAWL_COLLIDER_NAME = "TunnelRatsCrawlCollider"
local CRAWL_HEIGHT = 0.75
local CRAWL_LENGTH = 3.2
local CRAWL_HIP_HEIGHT = 0.65

local function capture(character: Model): any
	local root = character:FindFirstChild("HumanoidRootPart") :: BasePart?
	local humanoid = character:FindFirstChildOfClass("Humanoid") :: Humanoid?
	if root == nil or humanoid == nil then
		return nil
	end
	-- A record can be lost while a character is being reset.  Do not leave an
	-- old low collider behind when capturing the new geometry.
	local staleCollider = character:FindFirstChild(CRAWL_COLLIDER_NAME)
	if staleCollider then
		staleCollider:Destroy()
	end
	local record: any = {
		Character = character,
		Root = root,
		Humanoid = humanoid,
		RootSize = root.Size,
		RootCanCollide = root.CanCollide,
		RootCanTouch = root.CanTouch,
		HipHeight = humanoid.HipHeight,
		Parts = {},
		Motors = {},
		Crawling = nil,
		Crouching = nil,
		CrawlCollider = nil,
		CrawlWeld = nil,
		AnimationTime = 0,
	}
	for _, descendant in ipairs(character:GetDescendants()) do
		if descendant.Name ~= CRAWL_COLLIDER_NAME then
			if descendant:IsA("BasePart") then
				record.Parts[descendant] = {
					CanCollide = descendant.CanCollide,
					CanTouch = descendant.CanTouch,
				}
			elseif descendant:IsA("Motor6D") then
				record.Motors[descendant] = { C0 = descendant.C0, C1 = descendant.C1 }
			end
		end
	end
	records[character] = record
	return record
end

local function getRecord(character: Model): any
	local record = records[character]
	if record == nil or record.Character ~= character or record.Root.Parent == nil then
		record = capture(character)
	end
	return record
end

local function destroyCrawlCollider(record: any)
	local weld = record.CrawlWeld :: WeldConstraint?
	local collider = record.CrawlCollider :: BasePart?
	if weld and weld.Parent then
		weld:Destroy()
	end
	if collider and collider.Parent then
		collider:Destroy()
	end
	record.CrawlWeld = nil
	record.CrawlCollider = nil
end

local function restoreRecord(record: any)
	local root = record.Root :: BasePart
	local humanoid = record.Humanoid :: Humanoid
	if root.Parent == nil or humanoid.Parent == nil then
		return
	end
	destroyCrawlCollider(record)
	root.Size = record.RootSize
	root.CanCollide = record.RootCanCollide
	root.CanTouch = record.RootCanTouch
	humanoid.HipHeight = record.HipHeight
	for part, saved in pairs(record.Parts) do
		if part.Parent ~= nil then
			part.CanCollide = saved.CanCollide
			part.CanTouch = saved.CanTouch
		end
	end
	for motor, saved in pairs(record.Motors) do
		if motor.Parent ~= nil then
			motor.C0 = saved.C0
			motor.C1 = saved.C1
		end
	end
end

local function rotateMotor(record: any, name: string, x: number, y: number, z: number)
	for motor, saved in pairs(record.Motors) do
		if motor.Name == name and motor.Parent ~= nil then
			-- Always apply the offset to the captured bind pose.  This prevents
			-- per-frame animation from accumulating rotations.
			motor.C0 = saved.C0 * CFrame.Angles(x, y, z)
			return
		end
	end
end

local function applyCrawlMotors(record: any, phase: number, moving: boolean)
	-- This is a procedural crawl cycle, not a fixed prone pose.  The root
	-- remains vertical; the torso makes a modest joint rotation and the limbs
	-- alternate around that pose.  R15 names are included alongside R6 names.
	local amplitude = moving and 0.58 or 0.07
	local swing = math.sin(phase) * amplitude
	local counterSwing = math.cos(phase) * amplitude * 0.45
	local breath = math.sin(phase * 0.5) * 0.025
	rotateMotor(record, "RootJoint", -0.72 + breath, 0, 0)
	rotateMotor(record, "Waist", -0.10 + breath * 0.5, 0, 0)
	rotateMotor(record, "Neck", 0.72 - breath, 0, 0)
	rotateMotor(record, "Right Shoulder", -0.34 + swing, 0, -0.12)
	rotateMotor(record, "Left Shoulder", -0.34 - swing, 0, 0.12)
	rotateMotor(record, "RightShoulder", -0.34 + swing, 0, -0.12)
	rotateMotor(record, "LeftShoulder", -0.34 - swing, 0, 0.12)
	rotateMotor(record, "Right Hip", 0.34 - swing, 0, 0.08)
	rotateMotor(record, "Left Hip", 0.34 + swing, 0, -0.08)
	rotateMotor(record, "RightHip", 0.34 - swing, 0, 0.08)
	rotateMotor(record, "LeftHip", 0.34 + swing, 0, -0.08)
	rotateMotor(record, "RightElbow", -0.18 - counterSwing, 0, 0)
	rotateMotor(record, "LeftElbow", -0.18 + counterSwing, 0, 0)
	rotateMotor(record, "RightKnee", 0.22 + counterSwing, 0, 0)
	rotateMotor(record, "LeftKnee", 0.22 - counterSwing, 0, 0)
end

-- Advance the procedural motor cycle.  The server calls this at its movement
-- rate so the pose replicates; the client only uses it for camera bob.
function Character.UpdateCrawlAnimation(character: Model, deltaTime: number, moving: boolean): boolean
	local record = getRecord(character)
	if record == nil or record.Crawling ~= true then
		return false
	end
	local dt = math.max(0, deltaTime or 0.016)
	record.AnimationTime = (record.AnimationTime or 0) + dt * (moving and 3.1 or 1.15)
	applyCrawlMotors(record, record.AnimationTime, moving == true)
	return true
end

local function vectorDot(a: Vector3, b: Vector3): number
	return a.X * b.X + a.Y * b.Y + a.Z * b.Z
end

local function vectorCross(a: Vector3, b: Vector3): Vector3
	return Vector3.new(
		a.Y * b.Z - a.Z * b.Y,
		a.Z * b.X - a.X * b.Z,
		a.X * b.Y - a.Y * b.X
	)
end

local function boxAxes(cf: CFrame): { Vector3 }
	-- CFrame's axes are available in Studio.  The identity fallback keeps the
	-- lightweight mock useful for axis-aligned regression cases.
	local ok, right, up, back = pcall(function()
		return cf.RightVector, cf.UpVector, cf.LookVector
	end)
	if ok and right and up and back then
		return { right, up, back }
	end
	return { Vector3.new(1, 0, 0), Vector3.new(0, 1, 0), Vector3.new(0, 0, 1) }
end

-- Separating-axis test for the two oriented bounding boxes.  GetPartBoundsInBox
-- is only a broad-phase query in some Studio versions; checking the actual boxes
-- prevents a high lintel or a supporting floor from being mistaken for a wall.
-- Contact is treated as support, with a small tolerance for physics jitter.
local function orientedBoxesOverlap(a: CFrame, aSize: Vector3, b: CFrame, bSize: Vector3): boolean
	local aAxes = boxAxes(a)
	local bAxes = boxAxes(b)
	local aHalf = { aSize.X * 0.5, aSize.Y * 0.5, aSize.Z * 0.5 }
	local bHalf = { bSize.X * 0.5, bSize.Y * 0.5, bSize.Z * 0.5 }
	local aPosition = a.Position
	local bPosition = b.Position
	local delta = { bPosition.X - aPosition.X, bPosition.Y - aPosition.Y, bPosition.Z - aPosition.Z }
	local function separatingAxis(axis: Vector3): boolean
		local length = math.sqrt(vectorDot(axis, axis))
		if length < 0.000001 then
			return false
		end
		local x, y, z = axis.X / length, axis.Y / length, axis.Z / length
		local unit = Vector3.new(x, y, z)
		local distance = math.abs(delta[1] * x + delta[2] * y + delta[3] * z)
		local radiusA = 0
		local radiusB = 0
		for i = 1, 3 do
			radiusA += aHalf[i] * math.abs(vectorDot(aAxes[i], unit))
			radiusB += bHalf[i] * math.abs(vectorDot(bAxes[i], unit))
		end
		return distance >= radiusA + radiusB - 0.02
	end
	for i = 1, 3 do
		if separatingAxis(aAxes[i]) then
			return false
		end
	end
	for i = 1, 3 do
		if separatingAxis(bAxes[i]) then
			return false
		end
	end
	for i = 1, 3 do
		for j = 1, 3 do
			if separatingAxis(vectorCross(aAxes[i], bAxes[j])) then
				return false
			end
		end
	end
	return true
end

-- Return true only for a collidable world part that intersects the proposed
-- character volume.  The floor directly underneath the root is supporting
-- geometry, not a reason to keep nudging the avatar upward.
function Character.HasBlockingOverlap(character: Model, queryCFrame: CFrame?, querySize: Vector3?): boolean
	local root = character:FindFirstChild("HumanoidRootPart") :: BasePart?
	if root == nil then
		return false
	end
	local cf = queryCFrame or root.CFrame
	local size = querySize or root.Size
	local ok, parts = pcall(function()
		local params = OverlapParams.new()
		params.FilterType = Enum.RaycastFilterType.Exclude
		params.FilterDescendantsInstances = { character }
		return Workspace:GetPartBoundsInBox(cf, size, params)
	end)
	-- Older Studio versions and lightweight mocks may not implement box
	-- queries.  Fail open rather than freezing movement; the physics engine
	-- still prevents the character from entering solid geometry.
	if not ok or type(parts) ~= "table" then
		return false
	end
	for _, part in ipairs(parts) do
		if part:IsA("BasePart") and part.CanCollide and not part:IsDescendantOf(character) then
			if orientedBoxesOverlap(cf, size, part.CFrame, part.Size) then
				return true
			end
		end
	end
	return false
end

-- Explicitly check the space above a crawling character before allowing it to
-- stand.  The ray starts at the low body and reaches through the normal standing
-- height; the box check afterward also catches side walls and low ceilings.
function Character.HasOverheadClearance(character: Model, standingSize: Vector3?, standingCFrame: CFrame?): boolean
	local root = character:FindFirstChild("HumanoidRootPart") :: BasePart?
	if root == nil then
		return false
	end
	local record = getRecord(character)
	local size = standingSize or (record and record.RootSize) or Vector3.new(root.Size.X, 2, root.Size.Z)
	local queryCFrame = standingCFrame or root.CFrame
	local origin = root.Position + Vector3.new(0, 0.35, 0)
	local distance = math.max(3.2, size.Y + 2.5)
	local raycastOk, hit = pcall(function()
		local params = RaycastParams.new()
		params.FilterType = Enum.RaycastFilterType.Exclude
		params.FilterDescendantsInstances = { character }
		return Workspace:Raycast(origin, Vector3.new(0, distance, 0), params)
	end)
	if raycastOk and hit and hit.Instance and hit.Instance:IsA("BasePart")
		and hit.Instance.CanCollide and not hit.Instance:IsDescendantOf(character) then
		return false
	end
	-- If Raycast is unavailable in an older mock/Studio build, retain the
	-- conservative box fallback rather than standing blindly into a ceiling.
	return not Character.HasBlockingOverlap(character, queryCFrame, size)
end

-- Make a small, checked correction when a character is already intersecting a
-- wall after a spawn, pose change, or teleport.  No unchecked teleport is done.
function Character.TryDepenetrate(character: Model): boolean
	local root = character:FindFirstChild("HumanoidRootPart") :: BasePart?
	if root == nil then
		return false
	end
	if not Character.HasBlockingOverlap(character) then
		return true
	end
	local current = root.CFrame
	local candidates = {
		current + Vector3.new(0, 0.25, 0),
		current + Vector3.new(0, 0.5, 0),
		current + Vector3.new(0, 1, 0),
		current * CFrame.new(0, 0, 0.5),
		current * CFrame.new(0, 0, 1),
	}
	for _, candidate in ipairs(candidates) do
		if not Character.HasBlockingOverlap(character, candidate) then
			root.CFrame = candidate
			return true
		end
	end
	return false
end

-- Move a player character by its HumanoidRootPart, not by Model.PrimaryPart.
-- R6 characters can have Head as their default PrimaryPart; using PivotTo
-- directly on such a model moves the head and leaves the movement root behind.
-- This is a server-only operation, like ApplyPhysicalState and ApplyLook.
function Character.PivotToRoot(character: Model, targetCFrame: CFrame): boolean
	local root = character:FindFirstChild("HumanoidRootPart") :: BasePart?
	if root == nil then
		return false
	end
	local ok = pcall(function()
		character.PrimaryPart = root
		character:PivotTo(targetCFrame)
	end)
	if ok then
		return true
	end
	-- Keep older Studio builds and lightweight hosts usable.  Humanoid root
	-- transforms still drive the connected rig when Model:PivotTo is unavailable.
	root.CFrame = targetCFrame
	return true
end

-- Set the R6/R15 head's world orientation without moving its joint position.
-- The server calls this after body/pose updates; using the Neck motor keeps the
-- head attached to the torso instead of teleporting a BasePart through physics.
function Character.ApplyLook(character: Model, yaw: number, pitch: number): boolean
	if yaw ~= yaw or pitch ~= pitch then
		return false
	end
	local torso = character:FindFirstChild("Torso") or character:FindFirstChild("UpperTorso") :: BasePart?
	local head = character:FindFirstChild("Head") :: BasePart?
	local neck = torso and torso:FindFirstChild("Neck")
	if not torso or not head or not neck or not neck:IsA("Motor6D") then
		return false
	end
	local ok, c0 = pcall(function()
		local desiredHead = CFrame.new(head.CFrame.Position) * CFrame.Angles(pitch, yaw, 0)
		-- Roblox joints maintain Part0.CFrame * C0 == Part1.CFrame * C1.
		-- Solve that equation for C0; this preserves the head's joint position
		-- while changing only its orientation.
		return torso.CFrame:Inverse() * desiredHead * neck.C1
	end)
	if not ok then
		return false
	end
	neck.C0 = c0
	return true
end

local function ensureCrawlCollider(record: any, size: Vector3)
	local root = record.Root :: BasePart
	local collider = record.CrawlCollider :: BasePart?
	if collider and collider.Parent then
		collider.Size = size
		return
	end
	collider = Instance.new("Part")
	collider.Name = CRAWL_COLLIDER_NAME
	collider.Size = size
	collider.CFrame = root.CFrame
	collider.Anchored = false
	collider.CanCollide = true
	collider.CanTouch = false
	collider.CanQuery = false
	collider.Transparency = 1
	collider.CastShadow = false
	collider.Parent = record.Character
	-- The low part, rather than the full-size root or limbs, is the only
	-- collidable character volume while crawling.  A weld makes it follow the
	-- vertical root without rotating or teleporting the avatar.
	local ok, weld = pcall(function()
		local created = Instance.new("WeldConstraint")
		created.Name = "TunnelRatsCrawlWeld"
		created.Part0 = root
		created.Part1 = collider
		created.Parent = collider
		return created
	end)
	record.CrawlCollider = collider
	record.CrawlWeld = ok and weld or nil
end

-- Called only by the server.  Changing collision here (rather than only on a
-- LocalScript) makes the low crawl volume authoritative for every client.
-- Returns false when the requested volume or standing clearance is blocked.
function Character.ApplyPhysicalState(character: Model, crawling: boolean, crouching: boolean): boolean
	local record = getRecord(character)
	if record == nil then
		return false
	end
	local root = record.Root :: BasePart
	local humanoid = record.Humanoid :: Humanoid
	if root.Parent == nil or humanoid.Parent == nil then
		return false
	end
	local changed = record.Crawling ~= crawling or record.Crouching ~= crouching
	if changed then
		local wasCrawling = record.Crawling == true
		local targetSize = crawling
			and Vector3.new(math.max(record.RootSize.X, 1.6), CRAWL_HEIGHT, math.max(record.RootSize.Z, CRAWL_LENGTH))
			or record.RootSize
		-- Resizing a part about its center moves its bottom face.  Preserve the
		-- bottom face instead: otherwise standing from a floor-settled crawl
		-- puts the tall root through the floor and the clearance check rejects
		-- every attempt to stand.
		local targetCFrame = root.CFrame * CFrame.new(0, (targetSize.Y - root.Size.Y) * 0.5, 0)
		if crawling then
			if Character.HasBlockingOverlap(character, targetCFrame, targetSize) then
				return false
			end
		elseif wasCrawling then
			if not Character.HasOverheadClearance(character, record.RootSize, targetCFrame)
				or Character.HasBlockingOverlap(character, targetCFrame, record.RootSize) then
				return false
			end
		elseif crouching and Character.HasBlockingOverlap(character, targetCFrame, targetSize) then
			return false
		end
		if crawling and record.Crouching == true then
			restoreRecord(record)
		end
		if crawling then
			-- Keep the root's original dimensions available for standing, but
			-- make the dedicated low part the sole character collider.
			root.Size = targetSize
			root.CFrame = targetCFrame
			root.CanCollide = false
			root.CanTouch = false
			for part, _ in pairs(record.Parts) do
				if part.Parent ~= nil then
					part.CanCollide = false
					part.CanTouch = false
				end
			end
			humanoid.HipHeight = CRAWL_HIP_HEIGHT
			ensureCrawlCollider(record, targetSize)
			record.AnimationTime = 0
			applyCrawlMotors(record, 0, false)
		elseif crouching then
			restoreRecord(record)
			if wasCrawling then
				root.CFrame = targetCFrame
			end
			humanoid.HipHeight = math.max(0.8, record.HipHeight * 0.65)
		else
			restoreRecord(record)
			if wasCrawling then
				root.CFrame = targetCFrame
			end
		end
		record.Crawling = crawling
		record.Crouching = crouching
		character:SetAttribute("TunnelRatsCrawlPose", crawling)
		character:SetAttribute("TunnelRatsCrouchPose", crouching and not crawling)
	end
	return true
end

function Character.Reset(character: Model)
	local record = records[character]
	if record then
		restoreRecord(record)
		records[character] = nil
	end
	if character.Parent ~= nil then
		character:SetAttribute("TunnelRatsCrawlPose", false)
		character:SetAttribute("TunnelRatsCrouchPose", false)
	end
end

function Character.IsInsidePart(position: Vector3, part: BasePart?, padding: number?): boolean
	if part == nil or part.Parent == nil then
		return false
	end
	local extra = padding or 0
	local localPosition = part.CFrame:PointToObjectSpace(position)
	local half = part.Size * 0.5
	return math.abs(localPosition.X) <= half.X + extra
		and math.abs(localPosition.Y) <= half.Y + extra
		and math.abs(localPosition.Z) <= half.Z + extra
end

function Character.GetCrawlZone(root: BasePart?): BasePart?
	if root == nil then
		return nil
	end
	local point = root.Position + Vector3.new(0, 0.75, 0)
	for _, zone in ipairs(CollectionService:GetTagged("CrawlZone")) do
		if zone:IsA("BasePart") and Character.IsInsidePart(point, zone, 0.35) then
			return zone
		end
	end
	return nil
end

function Character.GetEnvironment(root: BasePart?): (boolean, boolean, BasePart?)
	if root == nil then
		return false, false, nil
	end
	-- Oxygen is determined by the head, not by the feet.  This matters at the
	-- waterline and in the low air pocket, where root and head are on opposite
	-- sides of SurfaceY.
	local character = root:FindFirstAncestorOfClass("Model")
	local head = character and character:FindFirstChild("Head", true)
	local point = head and head:IsA("BasePart") and head.Position or (root.Position + Vector3.new(0, 1, 0))
	local underwater = false
	local airPocket = false
	local water: BasePart? = nil
	for _, zone in ipairs(CollectionService:GetTagged("AirPocket")) do
		if zone:IsA("BasePart") and Character.IsInsidePart(point, zone, 0.1) then
			airPocket = true
		end
	end
	for _, zone in ipairs(CollectionService:GetTagged("WaterVolume")) do
		if zone:IsA("BasePart") and Character.IsInsidePart(point, zone, 0.1) then
			local surfaceY = tonumber(zone:GetAttribute("SurfaceY")) or zone.CFrame.Position.Y + zone.Size.Y * 0.5
			if point.Y <= surfaceY then
				underwater = true
				water = zone
			end
		end
	end
	if airPocket then
		underwater = false
	end
	return underwater, airPocket, water
end

return Character
