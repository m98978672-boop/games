package com.ratcivilization.entity;

/**
 * Цивилизация (клан), к которой принадлежит животное.
 * Клан жёстко привязан к виду основателя норы: крысиная нора не принимает мышей и наоборот.
 */
public enum Clan {
    NONE("Дикие", 0xFFFFFF, ""),
    ASH_RATS("Пепельный клан", 0x9A938A, "rat"),
    SAND_MICE("Песчаный клан", 0xD8BD95, "mouse");

    private final String displayName;
    private final int color;
    private final String speciesId;

    Clan(String displayName, int color, String speciesId) {
        this.displayName = displayName;
        this.color = color;
        this.speciesId = speciesId;
    }

    public String getDisplayName() {
        return displayName;
    }

    public int getColor() {
        return color;
    }

    public String getSpeciesId() {
        return speciesId;
    }

    public boolean acceptsSpecies(String species) {
        return this != NONE && speciesId.equals(species);
    }

    public boolean isHostileTo(Clan other) {
        return this != NONE && other != NONE && this != other;
    }

    public static Clan fromSpeciesId(String speciesId) {
        for (Clan clan : values()) {
            if (clan.speciesId.equals(speciesId)) {
                return clan;
            }
        }
        return NONE;
    }

    public static Clan byOrdinal(int ordinal) {
        Clan[] values = values();
        return ordinal >= 0 && ordinal < values.length ? values[ordinal] : NONE;
    }
}
