package com.ratcivilization.block;

import com.ratcivilization.entity.CivilizationAnimalEntity;
import com.ratcivilization.entity.Clan;
import com.ratcivilization.entity.Role;
import com.ratcivilization.logic.ResourceAmounts;
import net.minecraft.block.Block;
import net.minecraft.block.BlockState;
import net.minecraft.block.Blocks;
import net.minecraft.block.entity.BlockEntity;
import net.minecraft.nbt.NbtCompound;
import net.minecraft.nbt.NbtList;
import net.minecraft.nbt.NbtString;
import net.minecraft.registry.Registries;
import net.minecraft.server.world.ServerWorld;
import net.minecraft.sound.SoundCategory;
import net.minecraft.sound.SoundEvents;
import net.minecraft.util.Identifier;
import net.minecraft.util.math.BlockPos;
import net.minecraft.util.math.Box;
import net.minecraft.util.math.Vec3d;
import net.minecraft.world.Heightmap;
import net.minecraft.world.World;
import org.jetbrains.annotations.Nullable;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Нора — сердце цивилизации и её менеджер.
 *
 * Каждую секунду серверная нора: принимает жителей своего вида, распределяет роли
 * (король / солдаты / рабочие), списывает еду на содержание, растит население за еду,
 * проверяет эволюцию поселения (лагерь → королевство), ставит блоки построек,
 * когда рабочий-строитель подошёл к точке, объявляет войны соседним кланам и грабится ими.
 *
 * Уровни поселения (tier): 0 Лагерь, 1 Селение, 2 Город, 3 Столица, 4 Королевство.
 */
public class RatDenBlockEntity extends BlockEntity {
    private static final Set<BlockPos> KNOWN_DENS = new HashSet<>();

    public static final int[] POPULATION_CAPS = {4, 8, 14, 22, 32};
    public static final int[] SOLDIER_CAPS = {1, 2, 4, 7, 10};
    private static final String[] TIER_NAMES = {"Лагерь", "Селение", "Город", "Столица", "Королевство"};

    // Стоимость перехода на следующий уровень: [tier] = цена за достижение tier (индекс 0 не используется)
    private static final ResourceAmounts[] UPGRADE_COSTS = {
            new ResourceAmounts(0, 0, 0, 0),
            new ResourceAmounts(15, 5, 0, 0),
            new ResourceAmounts(35, 15, 10, 2),
            new ResourceAmounts(70, 35, 25, 5),
            new ResourceAmounts(120, 60, 45, 10)
    };

    private Clan clan = Clan.NONE;
    private String speciesId = "rat";
    private int tier = 0;

    private final ResourceAmounts resources = new ResourceAmounts();
    private final ArrayDeque<String> constructionQueue = new ArrayDeque<>();

    private boolean atWar = false;
    private @Nullable BlockPos enemyDenPos;
    private int warCooldown = 0;
    private int warDuration = 0;
    private int lootTimer = 0;

    private int ageTicks = 0;
    private int tickCount = 0;
    private int upkeepTimer = 0;
    private int spawnTimer = 0;
    private int warScanTimer = 0;
    private int starvingSeconds = 0;
    private int kingMissingSeconds = 0;
    private int lastBuildTick = -100;

    private List<CivilizationAnimalEntity> cachedMembers = new ArrayList<>();
    private String cachedSiteEntry;
    private BlockPos cachedSite;

    private int population = 0;
    private int soldierCount = 0;
    private boolean kingPresent = false;

    public RatDenBlockEntity(BlockPos pos, BlockState state) {
        super(com.ratcivilization.registry.ModBlockEntities.RAT_DEN, pos, state);
    }

    // ------------------------------------------------------------ доступы для ИИ/игрока
    public boolean isFounded() {
        return clan != Clan.NONE;
    }

    public Clan getClan() {
        return clan;
    }

    public String getSpeciesId() {
        return speciesId;
    }

    public int getTier() {
        return tier;
    }

    public String getTierName() {
        return TIER_NAMES[Math.max(0, Math.min(4, tier))];
    }

    public int getFood() {
        return resources.food;
    }

    public ResourceAmounts getResources() {
        return new ResourceAmounts(resources.food, resources.wood, resources.stone, resources.gold);
    }

    public void deposit(ResourceAmounts amounts) {
        if (amounts != null) {
            resources.add(amounts);
            resources.clampAtZero();
            markDirty();
        }
    }

    public int getPopulation() {
        return population;
    }

    public int getSoldierCount() {
        return soldierCount;
    }

    public boolean isKingPresent() {
        return kingPresent;
    }

    public boolean isAtWar() {
        return atWar;
    }

    public @Nullable BlockPos getEnemyDenPos() {
        return enemyDenPos;
    }

    public boolean hasConstruction() {
        return !constructionQueue.isEmpty();
    }

    public int getConstructionRemaining() {
        return constructionQueue.size();
    }

    /** Хватит ли в казне ресурсов на следующий блок стройки. Битые записи пропускаем бесплатно. */
    public boolean canAffordNextConstruction() {
        String head = constructionQueue.peek();
        if (head == null) {
            return false;
        }
        Identifier blockId = Identifier.tryParse(head.substring(head.indexOf('|') + 1));
        if (blockId == null) {
            return true;
        }
        return resources.canAfford(constructionCost(blockId.getPath()));
    }

    public int getPopulationCap() {
        return POPULATION_CAPS[Math.max(0, Math.min(4, tier))];
    }

    public int getSoldierCap() {
        return SOLDIER_CAPS[Math.max(0, Math.min(4, tier))];
    }

    public int getForageRadius() {
        return 14 + tier * 6;
    }

    public int getHomeRadius() {
        return 9 + tier * 4;
    }

    private int getAdoptionRadius() {
        return 24 + tier * 10;
    }

    public boolean isHungry() {
        return isFounded() && resources.food <= population;
    }

    /**
     * Ближайшая известная нора для жителя. Раньше это был перебор сотен позиций
     * с getBlockEntity; теперь — проход по реестру известных нор (обычно их единицы).
     */
    public static @Nullable RatDenBlockEntity findNearestDen(World world, BlockPos origin, int radius) {
        RatDenBlockEntity best = null;
        double bestDistSq = (double) radius * radius;
        for (BlockPos denPos : KNOWN_DENS) {
            double distSq = origin.getSquaredDistance(denPos);
            if (distSq > bestDistSq) {
                continue;
            }
            if (world.getBlockEntity(denPos) instanceof RatDenBlockEntity den && den.isFounded()) {
                best = den;
                bestDistSq = distSq;
            }
        }
        return best;
    }

    // ------------------------------------------------------------ основание цивилизации
    public void found(String species) {
        this.speciesId = "mouse".equals(species) ? "mouse" : "rat";
        this.clan = Clan.fromSpeciesId(this.speciesId);
        if (world instanceof ServerWorld serverWorld) {
            generatePlanForTier(serverWorld, 0);
        }
        markDirty();
    }

    @Override
    public void markRemoved() {
        KNOWN_DENS.remove(this.pos);
        super.markRemoved();
    }

    // ------------------------------------------------------------ главный тик (раз в секунду)
    public void tick(World world, BlockPos pos, BlockState state) {
        ageTicks++;
        if (world.isClient) {
            return;
        }
        tickCount++;
        if (tickCount % 20 != 0) {
            return;
        }
        KNOWN_DENS.add(pos.toImmutable());

        // Полный скан окрестностей (радиус до 68) — только раз в 5 секунд или пока нора пуста;
        // между сканами работаем по кешу списка жителей. Роли пересчитываем на том же скане.
        List<CivilizationAnimalEntity> members;
        if (tickCount % 100 == 0 || cachedMembers.isEmpty()) {
            cachedMembers = collectMembers(world, true);
            assignRoles(cachedMembers);
            healCitizensNearDen(cachedMembers);
        } else {
            cachedMembers.removeIf(member -> !member.isAlive());
        }
        members = cachedMembers;
        updateCachedCounts(members);

        upkeepTimer++;
        if (upkeepTimer >= 45) {
            upkeepTimer = 0;
            collectUpkeep();
        }

        if (isFounded() && resources.food <= 0 && population > 0) {
            starvingSeconds++;
        } else {
            starvingSeconds = 0;
        }
        if (isFounded() && population > 0 && !kingPresent) {
            kingMissingSeconds++;
        } else {
            kingMissingSeconds = 0;
        }
        if (starvingSeconds >= 240 || kingMissingSeconds >= 120) {
            demoteAfterCollapse(world);
            return;
        }

        tryUpgrade(world);
        processConstruction(world, members);

        spawnTimer++;
        if (spawnTimer >= 30) {
            spawnTimer = 0;
            tryGrowPopulation(world);
        }

        warScanTimer++;
        if (warScanTimer >= 15) {
            warScanTimer = 0;
            scanForWar(world, members);
        }
        if (atWar) {
            warDuration++;
            if (warDuration >= 300) {
                endWar();
            }
        }
        if (warCooldown > 0) {
            warCooldown--;
        }
        processLooting(world, members);
    }

    private void updateCachedCounts(List<CivilizationAnimalEntity> members) {
        population = members.size();
        soldierCount = 0;
        kingPresent = false;
        for (CivilizationAnimalEntity member : members) {
            if (member.getRole() == Role.SOLDIER && !member.isBaby()) {
                soldierCount++;
            }
            if (member.getRole() == Role.KING && !member.isBaby()) {
                kingPresent = true;
            }
        }
    }

    private List<CivilizationAnimalEntity> collectMembers(World world, boolean adopt) {
        List<CivilizationAnimalEntity> result = new ArrayList<>();
        if (!isFounded()) {
            return result;
        }
        int radius = getAdoptionRadius();
        List<CivilizationAnimalEntity> candidates = world.getEntitiesByClass(
                CivilizationAnimalEntity.class,
                new Box(this.pos).expand(radius, 12, radius),
                e -> e.isAlive() && clan.acceptsSpecies(e.getSpeciesId()));
        boolean changed = false;
        for (CivilizationAnimalEntity candidate : candidates) {
            if (candidate.getHomePos() == null) {
                if (adopt) {
                    candidate.setHomePos(this.pos);
                    if (candidate.getClan() != clan) {
                        candidate.setClan(clan);
                    }
                    changed = true;
                }
                result.add(candidate);
            } else if (this.pos.equals(candidate.getHomePos())) {
                result.add(candidate);
            }
        }
        if (changed) {
            markDirty();
        }
        result.sort(Comparator.comparingInt(CivilizationAnimalEntity::getLevel).reversed()
                .thenComparingInt(e -> -e.getXp()));
        return result;
    }

    private void assignRoles(List<CivilizationAnimalEntity> members) {
        if (members.isEmpty()) {
            return;
        }
        CivilizationAnimalEntity king = null;
        // Действующего короля не трогаем: корона переходит только если он погиб/выбыл.
        for (CivilizationAnimalEntity member : members) {
            if (!member.isBaby() && member.getRole() == Role.KING) {
                king = member;
                break;
            }
        }
        if (king == null) {
            for (CivilizationAnimalEntity member : members) {
                if (!member.isBaby()) {
                    king = member;
                    break;
                }
            }
        }
        int soldiersAssigned = 0;
        int soldierCap = getSoldierCap();
        for (CivilizationAnimalEntity member : members) {
            Role desired;
            if (member == king) {
                desired = Role.KING;
            } else if (!member.isBaby() && soldiersAssigned < soldierCap && member.getLevel() >= 2) {
                desired = Role.SOLDIER;
                soldiersAssigned++;
            } else {
                desired = Role.WORKER;
            }
            if (member.getRole() != desired) {
                member.setRole(desired);
            }
        }
    }

    private void collectUpkeep() {
        if (!isFounded() || population <= 0) {
            return;
        }
        // Каждый житель съедает 1 еды в 45 секунд. Нет еды — нет размножения, строек и эволюций.
        resources.tryConsume(new ResourceAmounts(population, 0, 0, 0));
        markDirty();
    }

    private void tryGrowPopulation(World world) {
        if (!isFounded() || population >= getPopulationCap()) {
            return;
        }
        if (resources.food < population * 2 + 3 || constructionQueue.size() > 40) {
            return;
        }
        if (world.getRandom().nextFloat() > 0.6F) {
            return;
        }
        if (!resources.tryConsume(new ResourceAmounts(3, 0, 0, 0))) {
            return;
        }
        spawnCitizen(world, Role.WORKER, world.getRandom().nextFloat() < 0.3F);
        markDirty();
    }

    private @Nullable CivilizationAnimalEntity spawnCitizen(World world, Role role, boolean baby) {
        CivilizationAnimalEntity citizen = "mouse".equals(speciesId)
                ? com.ratcivilization.registry.ModEntities.MOUSE.create(world)
                : com.ratcivilization.registry.ModEntities.RAT.create(world);
        if (citizen == null) {
            return null;
        }
        double angle = world.getRandom().nextDouble() * Math.PI * 2.0;
        double x = this.pos.getX() + 0.5 + Math.cos(angle) * 2.0;
        double z = this.pos.getZ() + 0.5 + Math.sin(angle) * 2.0;
        citizen.refreshPositionAndAngles(x, this.pos.getY() + 1.0, z, world.getRandom().nextFloat() * 360.0F, 0.0F);
        citizen.setClan(clan);
        citizen.setHomePos(this.pos);
        citizen.setRole(role);
        if (baby) {
            citizen.setBreedingAge(-24000);
        }
        world.spawnEntity(citizen);
        return citizen;
    }

    /** Создаёт короля-основателя при основании норы. Вызывается из блока. */
    public @Nullable CivilizationAnimalEntity spawnKing(World world) {
        return spawnCitizen(world, Role.KING, false);
    }

    /** Лечит жителей рядом с норой едой из казны: сначала раненых солдат, потом остальных. */
    private void healCitizensNearDen(List<CivilizationAnimalEntity> members) {
        if (!isFounded() || resources.food <= 0) {
            return;
        }
        for (int pass = 0; pass < 2; pass++) {
            for (CivilizationAnimalEntity member : members) {
                boolean soldier = member.getRole() == Role.SOLDIER || member.getRole() == Role.KING;
                if ((pass == 0) != soldier || member.isBaby()) {
                    continue;
                }
                if (member.getHealth() >= member.getMaxHealth() * 0.7F) {
                    continue;
                }
                if (member.squaredDistanceTo(Vec3d.ofCenter(this.pos)) > 36.0) {
                    continue;
                }
                if (resources.tryConsume(new ResourceAmounts(1, 0, 0, 0))) {
                    member.heal(3.0F);
                }
            }
        }
        markDirty();
    }

    // ------------------------------------------------------------ эволюция поселения
    private void tryUpgrade(World world) {
        if (!isFounded() || tier >= 4 || !constructionQueue.isEmpty() || starvingSeconds > 0) {
            return;
        }
        int target = tier + 1;
        ResourceAmounts cost = UPGRADE_COSTS[target];
        if (!resources.canAfford(cost)) {
            return;
        }
        resources.tryConsume(cost);
        tier = target;
        generatePlanForTier(world, tier);
        world.playSound(null, this.pos, SoundEvents.BLOCK_BELL_USE, SoundCategory.BLOCKS, 0.8F, 1.0F);
        markDirty();
    }

    private void demoteAfterCollapse(World world) {
        if (tier > 0) {
            tier--;
        }
        atWar = false;
        enemyDenPos = null;
        warDuration = 0;
        starvingSeconds = 0;
        kingMissingSeconds = 0;
        constructionQueue.clear();
        cachedSiteEntry = null;
        cachedSite = null;
        if (isFounded()) {
            generatePlanForTier(world, tier);
        }
        markDirty();
    }

    // ------------------------------------------------------------ строительство
    public @Nullable BlockPos getCurrentConstructionSite() {
        String head = constructionQueue.peek();
        if (head == null) {
            return null;
        }
        if (head.equals(cachedSiteEntry)) {
            return cachedSite;
        }
        String[] position = head.split("\\|")[0].split(",");
        cachedSite = new BlockPos(Integer.parseInt(position[0]), Integer.parseInt(position[1]), Integer.parseInt(position[2]));
        cachedSiteEntry = head;
        return cachedSite;
    }

    private void processConstruction(World world, List<CivilizationAnimalEntity> members) {
        if (constructionQueue.isEmpty() || isHungry()) {
            return;
        }
        BlockPos site = getCurrentConstructionSite();
        if (site == null) {
            return;
        }
        for (CivilizationAnimalEntity member : members) {
            if (member.getRole() == Role.WORKER && !member.isBaby()
                    && member.squaredDistanceTo(Vec3d.ofCenter(site)) < 16.0) {
                tryAdvanceConstruction(member);
                return;
            }
        }
    }

    /** Ставит следующий блок плана, если строитель рядом и ресурсов хватает. */
    public boolean tryAdvanceConstruction(CivilizationAnimalEntity builder) {
        if (constructionQueue.isEmpty() || !(builder.getWorld() instanceof ServerWorld world)) {
            return false;
        }
        if (ageTicks - lastBuildTick < 8) {
            return false;
        }
        String entry = constructionQueue.peek();
        if (entry == null) {
            return false;
        }
        String[] split = entry.split("\\|");
        BlockPos target = getCurrentConstructionSite();
        if (target == null) {
            return false;
        }
        Identifier blockId = Identifier.tryParse(split[1]);
        if (blockId == null) {
            constructionQueue.poll();
            cachedSiteEntry = null;
            cachedSite = null;
            return true;
        }
        Block block = Registries.BLOCK.get(blockId);
        if (block == null || block == Blocks.AIR) {
            constructionQueue.poll();
            cachedSiteEntry = null;
            cachedSite = null;
            return true;
        }
        if (builder.squaredDistanceTo(Vec3d.ofCenter(target)) > 20.0) {
            return false;
        }
        BlockState current = world.getBlockState(target);
        if (current.isOf(block)) {
            constructionQueue.poll();
            cachedSiteEntry = null;
            cachedSite = null;
            lastBuildTick = ageTicks;
            return true;
        }
        if (!canOverwrite(world, target, current)) {
            constructionQueue.poll();
            cachedSiteEntry = null;
            cachedSite = null;
            markDirty();
            return true;
        }
        ResourceAmounts cost = constructionCost(blockId.getPath());
        if (!resources.tryConsume(cost)) {
            return false;
        }
        world.setBlockState(target, block.getDefaultState(), Block.NOTIFY_ALL);
        constructionQueue.poll();
            cachedSiteEntry = null;
            cachedSite = null;
        lastBuildTick = ageTicks;
        builder.gainXp(2);
        world.playSound(null, target, SoundEvents.BLOCK_WOOD_PLACE, SoundCategory.BLOCKS, 0.5F, 1.0F);
        markDirty();
        return true;
    }

    private boolean canOverwrite(World world, BlockPos target, BlockState current) {
        if (current.isAir() || current.isReplaceable() || !current.getFluidState().isEmpty()) {
            return true;
        }
        String path = Registries.BLOCK.getId(current.getBlock()).getPath();
        return path.equals("grass_block") || path.equals("dirt") || path.equals("coarse_dirt")
                || path.equals("rooted_dirt") || path.equals("sand") || path.equals("red_sand")
                || path.equals("gravel") || path.equals("clay") || path.equals("moss_block")
                || path.equals("snow") || path.equals("snow_block")
                || path.endsWith("_leaves") || path.equals("short_grass") || path.equals("tall_grass")
                || path.equals("fern") || path.equals("large_fern");
    }

    private ResourceAmounts constructionCost(String blockPath) {
        if (blockPath.contains("gold_block") || blockPath.contains("glowstone")) {
            return new ResourceAmounts(0, 0, 0, 1);
        }
        if (blockPath.contains("stone") || blockPath.contains("bricks") || blockPath.contains("cobble")
                || blockPath.equals("farmland") || blockPath.equals("dirt")) {
            return new ResourceAmounts(0, 0, 1, 0);
        }
        if (blockPath.contains("log") || blockPath.contains("planks") || blockPath.contains("fence")
                || blockPath.contains("slab") || blockPath.equals("chest") || blockPath.contains("glass_pane")) {
            return new ResourceAmounts(0, 1, 0, 0);
        }
        return new ResourceAmounts(0, 0, 0, 0);
    }

    private void generatePlanForTier(World world, int planTier) {
        BlockPos c = this.pos;
        switch (planTier) {
            case 0 -> {
                // Лагерь: расчистка вокруг норы, первый домик и грядки.
                addNestClearing(world);
                addHouse(world, c.getX() + 7, c.getZ() - 4, 5, 5, "minecraft:oak_planks", "minecraft:spruce_planks");
                addFarm(world, c.getX() - 7, c.getZ() + 4, 4);
            }
            case 1 -> {
                addHouse(world, c.getX() - 7, c.getZ() - 7, 5, 5, "minecraft:birch_planks", "minecraft:oak_planks");
                addHouse(world, c.getX() + 8, c.getZ() + 6, 5, 5, "minecraft:oak_planks", "minecraft:spruce_planks");
                addWallRing(world, 11, "minecraft:oak_fence");
                addLampPost(world, c.getX() + 3, c.getZ() + 3);
                addLampPost(world, c.getX() - 3, c.getZ() - 3);
            }
            case 2 -> {
                // Город: каменные казармы, кладовая и каменная стена.
                addHouse(world, c.getX() + 8, c.getZ() - 8, 7, 5, "minecraft:stone_bricks", "minecraft:cobblestone");
                addPantry(world, c.getX() - 8, c.getZ() + 8);
                addFarm(world, c.getX() + 7, c.getZ() + 9, 6);
                addWallRing(world, 14, "minecraft:stone_bricks");
            }
            case 3 -> {
                addTower(world, c.getX() + 13, c.getZ() - 13);
                addTower(world, c.getX() - 13, c.getZ() + 13);
                addHouse(world, c.getX() - 9, c.getZ() - 9, 7, 5, "minecraft:spruce_planks", "minecraft:dark_oak_planks");
                addHouse(world, c.getX() + 9, c.getZ() + 9, 7, 5, "minecraft:dark_oak_planks", "minecraft:oak_planks");
            }
            case 4 -> {
                // Королевство: дворец с золотым троном и башнями по углам.
                addPalace(world, c.getX(), c.getZ() - 17);
                addTower(world, c.getX() + 13, c.getZ() + 13);
                addTower(world, c.getX() - 13, c.getZ() - 13);
                addWallRing(world, 17, "minecraft:stone_bricks");
            }
            default -> {
            }
        }
    }

    private void enqueue(BlockPos pos, String blockId) {
        constructionQueue.add(pos.getX() + "," + pos.getY() + "," + pos.getZ() + "|" + blockId);
    }

    private int groundY(World world, int x, int z) {
        return world.getTopY(Heightmap.Type.WORLD_SURFACE, x, z) - 1;
    }

    private void addNestClearing(World world) {
        int cx = this.pos.getX();
        int cz = this.pos.getZ();
        for (int x = cx - 2; x <= cx + 2; x++) {
            for (int z = cz - 2; z <= cz + 2; z++) {
                if (x == cx && z == cz) {
                    continue;
                }
                enqueue(new BlockPos(x, groundY(world, x, z), z), "minecraft:dirt");
            }
        }
    }

    private void addHouse(World world, int cx, int cz, int width, int depth, String wallId, String roofId) {
        int x0 = cx - width / 2;
        int x1 = cx + width / 2;
        int z0 = cz - depth / 2;
        int z1 = cz + depth / 2;
        // Пол
        for (int x = x0; x <= x1; x++) {
            for (int z = z0; z <= z1; z++) {
                enqueue(new BlockPos(x, groundY(world, x, z), z), "minecraft:oak_planks");
            }
        }
        int baseY = groundY(world, cx, cz);
        // Стены: два ряда, дверной проём спереди и окна вторым рядом.
        for (int level = 1; level <= 2; level++) {
            for (int x = x0; x <= x1; x++) {
                for (int z = z0; z <= z1; z++) {
                    boolean perimeter = x == x0 || x == x1 || z == z0 || z == z1;
                    if (!perimeter) {
                        continue;
                    }
                    boolean door = z == z1 && x == cx;
                    if (door) {
                        continue;
                    }
                    boolean window = level == 2 && ((x + z) % 2 == 0);
                    enqueue(new BlockPos(x, baseY + level, z), window ? "minecraft:glass_pane" : wallId);
                }
            }
        }
        enqueue(new BlockPos(cx, baseY + 2, cz), "minecraft:lantern");
        // Крыша в два уступа.
        for (int x = x0 - 1; x <= x1 + 1; x++) {
            for (int z = z0 - 1; z <= z1 + 1; z++) {
                enqueue(new BlockPos(x, baseY + 3, z), roofId);
            }
        }
        for (int x = x0 + 1; x <= x1 - 1; x++) {
            for (int z = z0 + 1; z <= z1 - 1; z++) {
                enqueue(new BlockPos(x, baseY + 4, z), roofId);
            }
        }
    }

    private void addFarm(World world, int cx, int cz, int size) {
        int half = size / 2;
        for (int x = cx - half; x <= cx + half; x++) {
            for (int z = cz - half; z <= cz + half; z++) {
                int y = groundY(world, x, z);
                if (x == cx && z == cz) {
                    enqueue(new BlockPos(x, y, z), "minecraft:water");
                } else {
                    enqueue(new BlockPos(x, y, z), "minecraft:farmland");
                    enqueue(new BlockPos(x, y + 1, z), "minecraft:wheat");
                }
            }
        }
    }

    private void addPantry(World world, int cx, int cz) {
        int baseY = groundY(world, cx, cz);
        for (int x = cx - 2; x <= cx + 2; x++) {
            for (int z = cz - 2; z <= cz + 2; z++) {
                enqueue(new BlockPos(x, groundY(world, x, z), z), "minecraft:cobblestone");
            }
        }
        for (int x = cx - 2; x <= cx + 2; x++) {
            for (int z = cz - 2; z <= cz + 2; z++) {
                boolean perimeter = x == cx - 2 || x == cx + 2 || z == cz - 2 || z == cz + 2;
                if (perimeter && !(z == cz + 2 && x == cx)) {
                    enqueue(new BlockPos(x, baseY + 1, z), "minecraft:stone_bricks");
                }
            }
        }
        enqueue(new BlockPos(cx, baseY + 1, cz), "minecraft:chest");
        enqueue(new BlockPos(cx, baseY + 2, cz - 2), "minecraft:lantern");
        enqueue(new BlockPos(cx, baseY + 2, cz + 2), "minecraft:lantern");
    }

    private void addWallRing(World world, int radius, String blockId) {
        int cx = this.pos.getX();
        int cz = this.pos.getZ();
        for (int offset = -radius; offset <= radius; offset++) {
            int[][] edgePoints = {
                    {cx + offset, cz - radius}, {cx + offset, cz + radius},
                    {cx - radius, cz + offset}, {cx + radius, cz + offset}
            };
            for (int[] point : edgePoints) {
                boolean entrance = (point[0] == cx && Math.abs(point[1] - cz) == radius)
                        || (point[1] == cz && Math.abs(point[0] - cx) == radius);
                if (entrance) {
                    continue;
                }
                int y = groundY(world, point[0], point[1]);
                enqueue(new BlockPos(point[0], y + 1, point[1]), blockId);
                if (blockId.contains("stone")) {
                    enqueue(new BlockPos(point[0], y + 2, point[1]), blockId);
                }
            }
        }
    }

    private void addTower(World world, int cx, int cz) {
        int baseY = groundY(world, cx, cz);
        for (int level = 1; level <= 6; level++) {
            for (int x = cx - 1; x <= cx + 1; x++) {
                for (int z = cz - 1; z <= cz + 1; z++) {
                    boolean perimeter = x != cx || z != cz;
                    if (perimeter) {
                        enqueue(new BlockPos(x, baseY + level, z), "minecraft:stone_bricks");
                    }
                }
            }
        }
        enqueue(new BlockPos(cx, baseY + 3, cz), "minecraft:oak_planks");
        enqueue(new BlockPos(cx, baseY + 6, cz), "minecraft:lantern");
        for (int x = cx - 1; x <= cx + 1; x++) {
            for (int z = cz - 1; z <= cz + 1; z++) {
                enqueue(new BlockPos(x, baseY + 7, z), "minecraft:spruce_planks");
            }
        }
        enqueue(new BlockPos(cx, baseY + 8, cz), "minecraft:glowstone");
    }

    private void addLampPost(World world, int x, int z) {
        int y = groundY(world, x, z);
        enqueue(new BlockPos(x, y + 1, z), "minecraft:oak_fence");
        enqueue(new BlockPos(x, y + 2, z), "minecraft:lantern");
    }

    private void addPalace(World world, int cx, int cz) {
        int baseY = groundY(world, cx, cz);
        for (int x = cx - 4; x <= cx + 4; x++) {
            for (int z = cz - 3; z <= cz + 3; z++) {
                enqueue(new BlockPos(x, groundY(world, x, z), z), "minecraft:stone_bricks");
            }
        }
        // Трон: золотая глыба на каменном возвышении у дальней стены.
        enqueue(new BlockPos(cx - 1, baseY + 1, cz - 3), "minecraft:stone_bricks");
        enqueue(new BlockPos(cx + 1, baseY + 1, cz - 3), "minecraft:stone_bricks");
        enqueue(new BlockPos(cx, baseY + 1, cz - 3), "minecraft:gold_block");
        enqueue(new BlockPos(cx, baseY + 2, cz - 3), "minecraft:gold_block");
        enqueue(new BlockPos(cx - 2, baseY + 1, cz - 3), "minecraft:red_banner");
        enqueue(new BlockPos(cx + 2, baseY + 1, cz - 3), "minecraft:red_banner");
        enqueue(new BlockPos(cx - 4, baseY + 1, cz), "minecraft:lantern");
        enqueue(new BlockPos(cx + 4, baseY + 1, cz), "minecraft:lantern");
    }

    // ------------------------------------------------------------ войны
    private void scanForWar(World world, List<CivilizationAnimalEntity> members) {
        if (!isFounded()) {
            return;
        }
        if (atWar) {
            if (enemyDenPos == null || !(world.getBlockEntity(enemyDenPos) instanceof RatDenBlockEntity)
                    || population == 0) {
                endWar();
            }
            return;
        }
        if (warCooldown > 0 || tier < 1) {
            return;
        }
        RatDenBlockEntity nearestEnemy = null;
        double bestDistSq = 96.0 * 96.0;
        for (BlockPos otherPos : KNOWN_DENS) {
            if (otherPos.equals(this.pos)) {
                continue;
            }
            if (!(world.getBlockEntity(otherPos) instanceof RatDenBlockEntity other)) {
                continue;
            }
            if (!other.isFounded() || !resourceClanHostile(other)) {
                continue;
            }
            double d = this.pos.getSquaredDistance(otherPos);
            if (d < bestDistSq) {
                bestDistSq = d;
                nearestEnemy = other;
            }
        }
        if (nearestEnemy == null) {
            return;
        }
        long mySoldiers = members.stream()
                .filter(m -> m.getRole() == Role.SOLDIER && !m.isBaby())
                .count();
        if (mySoldiers < 1 || nearestEnemy.getSoldierCount() < 1) {
            return;
        }
        if (resources.food < population * 2) {
            return; // Голодная цивилизация в набеги не ходит.
        }
        startWarWith(nearestEnemy);
    }

    private boolean resourceClanHostile(RatDenBlockEntity other) {
        return clan.isHostileTo(other.clan);
    }

    private void startWarWith(RatDenBlockEntity other) {
        this.atWar = true;
        this.enemyDenPos = other.pos.toImmutable();
        this.warDuration = 0;
        other.atWar = true;
        other.enemyDenPos = this.pos.toImmutable();
        other.warDuration = 0;
        world.playSound(null, this.pos, SoundEvents.BLOCK_BELL_USE, SoundCategory.BLOCKS, 1.0F, 0.7F);
        markDirty();
        other.markDirty();
    }

    private void endWar() {
        BlockPos enemy = this.enemyDenPos;
        atWar = false;
        enemyDenPos = null;
        warDuration = 0;
        warCooldown = 600;
        lootTimer = 0;
        if (enemy != null && world != null && world.getBlockEntity(enemy) instanceof RatDenBlockEntity other) {
            other.atWar = false;
            other.enemyDenPos = null;
            other.warCooldown = 600;
            other.warDuration = 0;
            other.markDirty();
        }
        markDirty();
    }

    /** Враг у норы при живом гарнизоне воюет; без гарнизона гонит добычу к себе каждые 5 секунд. */
    private void processLooting(World world, List<CivilizationAnimalEntity> members) {
        if (!isFounded() || !atWar || enemyDenPos == null) {
            lootTimer = 0;
            return;
        }
        boolean enemyNear = !world.getEntitiesByClass(CivilizationAnimalEntity.class,
                new Box(this.pos).expand(5, 3, 5),
                e -> e.isAlive() && enemyDenPos.equals(e.getHomePos())).isEmpty();
        boolean defendersNear = members.stream()
                .anyMatch(m -> m.getRole() != Role.WORKER && !m.isBaby()
                        && m.squaredDistanceTo(Vec3d.ofCenter(this.pos)) < 144.0);
        if (!enemyNear || defendersNear) {
            lootTimer = 0;
            return;
        }
        lootTimer++;
        if (lootTimer < 5) {
            return;
        }
        lootTimer = 0;
        if (world.getBlockEntity(enemyDenPos) instanceof RatDenBlockEntity raiderDen) {
            ResourceAmounts loot = new ResourceAmounts(
                    Math.min(10, resources.food / 4),
                    Math.min(6, resources.wood / 4),
                    Math.min(6, resources.stone / 4),
                    Math.min(2, resources.gold / 4));
            if (!loot.isEmpty()) {
                resources.food -= loot.food;
                resources.wood -= loot.wood;
                resources.stone -= loot.stone;
                resources.gold -= loot.gold;
                raiderDen.deposit(loot);
                markDirty();
            }
        }
    }

    // ------------------------------------------------------------ NBT
    @Override
    public NbtCompound writeNbt(NbtCompound nbt) {
        super.writeNbt(nbt);
        nbt.putString("Clan", clan.name());
        nbt.putString("Species", speciesId);
        nbt.putInt("Tier", tier);
        nbt.putInt("Food", resources.food);
        nbt.putInt("Wood", resources.wood);
        nbt.putInt("Stone", resources.stone);
        nbt.putInt("Gold", resources.gold);
        nbt.putBoolean("AtWar", atWar);
        if (enemyDenPos != null) {
            nbt.putLong("EnemyDenPos", enemyDenPos.asLong());
        }
        NbtList list = new NbtList();
        for (String entry : constructionQueue) {
            list.add(NbtString.of(entry));
        }
        nbt.put("Construction", list);
        return nbt;
    }

    @Override
    public void readNbt(NbtCompound nbt) {
        super.readNbt(nbt);
        try {
            clan = Clan.valueOf(nbt.getString("Clan"));
        } catch (IllegalArgumentException | NullPointerException e) {
            clan = Clan.NONE;
        }
        speciesId = nbt.contains("Species") ? nbt.getString("Species") : "rat";
        tier = Math.max(0, Math.min(4, nbt.getInt("Tier")));
        resources.food = nbt.getInt("Food");
        resources.wood = nbt.getInt("Wood");
        resources.stone = nbt.getInt("Stone");
        resources.gold = nbt.getInt("Gold");
        atWar = nbt.getBoolean("AtWar");
        enemyDenPos = nbt.contains("EnemyDenPos") ? BlockPos.fromLong(nbt.getLong("EnemyDenPos")) : null;
        constructionQueue.clear();
        NbtList list = nbt.getList("Construction", net.minecraft.nbt.NbtElement.STRING_TYPE);
        for (int i = 0; i < list.size(); i++) {
            constructionQueue.add(list.getString(i));
        }
    }
}
