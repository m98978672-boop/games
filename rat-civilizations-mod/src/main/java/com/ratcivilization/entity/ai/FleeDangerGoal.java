package com.ratcivilization.entity.ai;

import com.ratcivilization.entity.CivilizationAnimalEntity;
import com.ratcivilization.entity.Role;
import net.minecraft.entity.ai.goal.EscapeDangerGoal;

/**
 * Экстренное бегство после урона. Прокачанные солдаты (уровень 3+) опасности
 * не бегут, а держат строй — ими занимается WarGoal; все остальные бегут как обычно.
 */
public class FleeDangerGoal extends EscapeDangerGoal {
    private final CivilizationAnimalEntity mob;

    public FleeDangerGoal(CivilizationAnimalEntity mob) {
        super(mob, 1.25);
        this.mob = mob;
    }

    @Override
    public boolean canStart() {
        if (mob.getRole() == Role.SOLDIER && mob.getLevel() >= 3) {
            return false;
        }
        return super.canStart();
    }
}
