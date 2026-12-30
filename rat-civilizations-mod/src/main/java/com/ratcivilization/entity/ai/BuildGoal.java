package com.ratcivilization.entity.ai;

import com.ratcivilization.block.RatDenBlockEntity;
import com.ratcivilization.entity.CivilizationAnimalEntity;
import com.ratcivilization.entity.Role;
import com.ratcivilization.entity.Task;
import net.minecraft.entity.ai.goal.Goal;
import net.minecraft.util.math.BlockPos;

import java.util.EnumSet;

/**
 * Рабочий идёт на стройку поселения. Сам блок ставит менеджер норы в момент,
 * когда строитель физически подошёл к точке, — и списывает ресурсы за него.
 */
public class BuildGoal extends Goal {
    private final CivilizationAnimalEntity mob;
    private int retargetTimer;

    public BuildGoal(CivilizationAnimalEntity mob) {
        this.mob = mob;
        this.setControls(EnumSet.of(Control.MOVE, Control.LOOK));
    }

    @Override
    public boolean canStart() {
        if (mob.getWorld().isClient || !mob.canWork() || mob.getRole() != Role.WORKER) {
            return false;
        }
        RatDenBlockEntity den = mob.getDen();
        return den != null && den.hasConstruction() && den.canAffordNextConstruction();
    }

    @Override
    public boolean shouldContinue() {
        RatDenBlockEntity den = mob.getDen();
        return den != null && den.hasConstruction() && den.canAffordNextConstruction();
    }

    @Override
    public void tick() {
        RatDenBlockEntity den = mob.getDen();
        if (den == null) {
            return;
        }
        BlockPos site = den.getCurrentConstructionSite();
        if (site == null) {
            return;
        }
        mob.setTask(Task.BUILD);
        if (mob.getBlockPos().isWithinDistance(site, 3.0)) {
            mob.getLookControl().lookAt(site.getX() + 0.5, site.getY() + 0.5, site.getZ() + 0.5);
            den.tryAdvanceConstruction(mob);
        } else if (--retargetTimer <= 0) {
            retargetTimer = 15;
            mob.getNavigation().startMovingTo(site.getX() + 0.5, site.getY() + 1, site.getZ() + 0.5, 1.05);
        }
    }

    @Override
    public void stop() {
        mob.getNavigation().stop();
        if (mob.getTask() == Task.BUILD) {
            mob.setTask(Task.IDLE);
        }
    }
}
