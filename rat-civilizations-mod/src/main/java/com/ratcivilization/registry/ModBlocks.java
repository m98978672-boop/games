package com.ratcivilization.registry;

import com.ratcivilization.RatCivilizationsMod;
import com.ratcivilization.block.RatDenBlock;
import net.fabricmc.fabric.api.object.builder.v1.block.FabricBlockSettings;
import net.minecraft.block.Block;
import net.minecraft.block.Blocks;
import net.minecraft.registry.Registries;
import net.minecraft.registry.Registry;
import net.minecraft.util.Identifier;

/** Блоки мода. Сам предмет норы регистрируется в ModItems (BlockItem). */
public final class ModBlocks {
    private ModBlocks() {
    }

    public static final Block RAT_DEN = register("rat_den",
            new RatDenBlock(FabricBlockSettings.copyOf(Blocks.DIRT).strength(1.2F, 2.0F)));

    private static Block register(String id, Block block) {
        return Registry.register(Registries.BLOCK, new Identifier(RatCivilizationsMod.MOD_ID, id), block);
    }
}
