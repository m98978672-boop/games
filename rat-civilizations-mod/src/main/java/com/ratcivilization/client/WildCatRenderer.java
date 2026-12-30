package com.ratcivilization.client;

import net.minecraft.client.util.math.MatrixStack;
import com.ratcivilization.entity.WildCatEntity;
import com.ratcivilization.render.RatLikeModel;
import net.minecraft.client.render.entity.EntityRendererFactory;
import net.minecraft.client.render.entity.LivingEntityRenderer;
import net.minecraft.client.render.entity.model.EntityModel;
import net.minecraft.client.model.ModelPart;
import net.minecraft.client.render.RenderLayer;
import net.minecraft.client.render.VertexConsumer;
import net.minecraft.util.Identifier;
import net.minecraft.util.math.MathHelper;

/**
 * Рендерер дикого кота. Использует ту же воксельную модель (вариант 2),
 * но тип сущности другой, поэтому модель — минимальный EntityModel-адаптер:
 * поза нормальная ходьба, уши/хвост кошачьи из варианта модели.
 */
public class WildCatRenderer extends LivingEntityRenderer<WildCatEntity, WildCatRenderer.CatModel> {
    public WildCatRenderer(EntityRendererFactory.Context context) {
        super(context, new CatModel(context.getPart(RatLikeModel.CAT_LAYER)), 0.45F);
    }

    @Override
    protected void scale(WildCatEntity entity, MatrixStack matrices, float amount) {
        super.scale(entity, matrices, amount);
        matrices.scale(1.3F, 1.3F, 1.3F);
    }

    @Override
    public Identifier getTexture(WildCatEntity entity) {
        return RatLikeModel.CAT_TEXTURE;
    }

    /** Тонкая обёртка: модель берёт углы из RatLikeModel, но без ролей/задач цивилизации. */
    static final class CatModel extends EntityModel<WildCatEntity> {
        private final ModelPart root;
        private final ModelPart head;
        private final ModelPart legFrontLeft;
        private final ModelPart legFrontRight;
        private final ModelPart legBackLeft;
        private final ModelPart legBackRight;
        private final ModelPart tail;
        private final ModelPart earLeft;
        private final ModelPart earRight;

        CatModel(ModelPart root) {
            super(layer -> RenderLayer.getEntityCutoutNoCull(layer));
            this.root = root;
            this.head = root.getChild("head");
            this.earLeft = this.head.getChild("ear_left");
            this.earRight = this.head.getChild("ear_right");
            this.legFrontLeft = root.getChild("leg_front_left");
            this.legFrontRight = root.getChild("leg_front_right");
            this.legBackLeft = root.getChild("leg_back_left");
            this.legBackRight = root.getChild("leg_back_right");
            this.tail = root.getChild("tail");
            ModelPart crown = this.head.getChild("crown");
            crown.visible = false;
            root.getChild("body").getChild("bandana").visible = false;
        }

        public ModelPart getLayer() {
            return this.root;
        }

        @Override
        public void setAngles(WildCatEntity entity, float limbSwing, float limbSwingAmount, float ageInTicks,
                              float headYaw, float headPitch) {
            float swing = MathHelper.sin(limbSwing * 0.9F) * Math.min(1.0F, limbSwingAmount) * 0.85F;
            legFrontLeft.pitch = swing;
            legBackRight.pitch = swing;
            legFrontRight.pitch = -swing;
            legBackLeft.pitch = -swing;
            head.yaw = MathHelper.clamp(headYaw * MathHelper.RADIANS_PER_DEGREE, -0.7F, 0.7F);
            head.pitch = MathHelper.clamp(headPitch * MathHelper.RADIANS_PER_DEGREE, -0.45F, 0.85F);
            tail.yaw = MathHelper.sin(ageInTicks * 0.07F) * 0.3F;
            tail.pitch = -0.85F;
            earLeft.yaw = MathHelper.sin(ageInTicks * 0.3F) * 0.1F;
            earRight.yaw = -MathHelper.sin(ageInTicks * 0.3F) * 0.1F;
        }

        @Override
        public void render(MatrixStack matrices, VertexConsumer vertices, int light, int overlay,
                           float red, float green, float blue, float alpha) {
            this.root.render(matrices, vertices, light, overlay, red, green, blue, alpha);
        }
    }
}
