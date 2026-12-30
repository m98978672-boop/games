package com.ratcivilization.logic;

import com.ratcivilization.registry.ModItems;
import net.minecraft.block.BlockState;
import net.minecraft.item.BlockItem;
import net.minecraft.item.ItemStack;
import net.minecraft.item.Items;
import net.minecraft.registry.tag.BlockTags;

/**
 * Во что превращаются предметы, когда житель или игрок приносит их в нору.
 * Один предмет может давать сразу несколько ресурсов (золотой сыр: еда + золото).
 */
public final class ResourceUtil {
    private ResourceUtil() {
    }

    /** @return ресурсы за весь стак, или null, если предмет не является ресурсом */
    public static ResourceAmounts fromStack(ItemStack stack) {
        if (stack.isEmpty()) {
            return null;
        }
        ResourceAmounts perUnit = fromSingleItem(stack);
        if (perUnit == null) {
            return null;
        }
        int count = stack.getCount();
        if (count == 1) {
            return perUnit;
        }
        ResourceAmounts total = new ResourceAmounts();
        total.addScaled(perUnit, count);
        return total;
    }

    public static ResourceAmounts fromSingleItem(ItemStack stack) {
        if (stack.isEmpty()) {
            return null;
        }

        // --- Модовые предметы из «Кладовой» атласа ---
        if (stack.isOf(ModItems.CHEESE_WEDGE)) {
            return new ResourceAmounts(2, 0, 0, 0);
        }
        if (stack.isOf(ModItems.CHEESE_BLOCK_ITEM)) {
            return new ResourceAmounts(14, 0, 0, 0);
        }
        if (stack.isOf(ModItems.GOLDEN_CHEESE)) {
            return new ResourceAmounts(3, 0, 0, 1);
        }
        if (stack.isOf(ModItems.RAT_FEED) || stack.isOf(ModItems.MOUSE_FEED) || stack.isOf(ModItems.CAT_FOOD)) {
            return new ResourceAmounts(3, 0, 0, 0);
        }

        // --- Золото (эволюции, снаряжение, королевские атрибуты) ---
        if (stack.isOf(Items.GOLD_NUGGET)) {
            return new ResourceAmounts(0, 0, 0, 1);
        }
        if (stack.isOf(Items.RAW_GOLD) || stack.isOf(Items.GOLDEN_CARROT)) {
            return new ResourceAmounts(1, 0, 0, 2);
        }
        if (stack.isOf(Items.GOLD_INGOT) || stack.isOf(Items.GOLDEN_APPLE)) {
            return new ResourceAmounts(2, 0, 0, 4);
        }

        // --- Еда (ванильная) ---
        if (stack.isOf(Items.WHEAT) || stack.isOf(Items.CARROT) || stack.isOf(Items.POTATO)
                || stack.isOf(Items.SWEET_BERRIES) || stack.isOf(Items.MELON_SLICE)
                || stack.isOf(Items.COOKIE) || stack.isOf(Items.BEETROOT)) {
            return new ResourceAmounts(1, 0, 0, 0);
        }
        if (stack.isOf(Items.BREAD) || stack.isOf(Items.BAKED_POTATO)
                || stack.isOf(Items.COOKED_BEEF) || stack.isOf(Items.COOKED_PORKCHOP)
                || stack.isOf(Items.COOKED_CHICKEN) || stack.isOf(Items.COOKED_COD)
                || stack.isOf(Items.COOKED_SALMON) || stack.isOf(Items.PUMPKIN_PIE)) {
            return new ResourceAmounts(3, 0, 0, 0);
        }
        if (stack.isOf(Items.APPLE) || stack.isOf(Items.BEETROOT_SEEDS)
                || stack.isOf(Items.WHEAT_SEEDS) || stack.isOf(Items.MELON_SEEDS)
                || stack.isOf(Items.PUMPKIN_SEEDS) || stack.isOf(Items.COD)
                || stack.isOf(Items.SALMON) || stack.isOf(Items.MUTTON)
                || stack.isOf(Items.BEEF) || stack.isOf(Items.PORKCHOP)) {
            return new ResourceAmounts(1, 0, 0, 0);
        }

        // --- Дерево ---
        if (stack.isOf(Items.STICK) || stack.isOf(Items.BAMBOO)) {
            return new ResourceAmounts(0, 1, 0, 0);
        }
        if (stack.isOf(Items.OAK_PLANKS) || stack.isOf(Items.SPRUCE_PLANKS)
                || stack.isOf(Items.BIRCH_PLANKS) || stack.isOf(Items.JUNGLE_PLANKS)
                || stack.isOf(Items.ACACIA_PLANKS) || stack.isOf(Items.DARK_OAK_PLANKS)
                || stack.isOf(Items.MANGROVE_PLANKS) || stack.isOf(Items.CHERRY_PLANKS)
                || stack.isOf(Items.BAMBOO_PLANKS)) {
            return new ResourceAmounts(0, 1, 0, 0);
        }
        if (isBlockInTag(stack, BlockTags.LOGS)) {
            return new ResourceAmounts(0, 4, 0, 0);
        }

        // --- Камень ---
        if (stack.isOf(Items.COBBLESTONE) || stack.isOf(Items.STONE) || stack.isOf(Items.DIORITE)
                || stack.isOf(Items.ANDESITE) || stack.isOf(Items.GRANITE) || stack.isOf(Items.GRAVEL)
                || stack.isOf(Items.COBBLED_DEEPSLATE) || stack.isOf(Items.DEEPSLATE)) {
            return new ResourceAmounts(0, 0, 1, 0);
        }
        if (stack.isOf(Items.STONE_BRICKS) || stack.isOf(Items.BRICKS) || stack.isOf(Items.SANDSTONE)) {
            return new ResourceAmounts(0, 0, 2, 0);
        }

        // --- Земля как дешёвый строительный материал для нор ---
        if (stack.isOf(Items.DIRT) || stack.isOf(Items.COARSE_DIRT) || stack.isOf(Items.SAND)) {
            return new ResourceAmounts(0, 0, 1, 0);
        }

        return null;
    }

    private static boolean isBlockInTag(ItemStack stack, net.minecraft.registry.tag.TagKey<net.minecraft.block.Block> tag) {
        if (!(stack.getItem() instanceof BlockItem blockItem)) {
            return false;
        }
        BlockState state = blockItem.getBlock().getDefaultState();
        return state.isIn(tag);
    }
}
