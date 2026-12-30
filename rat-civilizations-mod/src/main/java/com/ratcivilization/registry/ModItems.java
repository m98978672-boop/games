package com.ratcivilization.registry;

import com.ratcivilization.RatCivilizationsMod;
import net.fabricmc.fabric.api.itemgroup.v1.FabricItemGroup;
import net.minecraft.item.BlockItem;
import net.minecraft.item.FoodComponent;
import net.minecraft.item.Item;
import net.minecraft.item.ItemGroup;
import net.minecraft.item.ItemStack;
import net.minecraft.item.SpawnEggItem;
import net.minecraft.registry.Registries;
import net.minecraft.registry.Registry;
import net.minecraft.text.Text;
import net.minecraft.util.Identifier;

/** Предметы «Кладовой» из атласа + яйца призыва жителей. */
public final class ModItems {
    private ModItems() {
    }

    public static final Item CHEESE_WEDGE = register("cheese_wedge",
            new Item(new Item.Settings().food(new FoodComponent.Builder().hunger(5).saturationModifier(0.5F).build())));

    /** Блок сыра как предмет (9 клиньев). В нору сдаётся как еда, ставить в мир нельзя — это еда. */
    public static final Item CHEESE_BLOCK_ITEM = register("cheese_block",
            new Item(new Item.Settings().food(new FoodComponent.Builder().hunger(12).saturationModifier(0.6F).build())));

    public static final Item GOLDEN_CHEESE = register("golden_cheese",
            new Item(new Item.Settings().rarity(net.minecraft.util.Rarity.EPIC)
                    .food(new FoodComponent.Builder().hunger(7).saturationModifier(1.2F).build())));

    public static final Item RAT_FEED = register("rat_feed",
            new Item(new Item.Settings().food(new FoodComponent.Builder().hunger(4).saturationModifier(0.4F).build())));

    public static final Item MOUSE_FEED = register("mouse_feed",
            new Item(new Item.Settings().food(new FoodComponent.Builder().hunger(4).saturationModifier(0.4F).build())));

    public static final Item CAT_FOOD = register("cat_food",
            new Item(new Item.Settings().food(new FoodComponent.Builder().hunger(5).saturationModifier(0.5F).build())));

    public static final Item RAT_DEN_ITEM = register("rat_den", new BlockItem(ModBlocks.RAT_DEN, new Item.Settings()));

    public static final Item RAT_SPAWN_EGG = register("rat_spawn_egg",
            new SpawnEggItem(ModEntities.RAT, 0x8C8880, 0xE3A59D, new Item.Settings()));
    public static final Item MOUSE_SPAWN_EGG = register("mouse_spawn_egg",
            new SpawnEggItem(ModEntities.MOUSE, 0xD8BD95, 0xF3E6CF, new Item.Settings()));
    public static final Item WILD_CAT_SPAWN_EGG = register("wild_cat_spawn_egg",
            new SpawnEggItem(ModEntities.WILD_CAT, 0xD78A4D, 0xF2DDC4, new Item.Settings()));

    public static final ItemGroup GROUP = Registry.register(Registries.ITEM_GROUP,
            new Identifier(RatCivilizationsMod.MOD_ID, "general"),
            FabricItemGroup.builder()
                    .displayName(Text.translatable("itemGroup.ratcivilization.general"))
                    .icon(() -> new ItemStack(CHEESE_WEDGE))
                    .entries((displayContext, entries) -> {
                        entries.add(RAT_DEN_ITEM);
                        entries.add(CHEESE_WEDGE);
                        entries.add(CHEESE_BLOCK_ITEM);
                        entries.add(GOLDEN_CHEESE);
                        entries.add(RAT_FEED);
                        entries.add(MOUSE_FEED);
                        entries.add(CAT_FOOD);
                        entries.add(RAT_SPAWN_EGG);
                        entries.add(MOUSE_SPAWN_EGG);
                        entries.add(WILD_CAT_SPAWN_EGG);
                    })
                    .build());

    private static Item register(String id, Item item) {
        return Registry.register(Registries.ITEM, new Identifier(RatCivilizationsMod.MOD_ID, id), item);
    }
}
