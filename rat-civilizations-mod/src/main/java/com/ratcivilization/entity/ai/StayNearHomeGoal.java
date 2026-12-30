package com.ratcivilization.entity.ai;

import com.ratcivilization.block.RatDenBlockEntity;
import com.ratcivilization.entity.CivilizationAnimalEntity;
import com.ratcivilization.entity.Role;
import net.minecraft.entity.ai.goal.Goal;
import net.minecraft.util.math.BlockPos;

import java.util.EnumSet;

/**
 * Домашний режим по ролям:
 * король почти не отходит от норы, солдат патрулирует границу территории,
 * рабочий держится в жилой зоне. Цель стоит ниже работы и войны,
 * поэтому сборщиков и строителей не дёргает — только подбирает праздных.
 */
public class StayNearHomeGoal extends Goal {
    private final CivilizationAnimalEntity mob;
    private int timer;

    public StayNearHomeGoal(CivilizationAnimalEntity mob) {
        this.mob = mob;
        this.setControls(EnumSet.of(Control.MOVE));
    }

    private int allowedRadius() {
        if (mob.getRole() == Role.KING) {
            return 4;
        }
        RatDenBlockEntity den = mob.getDen();
        return den == null ? 10 : den.getHomeRadius();
    }

    @Override
    public boolean canStart() {
        if (mob.getWorld().isClient || mob.getHomePos() == null) {
            return false;
        }
        return !mob.getBlockPos().isWithinDistance(mob.getHomePos(), allowedRadius());
    }

    @Override
    public boolean shouldContinue() {
        BlockPos home = mob.getHomePos();
        return home != null && !mob.getBlockPos().isWithinDistance(home, Math.max(3, allowedRadius() * 0.7));
    }

    @Override
    public void tick() {
        if (--timer > 0) {
            return;
        }
        timer = 25;
        BlockPos home = mob.getHomePos();
        if (home == null) {
            return;
        }
        int allowed = allowedRadius();
        double angle = mob.getWorld().getRandom().nextDouble() * Math.PI * 2.0;
        double fraction = switch (mob.getRole()) {
            case KING -> 0.0;
            case SOLDIER -> 0.8;
            default -> 0.4;
        };
        double radius = allowed * fraction;
        double x = home.getX() + 0.5 + Math.cos(angle) * radius;
        double y = home.getY() + 1;
        double z = home.getZ() + 0.5 + Math.sin(angle) * radius;
        mob.getNavigation().startMovingTo(x, y, z, 0.9);
    }

    @Override
    public void stop() {
        mob.getNavigation().stop();
    }
}
