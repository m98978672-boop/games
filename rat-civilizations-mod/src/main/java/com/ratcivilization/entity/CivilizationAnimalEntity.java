package com.ratcivilization.entity;

import com.ratcivilization.block.RatDenBlockEntity;
import com.ratcivilization.entity.ai.BuildGoal;
import com.ratcivilization.entity.ai.FleeCatGoal;
import com.ratcivilization.entity.ai.FleeDangerGoal;
import com.ratcivilization.entity.ai.ForageHaulGoal;
import com.ratcivilization.entity.ai.RestGoal;
import com.ratcivilization.entity.ai.StayNearHomeGoal;
import com.ratcivilization.entity.ai.WarGoal;
import com.ratcivilization.logic.ResourceAmounts;
import com.ratcivilization.registry.ModItems;
import net.minecraft.entity.EntityType;
import net.minecraft.entity.attribute.EntityAttributeInstance;
import net.minecraft.entity.attribute.EntityAttributes;
import net.minecraft.entity.LivingEntity;
import net.minecraft.entity.ai.goal.AnimalMateGoal;
import net.minecraft.entity.ai.goal.FollowParentGoal;
import net.minecraft.entity.ai.goal.LookAroundGoal;
import net.minecraft.entity.ai.goal.LookAtEntityGoal;
import net.minecraft.entity.ai.goal.SwimGoal;
import net.minecraft.entity.ai.goal.TemptGoal;
import net.minecraft.entity.ai.goal.WanderAroundFarGoal;
import net.minecraft.entity.damage.DamageSource;
import net.minecraft.entity.passive.AnimalEntity;
import net.minecraft.entity.passive.PassiveEntity;
import net.minecraft.entity.player.PlayerEntity;
import net.minecraft.item.Item;
import net.minecraft.item.ItemStack;
import net.minecraft.nbt.NbtCompound;
import net.minecraft.recipe.Ingredient;
import net.minecraft.server.world.ServerWorld;
import net.minecraft.sound.SoundCategory;
import net.minecraft.sound.SoundEvent;
import net.minecraft.sound.SoundEvents;
import net.minecraft.util.ActionResult;
import net.minecraft.util.Hand;
import net.minecraft.util.math.BlockPos;
import net.minecraft.world.World;
import org.jetbrains.annotations.Nullable;

import java.util.HashMap;
import java.util.Map;

/**
 * Базовый житель цивилизации: крыса или мышь.
 * Живёт при норе, эволюционирует от опыта (сбор, строительство, войны),
 * носит ресурсы домой, воюет с чужим кланом и убегает от котов.
 */
public abstract class CivilizationAnimalEntity extends AnimalEntity {
    private static final net.minecraft.entity.data.TrackedData<Byte> CLAN_ID =
            net.minecraft.entity.data.DataTracker.registerData(CivilizationAnimalEntity.class, net.minecraft.entity.data.TrackedDataHandlerRegistry.BYTE);
    private static final net.minecraft.entity.data.TrackedData<Byte> ROLE_ID =
            net.minecraft.entity.data.DataTracker.registerData(CivilizationAnimalEntity.class, net.minecraft.entity.data.TrackedDataHandlerRegistry.BYTE);
    private static final net.minecraft.entity.data.TrackedData<Byte> TASK_ID =
            net.minecraft.entity.data.DataTracker.registerData(CivilizationAnimalEntity.class, net.minecraft.entity.data.TrackedDataHandlerRegistry.BYTE);
    private static final net.minecraft.entity.data.TrackedData<Byte> LEVEL_ID =
            net.minecraft.entity.data.DataTracker.registerData(CivilizationAnimalEntity.class, net.minecraft.entity.data.TrackedDataHandlerRegistry.BYTE);

    /** Пороги суммарного опыта для уровней 2..5. */
    private static final int[] XP_THRESHOLDS = {20, 50, 100, 180};
    public static final int MAX_LEVEL = 5;

    protected @Nullable BlockPos homePos;
    protected @Nullable BlockPos warTargetDen;
    protected int xp;
    protected int attackCooldown;
    protected int taskTimer;
    private RatDenBlockEntity cachedDen;
    private int denCacheAge = -1000;

    private final ResourceAmounts carried = new ResourceAmounts();
    private int carriedUnits;

    protected CivilizationAnimalEntity(EntityType<? extends AnimalEntity> entityType, World world) {
        super(entityType, world);
    }

    // ------------------------------------------------------------------ вид
    public abstract String getSpeciesId();

    public abstract float getBaseHealth();

    public abstract float getBaseAttack();

    public abstract float getBaseSpeed();

    protected abstract boolean isFavoriteFood(ItemStack stack);

    /** Предметы для TemptGoal: животное идёт за игроком, держащим эту еду. */
    public abstract Item[] getFavoriteFoodItems();

    @Override
    protected boolean isBreedingItem(ItemStack stack) {
        return isFavoriteFood(stack);
    }

    // ------------------------------------------------------------ синхронизация
    @Override
    protected void initDataTracker() {
        super.initDataTracker();
        this.dataTracker.startTracking(CLAN_ID, (byte) Clan.NONE.ordinal());
        this.dataTracker.startTracking(ROLE_ID, (byte) Role.WORKER.ordinal());
        this.dataTracker.startTracking(TASK_ID, (byte) Task.IDLE.ordinal());
        this.dataTracker.startTracking(LEVEL_ID, (byte) 1);
    }

    public Clan getClan() {
        return Clan.byOrdinal(this.dataTracker.get(CLAN_ID));
    }

    public void setClan(Clan clan) {
        this.dataTracker.set(CLAN_ID, (byte) clan.ordinal());
    }

    public Role getRole() {
        return Role.byOrdinal(this.dataTracker.get(ROLE_ID));
    }

    public void setRole(Role role) {
        this.dataTracker.set(ROLE_ID, (byte) role.ordinal());
        refreshScaledAttributes();
    }

    public Task getTask() {
        return Task.byOrdinal(this.dataTracker.get(TASK_ID));
    }

    public void setTask(Task task) {
        this.dataTracker.set(TASK_ID, (byte) task.ordinal());
    }

    public int getLevel() {
        return Math.max(1, Math.min(MAX_LEVEL, this.dataTracker.get(LEVEL_ID)));
    }

    public int getXp() {
        return xp;
    }

    public String getEvolutionStageName() {
        return switch (getLevel()) {
            case 1 -> "Детёныш";
            case 2 -> "Собиратель";
            case 3 -> getRole() == Role.SOLDIER ? "Воин" : "Труженик";
            case 4 -> "Ветеран";
            default -> switch (getRole()) {
                case KING -> "Легенда клана";
                case SOLDIER -> "Чемпион";
                default -> "Мастер";
            };
        };
    }

    /** Детёныши не воюют и не несут ресурсы — они просто растут рядом с норой. */
    public boolean canWork() {
        return !isBaby();
    }

    // ------------------------------------------------------------ дом и нора
    public @Nullable BlockPos getHomePos() {
        return homePos;
    }

    public void setHomePos(@Nullable BlockPos pos) {
        BlockPos newPos = pos == null ? null : pos.toImmutable();
        boolean unchanged = newPos == null ? homePos == null : newPos.equals(homePos);
        if (!unchanged) {
            cachedDen = null;
            denCacheAge = -1000;
        }
        this.homePos = newPos;
    }

    /**
     * Тратит ли этот тик на дорогое сканирование окрестностей.
     * Offset по id сущности размазывает сканы разных жителей по времени,
     * чтобы 30 жителей не сканировали мир в один и тот же тик.
     */
    public boolean isGoalScanTick(int period) {
        if (period <= 1) {
            return true;
        }
        int offset = getId() & 1023;
        return (age + offset) % period == 0;
    }

    public @Nullable BlockPos getWarTargetDen() {
        return warTargetDen;
    }

    public void setWarTargetDen(@Nullable BlockPos pos) {
        this.warTargetDen = pos == null ? null : pos.toImmutable();
    }

    public @Nullable RatDenBlockEntity getDen() {
        if (homePos == null || getWorld().isClient) {
            return null;
        }
        // Кеш на 5 секунд: getBlockEntity на каждый вызов из ИИ целей — дорого,
        // а нора за это время не переезжает. Сломанную нору отсекает isRemoved().
        if (cachedDen != null && !cachedDen.isRemoved()
                && homePos.equals(cachedDen.getPos()) && age - denCacheAge < 100) {
            return cachedDen;
        }
        RatDenBlockEntity found = getWorld().getBlockEntity(homePos) instanceof RatDenBlockEntity den ? den : null;
        cachedDen = found;
        denCacheAge = age;
        return found;
    }

    /** Ищет ближайшую нору любого клана в радиусе — для сбора и войны. */
    public @Nullable RatDenBlockEntity findNearestDen(int radius) {
        if (getWorld().isClient) {
            return null;
        }
        return RatDenBlockEntity.findNearestDen(getWorld(), getBlockPos(), radius);
    }

    // ------------------------------------------------------------ переносимые ресурсы
    public ResourceAmounts getCarried() {
        return carried;
    }

    public int getCarriedUnits() {
        return carriedUnits;
    }

    /** Сколько предметов житель может нести зараз: растёт с эволюцией (16..80). */
    public int getCarryCapacity() {
        return 16 + (getLevel() - 1) * 16;
    }

    public boolean hasCarriedResources() {
        return carriedUnits > 0;
    }

    public void addCarried(ResourceAmounts amounts, int units) {
        carried.add(amounts);
        carriedUnits += units;
    }

    public ResourceAmounts takeCarried() {
        ResourceAmounts result = new ResourceAmounts(carried.food, carried.wood, carried.stone, carried.gold);
        carried.food = 0;
        carried.wood = 0;
        carried.stone = 0;
        carried.gold = 0;
        int units = carriedUnits;
        carriedUnits = 0;
        if (units > 0 && getWorld() instanceof ServerWorld) {
            gainXp(units);
        }
        return result;
    }

    // ------------------------------------------------------------ опыт и эволюция
    public void gainXp(int amount) {
        if (amount <= 0 || getLevel() >= MAX_LEVEL) {
            return;
        }
        xp += amount;
        while (getLevel() < MAX_LEVEL && xp >= XP_THRESHOLDS[getLevel() - 1]) {
            this.dataTracker.set(LEVEL_ID, (byte) (getLevel() + 1));
            refreshScaledAttributes();
            heal(4.0F);
            if (!getWorld().isClient) {
                getWorld().playSound(null, getBlockPos(), SoundEvents.ENTITY_PLAYER_LEVELUP,
                        SoundCategory.NEUTRALS, 0.4F, 1.5F);
            }
        }
    }

    /** Атрибуты растут с уровнем и ролью: солдат крепче рабочего, король — крепче всех. */
    public void refreshScaledAttributes() {
        int levelBonus = (getLevel() - 1);
        float roleHealth = switch (getRole()) {
            case SOLDIER -> 4.0F;
            case KING -> 8.0F;
            default -> 0.0F;
        };
        float roleAttack = switch (getRole()) {
            case SOLDIER -> 2.0F;
            case KING -> 3.0F;
            default -> 0.0F;
        };
        setBaseAttribute(EntityAttributes.GENERIC_MAX_HEALTH, getBaseHealth() + levelBonus * 3.0F + roleHealth);
        setBaseAttribute(EntityAttributes.GENERIC_ATTACK_DAMAGE, getBaseAttack() + levelBonus * 1.0F + roleAttack);
        setBaseAttribute(EntityAttributes.GENERIC_MOVEMENT_SPEED, getBaseSpeed() + levelBonus * 0.012F);
    }

    private void setBaseAttribute(net.minecraft.entity.attribute.EntityAttribute attribute, double value) {
        EntityAttributeInstance instance = getAttributeInstance(attribute);
        if (instance != null) {
            instance.setBaseValue(value);
        }
    }

    public float getAttackDamageValue() {
        EntityAttributeInstance instance = getAttributeInstance(EntityAttributes.GENERIC_ATTACK_DAMAGE);
        return instance == null ? getBaseAttack() : (float) instance.getValue();
    }

    // ------------------------------------------------------------ вражда
    public boolean isHostileTo(CivilizationAnimalEntity other) {
        return isHostileTo(other, getDen(), other == null ? null : other.getDen());
    }

    boolean isHostileTo(CivilizationAnimalEntity other, @Nullable RatDenBlockEntity myDen,
                        @Nullable RatDenBlockEntity theirDen) {
        if (other == null || !other.isAlive() || other.isBaby()) {
            return false;
        }
        Clan mine = getClan();
        Clan theirs = other.getClan();
        if (!mine.isHostileTo(theirs)) {
            return false;
        }
        if (myDen != null && myDen.getEnemyDenPos() != null
                && myDen.getEnemyDenPos().equals(other.getHomePos())) {
            return true;
        }
        if (theirDen != null && theirDen.getEnemyDenPos() != null
                && theirDen.getEnemyDenPos().equals(getHomePos())) {
            return true;
        }
        // Соседние цивилизации встречаются на границе территорий — стычки неизбежны.
        return getHomePos() != null && other.getHomePos() != null && !getHomePos().equals(other.getHomePos());
    }

    public @Nullable CivilizationAnimalEntity findHostileTarget(int range) {
        if (getWorld().isClient) {
            return null;
        }
        // Своя нора резолвится один раз на скан, чужие — по одной записи на нору-кандидата,
        // а не по getBlockEntity на каждого встречного жителя.
        RatDenBlockEntity myDen = getDen();
        Map<BlockPos, RatDenBlockEntity> denCache = new HashMap<>();
        CivilizationAnimalEntity best = null;
        double bestDistSq = (double) range * range;
        for (CivilizationAnimalEntity candidate : getWorld().getEntitiesByClass(CivilizationAnimalEntity.class,
                getBoundingBox().expand(range), other -> other != this)) {
            RatDenBlockEntity theirDen = denFor(candidate, denCache);
            if (!isHostileTo(candidate, myDen, theirDen)) {
                continue;
            }
            double distSq = squaredDistanceTo(candidate);
            // Фокус огня: раненый враг лучше чуть более близкого здорового.
            double healthFraction = candidate.getMaxHealth() > 0.0F
                    ? candidate.getHealth() / candidate.getMaxHealth() : 1.0F;
            double score = distSq * (0.55 + 0.45 * healthFraction);
            if (score < bestDistSq) {
                bestDistSq = score;
                best = candidate;
            }
        }
        return best;
    }

    private @Nullable RatDenBlockEntity denFor(CivilizationAnimalEntity other,
                                                Map<BlockPos, RatDenBlockEntity> denCache) {
        BlockPos home = other.getHomePos();
        if (home == null) {
            return null;
        }
        if (!denCache.containsKey(home)) {
            denCache.put(home, other.getDen());
        }
        return denCache.get(home);
    }

    // ------------------------------------------------------------ ИИ
    @Override
    protected void initGoals() {
        // Явный список вместо super.initGoals(): приоритеты расставлены под цивилизацию.
        // Ванильный WanderAroundFar уведён в конец, чтобы не перебивал патруль, отдых и возврат домой;
        // на своих местах остались плавание, бегство от урона, размножение, след за игроком и родителями.
        this.goalSelector.add(0, new SwimGoal(this));
        this.goalSelector.add(1, new FleeDangerGoal(this));
        this.goalSelector.add(1, new FleeCatGoal(this));
        this.goalSelector.add(2, new WarGoal(this));
        this.goalSelector.add(3, new BuildGoal(this));
        this.goalSelector.add(4, new ForageHaulGoal(this));
        this.goalSelector.add(5, new AnimalMateGoal(this, 1.0));
        this.goalSelector.add(6, new TemptGoal(this, 1.25, Ingredient.ofItems(getFavoriteFoodItems()), false));
        this.goalSelector.add(7, new FollowParentGoal(this, 1.1));
        this.goalSelector.add(8, new RestGoal(this));
        this.goalSelector.add(9, new StayNearHomeGoal(this));
        this.goalSelector.add(10, new WanderAroundFarGoal(this, 1.0, 0.001F));
        this.goalSelector.add(11, new LookAtEntityGoal<>(this, PlayerEntity.class, 6.0F));
        this.goalSelector.add(12, new LookAroundGoal(this));
    }

    @Override
    public void tick() {
        super.tick();
        if (attackCooldown > 0) {
            attackCooldown--;
        }
        if (taskTimer > 0) {
            taskTimer--;
            if (taskTimer == 0 && getTask() == Task.FLEE) {
                setTask(Task.IDLE);
            }
        }
    }

    public boolean tryMeleeAttack(CivilizationAnimalEntity target) {
        return tryMeleeAttack((LivingEntity) target);
    }

    public boolean tryMeleeAttack(LivingEntity target) {
        if (attackCooldown > 0 || target == null || !target.isAlive()) {
            return false;
        }
        attackCooldown = 20;
        boolean hit = tryAttack(target);
        if (hit && !target.isAlive()) {
            gainXp(6);
        }
        return hit;
    }

    // ------------------------------------------------------------ взаимодействие игрока
    @Override
    public ActionResult interactMob(PlayerEntity player, Hand hand) {
        ItemStack stack = player.getStackInHand(hand);
        if (stack.isOf(ModItems.GOLDEN_CHEESE) || stack.isOf(ModItems.CHEESE_WEDGE)) {
            if (getWorld().isClient) {
                return ActionResult.SUCCESS;
            }
            boolean golden = stack.isOf(ModItems.GOLDEN_CHEESE);
            if (getLevel() >= MAX_LEVEL && getHealth() >= getMaxHealth()) {
                return ActionResult.PASS;
            }
            if (!player.getAbilities().creativeMode) {
                stack.decrement(1);
            }
            heal(golden ? 6.0F : 3.0F);
            gainXp(golden ? 25 : 6);
            player.swingHand(hand);
            getWorld().playSound(null, getBlockPos(), SoundEvents.ENTITY_RABBIT_AMBIENT,
                    SoundCategory.NEUTRALS, 0.6F, golden ? 1.3F : 1.0F);
            return ActionResult.SUCCESS;
        }
        return super.interactMob(player, hand);
    }

    @Override
    public boolean canBreedWith(PassiveEntity other) {
        if (!super.canBreedWith(other)) {
            return false;
        }
        // Голодная цивилизация не размножается: нужны ресурсы на детёнышей.
        RatDenBlockEntity den = getDen();
        return den == null || den.getFood() > den.getPopulation();
    }

    // ------------------------------------------------------------ звуки (писк как у кролика — ближе всего к грызуну)
    @Override
    protected SoundEvent getAmbientSound() {
        return SoundEvents.ENTITY_RABBIT_AMBIENT;
    }

    @Override
    protected SoundEvent getHurtSound(DamageSource source) {
        return SoundEvents.ENTITY_RABBIT_HURT;
    }

    @Override
    protected SoundEvent getDeathSound() {
        return SoundEvents.ENTITY_RABBIT_DEATH;
    }

    // ------------------------------------------------------------ NBT
    @Override
    protected void writeCustomDataToNbt(NbtCompound nbt) {
        super.writeCustomDataToNbt(nbt);
        nbt.putByte("Clan", (byte) getClan().ordinal());
        nbt.putByte("Role", (byte) getRole().ordinal());
        nbt.putByte("Task", (byte) getTask().ordinal());
        nbt.putByte("Level", (byte) getLevel());
        nbt.putInt("Xp", xp);
        if (homePos != null) {
            nbt.putLong("HomePos", homePos.asLong());
        }
        if (warTargetDen != null) {
            nbt.putLong("WarTargetDen", warTargetDen.asLong());
        }
        nbt.putInt("CarriedFood", carried.food);
        nbt.putInt("CarriedWood", carried.wood);
        nbt.putInt("CarriedStone", carried.stone);
        nbt.putInt("CarriedGold", carried.gold);
        nbt.putInt("CarriedUnits", carriedUnits);
    }

    @Override
    protected void readCustomDataToNbt(NbtCompound nbt) {
        super.readCustomDataToNbt(nbt);
        setClan(Clan.byOrdinal(nbt.getByte("Clan")));
        setRole(Role.byOrdinal(nbt.getByte("Role")));
        setTask(Task.byOrdinal(nbt.getByte("Task")));
        int level = Math.max(1, Math.min(MAX_LEVEL, nbt.getByte("Level")));
        this.dataTracker.set(LEVEL_ID, (byte) level);
        xp = nbt.getInt("Xp");
        homePos = nbt.contains("HomePos") ? BlockPos.fromLong(nbt.getLong("HomePos")) : null;
        warTargetDen = nbt.contains("WarTargetDen") ? BlockPos.fromLong(nbt.getLong("WarTargetDen")) : null;
        carried.food = nbt.getInt("CarriedFood");
        carried.wood = nbt.getInt("CarriedWood");
        carried.stone = nbt.getInt("CarriedStone");
        carried.gold = nbt.getInt("CarriedGold");
        carriedUnits = nbt.getInt("CarriedUnits");
        refreshScaledAttributes();
    }
}
