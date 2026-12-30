package com.ratcivilization.entity;

import com.ratcivilization.registry.ModEntities;
import com.ratcivilization.registry.ModItems;
import net.minecraft.entity.EntityType;
import net.minecraft.entity.attribute.DefaultAttributeContainer;
import net.minecraft.entity.attribute.EntityAttributes;
import net.minecraft.entity.passive.PassiveEntity;
import net.minecraft.item.Item;
import net.minecraft.item.ItemStack;
import net.minecraft.server.world.ServerWorld;
import net.minecraft.world.World;

public class RatEntity extends CivilizationAnimalEntity {
    public RatEntity(EntityType<? extends RatEntity> entityType, World world) {
        super(entityType, world);
    }

    public static DefaultAttributeContainer.Builder createRatAttributes() {
        return createMobAttributes()
                .add(EntityAttributes.GENERIC_MAX_HEALTH, 12.0)
                .add(EntityAttributes.GENERIC_MOVEMENT_SPEED, 0.28)
                .add(EntityAttributes.GENERIC_ATTACK_DAMAGE, 3.0)
                .add(EntityAttributes.GENERIC_FOLLOW_RANGE, 32.0);
    }

    @Override
    public String getSpeciesId() {
        return "rat";
    }

    @Override
    public float getBaseHealth() {
        return 12.0F;
    }

    @Override
    public float getBaseAttack() {
        return 3.0F;
    }

    @Override
    public float getBaseSpeed() {
        return 0.28F;
    }

    @Override
    protected boolean isFavoriteFood(ItemStack stack) {
        return stack.isOf(ModItems.CHEESE_WEDGE) || stack.isOf(ModItems.GOLDEN_CHEESE)
                || stack.isOf(ModItems.RAT_FEED);
    }

    @Override
    public Item[] getFavoriteFoodItems() {
        return new Item[]{ModItems.CHEESE_WEDGE, ModItems.GOLDEN_CHEESE, ModItems.RAT_FEED};
    }

    @Override
    public PassiveEntity createChild(ServerWorld world, PassiveEntity entity) {
        RatEntity baby = ModEntities.RAT.create(world);
        return baby;
    }
}
