package com.ratcivilization.entity.ai;

import com.ratcivilization.block.RatDenBlockEntity;
import com.ratcivilization.entity.CivilizationAnimalEntity;
import com.ratcivilization.entity.Role;
import com.ratcivilization.entity.Task;
import net.minecraft.entity.ai.goal.Goal;
import com.ratcivilization.entity.WildCatEntity;
import net.minecraft.entity.LivingEntity;
import net.minecraft.util.math.BlockPos;
import org.jetbrains.annotations.Nullable;

import java.util.EnumSet;

/**
 * Военные действия цивилизации:
 * солдаты (и король при обороне) бьют жителей враждебного клана,
 * а если врага рядом нет — идут к его норе: грабёж ресурсов делает менеджер вражеской норы.
 */
public class WarGoal extends Goal {
    private final CivilizationAnimalEntity mob;
    private LivingEntity target;
    private int retargetTimer;

    public WarGoal(CivilizationAnimalEntity mob) {
        this.mob = mob;
        this.setControls(EnumSet.of(Control.MOVE, Control.LOOK));
    }

    @Override
    public boolean canStart() {
        if (mob.getWorld().isClient || !mob.canWork() || mob.getClan() == com.ratcivilization.entity.Clan.NONE) {
            return false;
        }
        boolean soldier = mob.getRole() == Role.SOLDIER;
        boolean king = mob.getRole() == Role.KING;
        if (!soldier && !king) {
            return false;
        }
        // Один скан вместо двух (раньше король сканировал второй раз в isHomeUnderAttack),
        // и не чаще раза в полсекунды на жителя.
        if (!mob.isGoalScanTick(10)) {
            return false;
        }
        target = mob.findHostileTarget(soldier ? 28 : 16);
        if (target != null) {
            return true;
        }
        // Прокачанный солдат не убегает от котов, а дерётся с ними.
        if (soldier && mob.getLevel() >= 3) {
            target = findCatTarget();
            if (target != null) {
                return true;
            }
        }
        // Идти на вражескую нору могут только солдаты, которым это приказала своя нора.
        RatDenBlockEntity den = mob.getDen();
        return soldier && den != null && den.isAtWar() && den.getEnemyDenPos() != null;
    }

    @Override
    public boolean shouldContinue() {
        if (target != null && target.isAlive()) {
            // Кота, унёсшегося далеко, не преследуем через полкарты.
            if (target instanceof WildCatEntity && mob.squaredDistanceTo(target) > 900.0) {
                return false;
            }
            return true;
        }
        RatDenBlockEntity den = mob.getDen();
        return mob.getRole() == Role.SOLDIER && den != null && den.isAtWar() && den.getEnemyDenPos() != null;
    }

    @Override
    public void tick() {
        mob.setTask(Task.WAR);
        if (--retargetTimer <= 0) {
            retargetTimer = 20;
            LivingEntity refreshed = mob.findHostileTarget(28);
            if (refreshed == null && mob.getRole() == Role.SOLDIER && mob.getLevel() >= 3) {
                refreshed = findCatTarget();
            }
            if (refreshed != null) {
                target = refreshed;
            }
        }
        if (target != null && target.isAlive()) {
            // Раненый отступает к норе: менеджер норы подлечит его едой из казны.
            if (mob.getHealth() < mob.getMaxHealth() * 0.3F) {
                mob.setTask(Task.FLEE);
                BlockPos home = mob.getHomePos();
                if (home != null && !mob.getBlockPos().isWithinDistance(home, 2)) {
                    mob.getNavigation().startMovingTo(home.getX() + 0.5, home.getY() + 1, home.getZ() + 0.5, 1.25);
                } else {
                    mob.getNavigation().stop();
                }
                return;
            }
            mob.getLookControl().lookAt(target, 30.0F, 30.0F);
            double distSq = mob.squaredDistanceTo(target);
            if (distSq < 2.6) {
                mob.getNavigation().stop();
                mob.tryMeleeAttack(target);
                if (!target.isAlive()) {
                    target = null;
                }
            } else {
                mob.getNavigation().startMovingTo(target, 1.25);
            }
            return;
        }
        target = null;
        RatDenBlockEntity den = mob.getDen();
        if (den != null && den.getEnemyDenPos() != null) {
            BlockPos enemyDen = den.getEnemyDenPos();
            if (mob.getBlockPos().isWithinDistance(enemyDen, 18)) {
                mob.getNavigation().startMovingTo(enemyDen.getX() + 0.5, enemyDen.getY() + 1, enemyDen.getZ() + 0.5, 1.2);
            }
        }
    }

    private @Nullable LivingEntity findCatTarget() {
        LivingEntity best = null;
        double bestDistSq = 144.0;
        for (WildCatEntity cat : mob.getWorld().getEntitiesByClass(WildCatEntity.class,
                mob.getBoundingBox().expand(12), catEntity -> catEntity.isAlive())) {
            double distSq = mob.squaredDistanceTo(cat);
            if (distSq < bestDistSq) {
                bestDistSq = distSq;
                best = cat;
            }
        }
        return best;
    }

    @Override
    public void stop() {
        target = null;
        mob.getNavigation().stop();
        if (mob.getTask() == Task.WAR) {
            mob.setTask(Task.IDLE);
        }
    }

}
