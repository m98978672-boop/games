package com.ratcivilization.entity;

/** Роль жителя в цивилизации. Роли из атласа: рабочий, солдат, король. */
public enum Role {
    WORKER("Рабочий"),
    SOLDIER("Солдат"),
    KING("Король");

    private final String displayName;

    Role(String displayName) {
        this.displayName = displayName;
    }

    public String getDisplayName() {
        return displayName;
    }

    public static Role byOrdinal(int ordinal) {
        Role[] values = values();
        return ordinal >= 0 && ordinal < values.length ? values[ordinal] : WORKER;
    }
}
