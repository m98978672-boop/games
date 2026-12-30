package com.ratcivilization.entity.ai;

import com.ratcivilization.block.RatDenBlockEntity;
import com.ratcivilization.entity.CivilizationAnimalEntity;
import net.minecraft.entity.ai.goal.Goal;
import net.minecraft.util.math.BlockPos;

import java.util.EnumSet;

/** Житель патрулирует окрестности своей норы и возвращается, если ушёл далеко. */
public class StayNearHomeGoal extends Goal {
    private final CivilizationAnimalEntity mob;
    private int timer;

    public StayNearHomeGoal(CivilizationAnimalEntity mob) {
        this.mob = mob;
        this.setControls(EnumSet.of(Control.MOVE));
    }

    @Override
    public boolean canStart() {
        if (mob.getWorld().isClient || mob.getHomePos() == null) {
            return false;
        }
        RatDenBlockEntity den = mob.getDen();
        int homeRadius = den == null ? 10 : den.getHomeRadius();
        return !mob.getBlockPos().isWithinDistance(mob.getHomePos(), homeRadius);
    }

    @Override
    public boolean shouldContinue() {
        return mob.getHomePos() != null
                && !mob.getBlockPos().isWithinDistance(mob.getHomePos(), 4);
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
        double x = home.getX() + 0.5 + (mob.getWorld().random.nextFloat() - 0.5F) * 8.0F;
        double z = home.getZ() + 0.5 + (mob.getWorld().random.nextFloat() - 0.5F) * 8.0F;
        mob.getNavigation().startMovingTo(x, home.getY() + 1, z, 0.9);
    }

    @Override
    public void stop() {
        mob.getNavigation().stop();
    }
}
