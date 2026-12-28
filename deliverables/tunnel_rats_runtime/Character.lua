--!strict
-- Shared character geometry and the server-driven prone/crawl pose.
-- The original template has placeholder Animation assets.  A real R6 motor
-- pose is used instead of pretending that an empty AnimationId is playable.
local CollectionService = game:GetService("CollectionService")
local Workspace = game:GetService("Workspace")

local Character = {}
local records: { [Instance]: any } = setmetatable({}, { __mode = "k" })

local BODY_PARTS = { "Torso", "Head", "Left Arm", "Right Arm", "Left Leg", "Right Leg" }
local MOTOR_NAMES = { "RootJoint", "Neck", "Right Shoulder", "Left Shoulder", "Right Hip", "Left Hip" }

local function capture(character: Model): any
	local root = character:FindFirstChild("HumanoidRootPart") :: BasePart?
	local humanoid = character:FindFirstChildOfClass("Humanoid") :: Humanoid?
	if root == nil or humanoid == nil then
		return nil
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
	}
	for _, name in ipairs(BODY_PARTS) do
		local part = character:FindFirstChild(name)
		if part and part:IsA("BasePart") then
			record.Parts[part] = { CanCollide = part.CanCollide, CanTouch = part.CanTouch }
		end
	end
	for _, name in ipairs(MOTOR_NAMES) do
		local motor = character:FindFirstChild(name, true)
		if motor and motor:IsA("Motor6D") then
			record.Motors[motor] = { C0 = motor.C0, C1 = motor.C1 }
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

local function restoreRecord(record: any)
	local root = record.Root :: BasePart
	local humanoid = record.Humanoid :: Humanoid
	if root.Parent == nil or humanoid.Parent == nil then
		return
	end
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
			-- C0 is the animated side of a Motor6D.  Multiplying on the
			-- right applies a local rotation without destroying the bind pose.
			motor.C0 = saved.C0 * CFrame.Angles(x, y, z)
			return
		end
	end
end

local function applyProneMotors(record: any)
	-- R6 has no crouch animation in the supplied template.  These motor
	-- rotations put the torso horizontal, keep the head looking forward, and
	-- extend the arms/legs into a crawl rather than merely lowering the camera.
	rotateMotor(record, "RootJoint", -math.rad(82), 0, 0)
	rotateMotor(record, "Neck", math.rad(82), 0, 0)
	rotateMotor(record, "Right Shoulder", -math.rad(68), 0, math.rad(-18))
	rotateMotor(record, "Left Shoulder", -math.rad(68), 0, math.rad(18))
	rotateMotor(record, "Right Hip", math.rad(68), 0, math.rad(8))
	rotateMotor(record, "Left Hip", math.rad(68), 0, math.rad(-8))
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
	-- queries.  Fail open rather than freezing movement; pose changes still
	-- use the normal physics engine in that case.
	if not ok or type(parts) ~= "table" then
		return false
	end
	local rootBottom = cf.Position.Y - size.Y * 0.5
	for _, part in ipairs(parts) do
		if part:IsA("BasePart") and part.CanCollide and not part:IsDescendantOf(character) then
			local partTop = part.CFrame.Position.Y + part.Size.Y * 0.5
			if partTop > rootBottom + 0.08 then
				return true
			end
		end
	end
	return false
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

-- Set the R6 head's world orientation without moving its joint position.  The
-- server calls this after body/pose updates; using the Neck motor keeps the
-- head attached to the torso instead of teleporting a BasePart through physics.
function Character.ApplyLook(character: Model, yaw: number, pitch: number): boolean
	if yaw ~= yaw or pitch ~= pitch then
		return false
	end
	local torso = character:FindFirstChild("Torso") :: BasePart?
	local head = character:FindFirstChild("Head") :: BasePart?
	local neck = torso and torso:FindFirstChild("Neck")
	if not torso or not head or not neck or not neck:IsA("Motor6D") then
		return false
	end
	local ok, c0 = pcall(function()
		local desiredHead = CFrame.new(head.CFrame.Position) * CFrame.Angles(pitch, yaw, 0)
		return torso.CFrame:Inverse() * desiredHead * neck.C1
	end)
	if not ok then
		return false
	end
	neck.C0 = c0
	return true
end

-- Called only by the server.  Changing collision here (rather than only on a
-- LocalScript) makes the low crawl volume authoritative for every client.
-- Returns false when the requested volume would intersect world geometry, so
-- the caller can retain the previous safe pose instead of getting stuck.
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
		local targetSize = crawling
			and Vector3.new(math.max(record.RootSize.X, 1.6), 0.75, math.max(record.RootSize.Z, 3.2))
			or record.RootSize
		if Character.HasBlockingOverlap(character, root.CFrame, targetSize) then
			return false
		end
		if crawling then
			-- The root becomes the low collision volume while the visible R6
			-- parts are posed separately.  Restore all original values on stand.
			root.Size = targetSize
			root.CanCollide = true
			root.CanTouch = true
			for part, _ in pairs(record.Parts) do
				if part.Parent ~= nil then
					part.CanCollide = false
					part.CanTouch = false
				end
			end
			humanoid.HipHeight = 0.65
		elseif crouching then
			restoreRecord(record)
			humanoid.HipHeight = math.max(0.8, record.HipHeight * 0.65)
		else
			restoreRecord(record)
		end
		record.Crawling = crawling
		record.Crouching = crouching
		character:SetAttribute("TunnelRatsCrawlPose", crawling)
		character:SetAttribute("TunnelRatsCrouchPose", crouching and not crawling)
	end
	if crawling then
		-- Reapply after the default animator has had a chance to update joints.
		applyProneMotors(record)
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
