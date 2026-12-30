package com.ratcivilization.render;

import com.ratcivilization.RatCivilizationsMod;
import com.ratcivilization.entity.CivilizationAnimalEntity;
import com.ratcivilization.entity.Role;
import com.ratcivilization.entity.Task;
import net.minecraft.client.model.ModelData;
import net.minecraft.client.model.ModelPart;
import net.minecraft.client.model.ModelPartBuilder;
import net.minecraft.client.model.ModelTransform;
import net.minecraft.client.model.TexturedModelData;
import net.minecraft.client.render.RenderLayer;
import net.minecraft.client.render.VertexConsumer;
import net.minecraft.client.render.entity.model.EntityModel;
import net.minecraft.client.render.entity.model.EntityModelLayer;
import net.minecraft.client.util.math.MatrixStack;
import net.minecraft.util.Identifier;
import net.minecraft.util.math.MathHelper;

/**
 * Воксельная модель грызуна по частям из DATA атласа:
 * body, head, snout, nose, ear_left/right, crown, leg_*, tail (+ перевязь солдата).
 * Один класс строит три варианта: 0 — крыса, 1 — мышь, 2 — кот.
 * Модельное пространство: плоскость земли — y=24, дальше модель растёт вверх (меньший y).
 */
public class RatLikeModel<T extends CivilizationAnimalEntity> extends EntityModel<T> {
    public static final EntityModelLayer RAT_LAYER = new EntityModelLayer(
            new Identifier(RatCivilizationsMod.MOD_ID, "rat"), "main");
    public static final EntityModelLayer MOUSE_LAYER = new EntityModelLayer(
            new Identifier(RatCivilizationsMod.MOD_ID, "mouse"), "main");
    public static final EntityModelLayer CAT_LAYER = new EntityModelLayer(
            new Identifier(RatCivilizationsMod.MOD_ID, "wild_cat"), "main");

    public static final Identifier RAT_TEXTURE = new Identifier(RatCivilizationsMod.MOD_ID, "textures/entity/rat.png");
    public static final Identifier MOUSE_TEXTURE = new Identifier(RatCivilizationsMod.MOD_ID, "textures/entity/mouse.png");
    public static final Identifier CAT_TEXTURE = new Identifier(RatCivilizationsMod.MOD_ID, "textures/entity/cat.png");

    private final ModelPart rootPart;
    private final ModelPart body;
    private final ModelPart head;
    private final ModelPart earLeft;
    private final ModelPart earRight;
    private final ModelPart crown;
    private final ModelPart bandana;
    private final ModelPart legFrontLeft;
    private final ModelPart legFrontRight;
    private final ModelPart legBackLeft;
    private final ModelPart legBackRight;
    private final ModelPart tail;
    private final int variant;

    public RatLikeModel(ModelPart root, int variant) {
        super(layer -> RenderLayer.getEntityCutoutNoCull(layer));
        this.rootPart = root;
        this.variant = variant;
        this.body = root.getChild("body");
        this.head = root.getChild("head");
        this.earLeft = this.head.getChild("ear_left");
        this.earRight = this.head.getChild("ear_right");
        this.crown = this.head.getChild("crown");
        this.bandana = this.body.getChild("bandana");
        this.legFrontLeft = root.getChild("leg_front_left");
        this.legFrontRight = root.getChild("leg_front_right");
        this.legBackLeft = root.getChild("leg_back_left");
        this.legBackRight = root.getChild("leg_back_right");
        this.tail = root.getChild("tail");
    }

    public ModelPart getLayer() {
        return this.rootPart;
    }

    public static TexturedModelData createRatTexturedModelData() {
        return createTexturedModelData(0);
    }

    public static TexturedModelData createMouseTexturedModelData() {
        return createTexturedModelData(1);
    }

    public static TexturedModelData createCatTexturedModelData() {
        return createTexturedModelData(2);
    }

    private static TexturedModelData createTexturedModelData(int variant) {
        boolean cat = variant == 2;
        boolean mouse = variant == 1;

        float bodyWidth = cat ? 7.0F : 6.0F;
        float bodyHeight = cat ? 5.0F : 4.0F;
        float bodyLength = cat ? 11.0F : mouse ? 8.0F : 9.0F;
        float headWidth = cat ? 7.0F : 6.0F;
        float headHeight = cat ? 5.0F : 4.0F;
        float headDepth = cat ? 5.0F : 4.0F;
        float earWidth = cat ? 2.0F : mouse ? 5.0F : 4.0F;
        float earHeight = cat ? 4.0F : mouse ? 4.0F : 3.0F;
        float legLength = cat ? 5.0F : 4.0F;
        float tailLength = cat ? 9.0F : mouse ? 9.0F : 7.0F;
        float tailThickness = cat ? 2.0F : 1.6F;

        float legPivotY = 24.0F - legLength;
        float centreY = legPivotY + 1.0F;
        float headFrontZ = -bodyLength / 2.0F - 0.5F;

        ModelData modelData = new ModelData();
        net.minecraft.client.model.ModelPartData root = modelData.getRoot();

        net.minecraft.client.model.ModelPartData body = root.addChild("body",
                ModelPartBuilder.create().uv(0, 0)
                        .cuboid(-bodyWidth / 2.0F, -bodyHeight / 2.0F, -bodyLength / 2.0F, bodyWidth, bodyHeight, bodyLength),
                ModelTransform.pivot(0.0F, centreY, 0.0F));

        body.addChild("bandana",
                ModelPartBuilder.create().uv(0, 38)
                        .cuboid(-bodyWidth / 2.0F - 0.15F, -1.0F, -1.0F, bodyWidth + 0.3F, 2.0F, 2.0F),
                ModelTransform.pivot(0.0F, 0.0F, -1.5F));

        net.minecraft.client.model.ModelPartData head = root.addChild("head",
                ModelPartBuilder.create().uv(32, 0)
                        .cuboid(-headWidth / 2.0F, -headHeight / 2.0F, -headDepth, headWidth, headHeight, headDepth),
                ModelTransform.pivot(0.0F, centreY, headFrontZ));

        head.addChild("snout",
                ModelPartBuilder.create().uv(32, 12)
                        .cuboid(-1.6F, -1.2F, -2.4F, 3.2F, 2.4F, 2.4F),
                ModelTransform.pivot(0.0F, 0.8F, -headDepth));

        head.addChild("ear_left",
                ModelPartBuilder.create().uv(32, 18)
                        .cuboid(-earWidth / 2.0F, -earHeight, -0.5F, earWidth, earHeight, 1.0F),
                ModelTransform.pivot(-headWidth / 2.0F + 1.2F, -headHeight / 2.0F, -1.2F));
        head.addChild("ear_right",
                ModelPartBuilder.create().uv(32, 18).mirrored()
                        .cuboid(-earWidth / 2.0F, -earHeight, -0.5F, earWidth, earHeight, 1.0F),
                ModelTransform.pivot(headWidth / 2.0F - 1.2F, -headHeight / 2.0F, -1.2F));

        head.addChild("crown",
                ModelPartBuilder.create().uv(32, 27)
                        .cuboid(-3.0F, -2.0F, -3.0F, 6.0F, 2.0F, 6.0F)
                        .cuboid(-3.0F, -3.4F, -3.0F, 1.2F, 1.4F, 1.2F)
                        .cuboid(1.8F, -3.4F, -3.0F, 1.2F, 1.4F, 1.2F)
                        .cuboid(-0.6F, -3.6F, -0.6F, 1.2F, 1.6F, 1.2F)
                        .cuboid(-3.0F, -3.4F, 1.8F, 1.2F, 1.4F, 1.2F)
                        .cuboid(1.8F, -3.4F, 1.8F, 1.2F, 1.4F, 1.2F),
                ModelTransform.pivot(0.0F, -headHeight / 2.0F, -headDepth / 2.0F));

        float legX = bodyWidth / 2.0F - 1.0F;
        float frontZ = -bodyLength / 2.0F + 2.0F;
        float backZ = bodyLength / 2.0F - 2.0F;
        root.addChild("leg_front_left",
                ModelPartBuilder.create().uv(0, 16).cuboid(-1.0F, 0.0F, -1.0F, 2.0F, legLength, 2.0F),
                ModelTransform.pivot(-legX, legPivotY, frontZ));
        root.addChild("leg_front_right",
                ModelPartBuilder.create().uv(0, 16).mirrored().cuboid(-1.0F, 0.0F, -1.0F, 2.0F, legLength, 2.0F),
                ModelTransform.pivot(legX, legPivotY, frontZ));
        root.addChild("leg_back_left",
                ModelPartBuilder.create().uv(10, 16).cuboid(-1.0F, 0.0F, -1.0F, 2.0F, legLength, 2.0F),
                ModelTransform.pivot(-legX, legPivotY, backZ));
        root.addChild("leg_back_right",
                ModelPartBuilder.create().uv(10, 16).mirrored().cuboid(-1.0F, 0.0F, -1.0F, 2.0F, legLength, 2.0F),
                ModelTransform.pivot(legX, legPivotY, backZ));

        root.addChild("tail",
                ModelPartBuilder.create().uv(0, 27)
                        .cuboid(-tailThickness / 2.0F, -tailThickness / 2.0F, 0.0F, tailThickness, tailThickness, tailLength),
                ModelTransform.pivot(0.0F, centreY, bodyLength / 2.0F));

        return TexturedModelData.of(modelData, 64, 64);
    }

    @Override
    public void setAngles(T entity, float limbSwing, float limbSwingAmount, float ageInTicks,
                          float headYaw, float headPitch) {
        float swing = MathHelper.sin(limbSwing * 0.9F) * Math.min(1.0F, limbSwingAmount) * 0.85F;
        legFrontLeft.pitch = swing;
        legBackRight.pitch = swing;
        legFrontRight.pitch = -swing;
        legBackLeft.pitch = -swing;

        head.yaw = MathHelper.clamp(headYaw * MathHelper.RADIANS_PER_DEGREE, -0.7F, 0.7F);
        head.pitch = MathHelper.clamp(headPitch * MathHelper.RADIANS_PER_DEGREE, -0.45F, 0.85F);
        body.pitch = 0.0F;
        body.yaw = 0.0F;
        body.roll = 0.0F;
        earLeft.yaw = MathHelper.sin(ageInTicks * 0.35F) * 0.12F;
        earRight.yaw = -MathHelper.sin(ageInTicks * 0.35F) * 0.12F;
        tail.yaw = MathHelper.sin(ageInTicks * 0.09F) * 0.35F;
        tail.pitch = variant == 2 ? -0.85F : -0.35F;

        crown.visible = entity.getRole() == Role.KING;
        bandana.visible = entity.getRole() == Role.SOLDIER;

        Task task = entity.getTask();
        if (task == Task.BUILD || task == Task.DIG) {
            head.pitch += 0.65F;
            float dig = MathHelper.sin(ageInTicks * 0.7F) * 0.9F;
            legFrontLeft.pitch = dig;
            legFrontRight.pitch = -dig;
            body.pitch = 0.12F;
        } else if (task == Task.WAR) {
            head.pitch += 0.3F;
            body.pitch = -0.1F;
            earLeft.pitch = 0.5F;
            earRight.pitch = 0.5F;
        } else if (task == Task.SLEEP) {
            head.pitch += 0.45F;
            head.yaw += 0.4F;
            earLeft.pitch = 0.8F;
            earRight.pitch = 0.8F;
            tail.pitch = 0.1F;
        } else if (task == Task.FORAGE || task == Task.HAUL) {
            head.pitch += 0.25F + MathHelper.sin(ageInTicks * 0.25F) * 0.12F;
            tail.yaw *= 1.6F;
        }
    }

    @Override
    public void render(MatrixStack matrices, VertexConsumer vertices, int light, int overlay,
                       float red, float green, float blue, float alpha) {
        this.rootPart.render(matrices, vertices, light, overlay, red, green, blue, alpha);
    }
}
