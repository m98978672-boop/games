package com.ratcivilization.entity.ai;

import com.ratcivilization.block.RatDenBlockEntity;
import com.ratcivilization.entity.CivilizationAnimalEntity;
import com.ratcivilization.entity.Role;
import com.ratcivilization.entity.Task;
import com.ratcivilization.logic.ResourceAmounts;
import com.ratcivilization.logic.ResourceUtil;
import net.minecraft.entity.ItemEntity;
import net.minecraft.entity.ai.goal.Goal;
import net.minecraft.item.ItemStack;
import net.minecraft.util.math.BlockPos;
import net.minecraft.util.math.Box;

import java.util.EnumSet;

/**
 * Сбор и доставка ресурсов — главный экономический цикл цивилизации:
 * нашёл лежащий предмет (сыр выпал, игрок выбросил, урожай созрел) → поднял → отнёс в нору.
 * Чем больше уровень поселения, тем дальше радиус поиска и тем больше несут жители.
 */
public class ForageHaulGoal extends Goal {
    private final CivilizationAnimalEntity mob;
    private ItemEntity targetItem;
    private int retargetTimer;

    public ForageHaulGoal(CivilizationAnimalEntity mob) {
        this.mob = mob;
        this.setControls(EnumSet.of(Control.MOVE, Control.LOOK));
    }

    @Override
    public boolean canStart() {
        if (mob.getWorld().isClient || !mob.canWork() || mob.getRole() == Role.KING) {
            return false;
        }
        if (mob.hasCarriedResources()) {
            return true;
        }
        // Солдаты собирают только когда клану грозит голод, иначе сторожат и воюют.
        RatDenBlockEntity den = mob.getDen();
        if (mob.getRole() == Role.SOLDIER && den != null && den.getFood() > den.getPopulation() * 3) {
            return false;
        }
        // Сканирование предметов — самое дорогое место ИИ: раз в секунду на жителя вместо каждого тика;
        // голодному клану проверяем вдвое чаще.
        int scanPeriod = den != null && den.isHungry() ? 10 : 20;
        if (!mob.isGoalScanTick(scanPeriod)) {
            return false;
        }
        return findItemTarget() != null;
    }

    @Override
    public boolean shouldContinue() {
        if (mob.hasCarriedResources()) {
            return mob.getDen() != null || mob.getHomePos() != null;
        }
        return targetItem != null && targetItem.isAlive() && !targetItem.getStack().isEmpty();
    }

    @Override
    public void start() {
        mob.setTask(mob.hasCarriedResources() ? Task.HAUL : Task.FORAGE);
        retargetTimer = 0;
    }

    @Override
    public void tick() {
        retargetTimer--;
        if (mob.hasCarriedResources()) {
            mob.setTask(Task.HAUL);
            RatDenBlockEntity den = mob.getDen();
            BlockPos dest = den != null ? den.getPos() : mob.getHomePos();
            if (dest == null) {
                RatDenBlockEntity nearest = mob.findNearestDen(48);
                dest = nearest == null ? null : nearest.getPos();
                if (nearest != null) {
                    mob.setHomePos(nearest.getPos());
                    den = nearest;
                }
            }
            if (dest == null) {
                return;
            }
            if (mob.getBlockPos().isWithinDistance(dest, 2.5)) {
                if (den != null) {
                    den.deposit(mob.takeCarried());
                } else {
                    // Дикий житель без норы просто прячет добычу в свою норку.
                    mob.takeCarried();
                }
                mob.getNavigation().stop();
                mob.setTask(Task.IDLE);
            } else if (retargetTimer <= 0) {
                retargetTimer = 20;
                mob.getNavigation().startMovingTo(dest.getX() + 0.5, dest.getY() + 1, dest.getZ() + 0.5, 1.1);
            }
            return;
        }

        mob.setTask(Task.FORAGE);
        if (targetItem == null || !targetItem.isAlive() || targetItem.getStack().isEmpty()) {
            targetItem = findItemTarget();
            if (targetItem == null) {
                mob.getNavigation().stop();
                return;
            }
        }
        if (mob.squaredDistanceTo(targetItem) < 1.6) {
            pickup(targetItem);
        } else if (retargetTimer <= 0) {
            retargetTimer = 10;
            mob.getNavigation().startMovingTo(targetItem.getX(), targetItem.getY(), targetItem.getZ(), 1.15);
        }
    }

    @Override
    public void stop() {
        targetItem = null;
        mob.getNavigation().stop();
        if (mob.getTask() == Task.FORAGE) {
            mob.setTask(Task.IDLE);
        }
    }

    private void pickup(ItemEntity itemEntity) {
        ItemStack stack = itemEntity.getStack();
        ResourceAmounts perUnit = ResourceUtil.fromSingleItem(stack);
        if (perUnit == null) {
            return;
        }
        // Грузоподъёмность по уровню: полный рюкзак — сначала домой, остальное потом.
        int taken = Math.min(stack.getCount(), Math.max(0, mob.getCarryCapacity() - mob.getCarriedUnits()));
        if (taken <= 0) {
            return;
        }
        ResourceAmounts amounts = new ResourceAmounts();
        amounts.addScaled(perUnit, taken);
        mob.addCarried(amounts, taken);
        stack.decrement(taken);
        if (stack.isEmpty()) {
            itemEntity.discard();
        }
        targetItem = null;
        mob.setTask(Task.HAUL);
    }

    private ItemEntity findItemTarget() {
        RatDenBlockEntity den = mob.getDen();
        int radius = den == null ? 14 : den.getForageRadius();
        Box box = mob.getBoundingBox().expand(radius, 4.0, radius);
        ItemEntity best = null;
        double bestScore = Double.MAX_VALUE;
        for (ItemEntity item : mob.getWorld().getEntitiesByClass(ItemEntity.class, box,
                e -> e.isAlive() && !e.getStack().isEmpty())) {
            ResourceAmounts amounts = ResourceUtil.fromStack(item.getStack());
            if (amounts == null) {
                continue;
            }
            // Ценность добычи против расстояния: золотая горсть рядом лучше одной палки далеко.
            int value = amounts.food + amounts.wood + amounts.stone + amounts.gold * 3;
            double score = mob.squaredDistanceTo(item) / (1.0 + value);
            if (score < bestScore) {
                bestScore = score;
                best = item;
            }
        }
        return best;
    }
}
