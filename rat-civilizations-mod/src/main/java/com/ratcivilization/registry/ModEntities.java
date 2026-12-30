package com.ratcivilization.registry;

import com.ratcivilization.RatCivilizationsMod;
import com.ratcivilization.entity.MouseEntity;
import com.ratcivilization.entity.RatEntity;
import com.ratcivilization.entity.WildCatEntity;
import net.minecraft.entity.EntityType;
import net.minecraft.entity.SpawnGroup;
import net.minecraft.registry.Registries;
import net.minecraft.registry.Registry;
import net.minecraft.util.Identifier;

public final class ModEntities {
    private ModEntities() {
    }

    public static final EntityType<RatEntity> RAT = Registry.register(
            Registries.ENTITY_TYPE,
            new Identifier(RatCivilizationsMod.MOD_ID, "rat"),
            EntityType.Builder.<RatEntity>create(RatEntity::new, SpawnGroup.CREATURE)
                    .setDimensions(0.65F, 0.45F)
                    .build("rat"));

    public static final EntityType<MouseEntity> MOUSE = Registry.register(
            Registries.ENTITY_TYPE,
            new Identifier(RatCivilizationsMod.MOD_ID, "mouse"),
            EntityType.Builder.<MouseEntity>create(MouseEntity::new, SpawnGroup.CREATURE)
                    .setDimensions(0.5F, 0.35F)
                    .build("mouse"));

    public static final EntityType<WildCatEntity> WILD_CAT = Registry.register(
            Registries.ENTITY_TYPE,
            new Identifier(RatCivilizationsMod.MOD_ID, "wild_cat"),
            EntityType.Builder.<WildCatEntity>create(WildCatEntity::new, SpawnGroup.CREATURE)
                    .setDimensions(0.9F, 0.65F)
                    .build("wild_cat"));
}
