package com.ratcivilization.entity.ai;

import com.ratcivilization.block.RatDenBlockEntity;
import com.ratcivilization.entity.CivilizationAnimalEntity;
import com.ratcivilization.entity.Task;
import net.minecraft.entity.ai.goal.Goal;
import net.minecraft.util.math.BlockPos;

import java.util.EnumSet;

/**
 * Отдых у норы: житель уходит к своему дому, ложится (поза SLEEP в модели)
 * на несколько секунд. Стоит ниже работы и войны в приоритетах, поэтому
 * работает только когда нет дел поважнее. Запускается редко и в случайный момент,
 * чтобы поселение не засыпало синхронно.
 */
public class RestGoal extends Goal {
    private final CivilizationAnimalEntity mob;
    private BlockPos restPos;
    private int timer;
    private boolean arrived;

    public RestGoal(CivilizationAnimalEntity mob) {
        this.mob = mob;
        this.setControls(EnumSet.of(Control.MOVE));
    }

    @Override
    public boolean canStart() {
        if (mob.getWorld().isClient || !mob.canWork()) {
            return false;
        }
        RatDenBlockEntity den = mob.getDen();
        if (den == null || den.isAtWar()) {
            return false;
        }
        // Редкая проверка и случайный шанс: отдых не должен мешать работе.
        if (!mob.isGoalScanTick(120) || mob.getWorld().getRandom().nextFloat() > 0.35F) {
            return false;
        }
        BlockPos home = mob.getHomePos();
        return home != null && mob.getBlockPos().isWithinDistance(den.getPos(), den.getHomeRadius() + 4);
    }

    @Override
    public boolean shouldContinue() {
        return timer > 0 && mob.canWork();
    }

    @Override
    public void start() {
        RatDenBlockEntity den = mob.getDen();
        BlockPos home = den != null ? den.getPos() : mob.getHomePos();
        if (home == null) {
            timer = 0;
            return;
        }
        int offsetX = mob.getWorld().getRandom().nextInt(5) - 2;
        int offsetZ = mob.getWorld().getRandom().nextInt(5) - 2;
        restPos = home.add(offsetX, 0, offsetZ);
        timer = 140 + mob.getWorld().getRandom().nextInt(120);
        arrived = false;
    }

    @Override
    public void tick() {
        timer--;
        if (restPos == null) {
            return;
        }
        if (!arrived) {
            if (mob.getBlockPos().isWithinDistance(restPos, 2)) {
                arrived = true;
                mob.getNavigation().stop();
            } else if (timer % 20 == 0) {
                mob.getNavigation().startMovingTo(restPos.getX() + 0.5, restPos.getY() + 1, restPos.getZ() + 0.5, 0.9);
            }
        }
        if (arrived) {
            mob.setTask(Task.SLEEP);
        }
    }

    @Override
    public void stop() {
        restPos = null;
        timer = 0;
        arrived = false;
        mob.getNavigation().stop();
        if (mob.getTask() == Task.SLEEP) {
            mob.setTask(Task.IDLE);
        }
    }
}
