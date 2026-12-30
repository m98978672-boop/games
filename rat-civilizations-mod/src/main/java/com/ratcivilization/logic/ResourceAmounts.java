package com.ratcivilization.logic;

/**
 * Четыре ресурса цивилизации. Всё в моде стоит ресурсов:
 * еда — на содержание и размножение, дерево/камень — на строительство,
 * золото (золотой сыр и самородки) — на эволюции поселения и снаряжение.
 */
public class ResourceAmounts {
    public int food;
    public int wood;
    public int stone;
    public int gold;

    public ResourceAmounts() {
    }

    public ResourceAmounts(int food, int wood, int stone, int gold) {
        this.food = food;
        this.wood = wood;
        this.stone = stone;
        this.gold = gold;
    }

    public void add(ResourceAmounts other) {
        this.food += other.food;
        this.wood += other.wood;
        this.stone += other.stone;
        this.gold += other.gold;
    }

    public void addScaled(ResourceAmounts perUnit, int times) {
        this.food += perUnit.food * times;
        this.wood += perUnit.wood * times;
        this.stone += perUnit.stone * times;
        this.gold += perUnit.gold * times;
    }

    public boolean isEmpty() {
        return food == 0 && wood == 0 && stone == 0 && gold == 0;
    }

    public boolean canAfford(ResourceAmounts cost) {
        return food >= cost.food && wood >= cost.wood && stone >= cost.stone && gold >= cost.gold;
    }

    /** @return true, если хватило и ресурсы списаны */
    public boolean tryConsume(ResourceAmounts cost) {
        if (!canAfford(cost)) {
            return false;
        }
        food -= cost.food;
        wood -= cost.wood;
        stone -= cost.stone;
        gold -= cost.gold;
        return true;
    }

    public void clampAtZero() {
        food = Math.max(0, food);
        wood = Math.max(0, wood);
        stone = Math.max(0, stone);
        gold = Math.max(0, gold);
    }

    public String describe() {
        return "еда " + food + ", дерево " + wood + ", камень " + stone + ", золото " + gold;
    }

    @Override
    public String toString() {
        return "ResourceAmounts[" + describe() + "]";
    }
}
