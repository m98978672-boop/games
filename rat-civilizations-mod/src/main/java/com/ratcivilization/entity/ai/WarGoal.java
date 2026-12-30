package com.ratcivilization.entity.ai;

import com.ratcivilization.block.RatDenBlockEntity;
import com.ratcivilization.entity.CivilizationAnimalEntity;
import com.ratcivilization.entity.Role;
import com.ratcivilization.entity.Task;
import net.minecraft.entity.ai.goal.Goal;
import net.minecraft.util.math.BlockPos;

import java.util.EnumSet;

/**
 * Военные действия цивилизации:
 * солдаты (и король при обороне) бьют жителей враждебного клана,
 * а если врага рядом нет — идут к его норе: грабёж ресурсов делает менеджер вражеской норы.
 */
public class WarGoal extends Goal {
    private final CivilizationAnimalEntity mob;
    private CivilizationAnimalEntity target;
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
        boolean kingOnDefense = mob.getRole() == Role.KING && isHomeUnderAttack();
        if (!soldier && !kingOnDefense) {
            return false;
        }
        target = mob.findHostileTarget(soldier ? 28 : 16);
        if (target != null) {
            return true;
        }
        // Идти на вражескую нору могут только солдаты, которым это приказала своя нора.
        RatDenBlockEntity den = mob.getDen();
        return soldier && den != null && den.isAtWar() && den.getEnemyDenPos() != null;
    }

    @Override
    public boolean shouldContinue() {
        if (target != null && target.isAlive()) {
            return true;
        }
        RatDenBlockEntity den = mob.getDen();
        return mob.getRole() == Role.SOLDIER && den != null && den.isAtWar() && den.getEnemyDenPos() != null;
    }

    @Override
    public void tick() {
        mob.setTask(Task.WAR);
        if (--retargetTimer <= 0) {
            retargetTimer = 10;
            CivilizationAnimalEntity refreshed = mob.findHostileTarget(28);
            if (refreshed != null) {
                target = refreshed;
            }
        }
        if (target != null && target.isAlive()) {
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

    @Override
    public void stop() {
        target = null;
        mob.getNavigation().stop();
        if (mob.getTask() == Task.WAR) {
            mob.setTask(Task.IDLE);
        }
    }

    private boolean isHomeUnderAttack() {
        RatDenBlockEntity den = mob.getDen();
        if (den == null) {
            return false;
        }
        return mob.findHostileTarget(14) != null;
    }
}
