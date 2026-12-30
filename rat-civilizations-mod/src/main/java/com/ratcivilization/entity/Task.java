package com.ratcivilization.entity;

/** Текущее занятие животного. Используется и ИИ, и анимациями модели. */
public enum Task {
    IDLE("Без дела"),
    FORAGE("Собирает ресурсы"),
    HAUL("Несёт ресурсы в нору"),
    BUILD("Строит"),
    WAR("Воюет"),
    FLEE("Убегает"),
    DIG("Копает"),
    SLEEP("Спит");

    private final String displayName;

    Task(String displayName) {
        this.displayName = displayName;
    }

    public String getDisplayName() {
        return displayName;
    }

    public static Task byOrdinal(int ordinal) {
        Task[] values = values();
        return ordinal >= 0 && ordinal < values.length ? values[ordinal] : IDLE;
    }
}
