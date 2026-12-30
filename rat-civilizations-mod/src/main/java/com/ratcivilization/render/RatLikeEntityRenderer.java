package com.ratcivilization.render;

import net.minecraft.client.util.math.MatrixStack;
import com.ratcivilization.entity.CivilizationAnimalEntity;
import net.minecraft.client.render.entity.EntityRendererFactory;
import net.minecraft.client.render.entity.LivingEntityRenderer;
import net.minecraft.util.Identifier;

/** Рендерер грызуна: модель одна, текстура и масштаб зависят от вида. */
public class RatLikeEntityRenderer<T extends CivilizationAnimalEntity> extends LivingEntityRenderer<T, RatLikeModel<T>> {
    private final Identifier texture;
    private final float modelScale;

    public RatLikeEntityRenderer(EntityRendererFactory.Context context, RatLikeModel<T> model,
                                 Identifier texture, float shadowRadius, float modelScale) {
        super(context, model, shadowRadius);
        this.texture = texture;
        this.modelScale = modelScale;
    }

    @Override
    protected void scale(T entity, MatrixStack matrices, float amount) {
        super.scale(entity, matrices, amount);
        if (modelScale != 1.0F) {
            matrices.scale(modelScale, modelScale, modelScale);
        }
    }

    @Override
    public Identifier getTextureResourceLocation(T entity) {
        return texture;
    }
}
