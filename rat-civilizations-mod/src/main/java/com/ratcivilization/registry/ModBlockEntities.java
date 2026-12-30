package com.ratcivilization.registry;

import com.ratcivilization.RatCivilizationsMod;
import com.ratcivilization.block.RatDenBlockEntity;
import net.minecraft.block.entity.BlockEntityType;
import net.minecraft.registry.Registries;
import net.minecraft.registry.Registry;
import net.minecraft.util.Identifier;

public final class ModBlockEntities {
    private ModBlockEntities() {
    }

    public static final BlockEntityType<RatDenBlockEntity> RAT_DEN = Registry.register(
            Registries.BLOCK_ENTITY_TYPE,
            new Identifier(RatCivilizationsMod.MOD_ID, "rat_den"),
            BlockEntityType.Builder.create(RatDenBlockEntity::new, ModBlocks.RAT_DEN).build(null));
}
