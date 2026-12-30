package com.ratcivilization.client;

import com.ratcivilization.entity.MouseEntity;
import com.ratcivilization.entity.RatEntity;
import com.ratcivilization.registry.ModEntities;
import com.ratcivilization.render.RatLikeEntityRenderer;
import com.ratcivilization.render.RatLikeModel;
import net.fabricmc.api.ClientModInitializer;
import net.fabricmc.fabric.api.client.rendering.v1.EntityModelLayerRegistry;
import net.fabricmc.fabric.api.client.rendering.v1.EntityRendererRegistry;
import net.minecraft.client.render.entity.model.EntityModelLayer;

/** Клиентская часть: слои моделей и рендереры. Крыса ×1.0, мышь ×0.8, кот ×1.3. */
public class RatCivilizationsClient implements ClientModInitializer {
    @Override
    public void onInitializeClient() {
        registerLayer(RatLikeModel.RAT_LAYER, RatLikeModel::createRatTexturedModelData);
        registerLayer(RatLikeModel.MOUSE_LAYER, RatLikeModel::createMouseTexturedModelData);
        registerLayer(RatLikeModel.CAT_LAYER, RatLikeModel::createCatTexturedModelData);

        EntityRendererRegistry.register(ModEntities.RAT, context -> new RatLikeEntityRenderer<RatEntity>(
                context,
                new RatLikeModel<RatEntity>(context.getPart(RatLikeModel.RAT_LAYER), 0),
                RatLikeModel.RAT_TEXTURE,
                0.35F, 1.0F));
        EntityRendererRegistry.register(ModEntities.MOUSE, context -> new RatLikeEntityRenderer<MouseEntity>(
                context,
                new RatLikeModel<MouseEntity>(context.getPart(RatLikeModel.MOUSE_LAYER), 1),
                RatLikeModel.MOUSE_TEXTURE,
                0.25F, 0.8F));
        // Кот не CivilizationAnimalEntity, поэтому рендерится через отдельный адаптер ниже.
        EntityRendererRegistry.register(ModEntities.WILD_CAT, WildCatRenderer::new);
    }

    private static void registerLayer(EntityModelLayer layer,
                                      EntityModelLayerRegistry.TexturedModelDataProvider supplier) {
        EntityModelLayerRegistry.registerModelLayer(layer, supplier);
    }
}
