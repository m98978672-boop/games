package com.ratcivilization.entity.ai;

import com.ratcivilization.entity.CivilizationAnimalEntity;
import com.ratcivilization.entity.Task;
import com.ratcivilization.entity.WildCatEntity;
import net.minecraft.entity.ai.goal.FleeEntityGoal;

/** Убегание от кота с выставлением задачи FLEE (для анимации и статуса). */
public class FleeCatGoal extends FleeEntityGoal<WildCatEntity> {
    private final CivilizationAnimalEntity mob;

    public FleeCatGoal(CivilizationAnimalEntity mob) {
        super(mob, WildCatEntity.class, 9.0F, 1.3F, 1.7F);
        this.mob = mob;
    }

    @Override
    public void tick() {
        super.tick();
        mob.setTask(Task.FLEE);
    }

    @Override
    public void stop() {
        super.stop();
        if (mob.getTask() == Task.FLEE) {
            mob.setTask(Task.IDLE);
        }
    }
}
