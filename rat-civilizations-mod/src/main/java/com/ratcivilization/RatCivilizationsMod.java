package com.ratcivilization;

import com.ratcivilization.entity.MouseEntity;
import com.ratcivilization.entity.RatEntity;
import com.ratcivilization.entity.WildCatEntity;
import com.ratcivilization.registry.ModBlockEntities;
import com.ratcivilization.registry.ModBlocks;
import com.ratcivilization.registry.ModEntities;
import com.ratcivilization.registry.ModItems;
import net.fabricmc.api.ModInitializer;
import net.fabricmc.fabric.api.object.builder.v1.entity.FabricDefaultAttributeRegistry;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Rat Civilizations — цивилизации грызунов в Minecraft 1.20.1 (Fabric).
 * Крысы и мыши живут кланами при норах, собирают ресурсы, строят поселения,
 * эволюционируют от лагеря до королевства и воюют друг с другом и с котами.
 */
public class RatCivilizationsMod implements ModInitializer {
    public static final String MOD_ID = "ratcivilization";
    public static final Logger LOGGER = LoggerFactory.getLogger(MOD_ID);

    @Override
    public void onInitialize() {
        // Порядок важен: сначала блоки и сущности, потом предметы (BlockItem яйца), потом block entity и группа.
        ModBlocks.RAT_DEN.getClass();
        ModEntities.RAT.getClass();
        ModEntities.MOUSE.getClass();
        ModEntities.WILD_CAT.getClass();
        ModItems.CHEESE_WEDGE.getClass();
        ModBlockEntities.RAT_DEN.getClass();

        FabricDefaultAttributeRegistry.register(ModEntities.RAT, RatEntity.createRatAttributes());
        FabricDefaultAttributeRegistry.register(ModEntities.MOUSE, MouseEntity.createMouseAttributes());
        FabricDefaultAttributeRegistry.register(ModEntities.WILD_CAT, WildCatEntity.createWildCatAttributes());

        LOGGER.info("[RatCivilizations] цивилизации грызунов загружены: крысы, мыши, дикие коты, нора и кладовая.");
    }
}
