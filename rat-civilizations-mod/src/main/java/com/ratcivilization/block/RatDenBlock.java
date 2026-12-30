package com.ratcivilization.block;

import com.ratcivilization.logic.ResourceAmounts;
import com.ratcivilization.logic.ResourceUtil;
import com.ratcivilization.registry.ModItems;
import net.minecraft.block.Block;
import net.minecraft.block.BlockRenderType;
import net.minecraft.block.BlockState;
import net.minecraft.block.BlockWithEntity;
import net.minecraft.block.entity.BlockEntity;
import net.minecraft.block.entity.BlockEntityTicker;
import net.minecraft.block.entity.BlockEntityType;
import net.minecraft.entity.player.PlayerEntity;
import net.minecraft.item.ItemStack;
import net.minecraft.sound.SoundCategory;
import net.minecraft.sound.SoundEvents;
import net.minecraft.text.Text;
import net.minecraft.util.ActionResult;
import net.minecraft.util.Hand;
import net.minecraft.util.hit.BlockHitResult;
import net.minecraft.util.math.BlockPos;
import net.minecraft.world.World;
import org.jetbrains.annotations.Nullable;

/**
 * Нора — точка основания цивилизации.
 * ПКМ нужным предметом: основать клан (крысиный корм → крысы, мышиный → мыши, сыр → крысы).
 * ПКМ ресурсом после основания: сдать ресурсы в казну. Пустой рукой: статус поселения.
 */
public class RatDenBlock extends BlockWithEntity {
    public RatDenBlock(Settings settings) {
        super(settings);
    }

    @Override
    public @Nullable BlockEntity createBlockEntity(BlockPos pos, BlockState state) {
        return new RatDenBlockEntity(pos, state);
    }

    @Override
    public BlockRenderType getRenderType(BlockState state) {
        return BlockRenderType.MODEL;
    }

    @Override
    public <T extends BlockEntity> @Nullable BlockEntityTicker<T> getTicker(World world, BlockState state, BlockEntityType<T> type) {
        if (world.isClient) {
            return null;
        }
        return (w, pos, s, blockEntity) -> {
            if (blockEntity instanceof RatDenBlockEntity den) {
                den.tick(w, pos, s);
            }
        };
    }

    @Override
    public ActionResult onUse(BlockState state, World world, BlockPos pos, PlayerEntity player, Hand hand, BlockHitResult hit) {
        ItemStack stack = player.getStackInHand(hand);
        if (world.isClient) {
            return ActionResult.SUCCESS;
        }
        if (!(world.getBlockEntity(pos) instanceof RatDenBlockEntity den)) {
            return ActionResult.PASS;
        }

        boolean foundingItem = stack.isOf(ModItems.RAT_FEED) || stack.isOf(ModItems.MOUSE_FEED)
                || stack.isOf(ModItems.CHEESE_WEDGE);

        if (!den.isFounded() && foundingItem) {
            String species = stack.isOf(ModItems.MOUSE_FEED) ? "mouse" : "rat";
            den.found(species);
            boolean creative = player.getAbilities().creativeMode;
            if (!creative) {
                stack.decrement(1);
            }
            if (den.spawnKing(world) != null) {
                player.sendMessage(Text.literal("🏰 Основана цивилизация: " + den.getClan().getDisplayName()
                        + "! Король уже строит лагерь — носите ресурсы (сыр, дерево, камень) и кликайте по норе ПКМ."), false);
            } else {
                player.sendMessage(Text.literal("🏰 Нора основана (" + den.getClan().getDisplayName()
                        + "), но короля создать не удалось. Поставьте рядом сыр или корм и кликните ещё раз."), false);
            }
            world.playSound(null, pos, SoundEvents.ENTITY_PLAYER_LEVELUP, SoundCategory.BLOCKS, 0.7F, 1.0F);
            player.swingHand(hand);
            return ActionResult.CONSUME;
        }

        ResourceAmounts amounts = ResourceUtil.fromStack(stack);
        if (amounts != null && den.isFounded()) {
            boolean creative = player.getAbilities().creativeMode;
            int count = stack.getCount();
            den.deposit(amounts);
            if (!creative) {
                stack.decrement(count);
            }
            player.sendMessage(Text.literal("📦 В казну: " + amounts.describe()
                    + ". Всего: " + den.getResources().describe() + "."), false);
            world.playSound(null, pos, SoundEvents.ENTITY_ITEM_PICKUP, SoundCategory.BLOCKS, 0.7F, 1.0F);
            player.swingHand(hand);
            return ActionResult.CONSUME;
        }

        if (stack.isEmpty()) {
            player.sendMessage(statsText(den), false);
            return ActionResult.CONSUME;
        }

        return ActionResult.PASS;
    }

    private Text statsText(RatDenBlockEntity den) {
        if (!den.isFounded()) {
            return Text.literal("🕳 Пустая нора. Кликните ПКМ с сыром (крысы) или мышиным кормом (мыши), чтобы основать цивилизацию.");
        }
        StringBuilder sb = new StringBuilder();
        sb.append("🏰 ").append(den.getClan().getDisplayName())
                .append(" · ").append(den.getTierName())
                .append(" (ур. ").append(den.getTier() + 1).append("/5)");
        sb.append("\n👥 Жителей: ").append(den.getPopulation()).append("/").append(den.getPopulationCap())
                .append(" (солдат: ").append(den.getSoldierCount()).append("/").append(den.getSoldierCap()).append(")");
        sb.append("\n📦 Ресурсы: ").append(den.getResources().describe());
        if (den.hasConstruction()) {
            sb.append("\n🔨 Идёт строительство: осталось блоков ").append(den.getConstructionRemaining());
        }
        if (den.isAtWar()) {
            sb.append("\n⚔ Идёт война с соседним кланом!");
        }
        if (den.isHungry()) {
            sb.append("\n🍞 ГОЛОД: жители не размножаются, не строят и не эволюционируют, пока не принесёте еду.");
        }
        return Text.literal(sb.toString());
    }
}
