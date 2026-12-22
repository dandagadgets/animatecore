package com.discthrow;

import net.kyori.adventure.text.Component;

import java.util.Locale;

/**
 * Which vanilla key throws a disc. A server cannot add new entries to the client's Controls
 * menu, so each option reuses a vanilla key. Keybind components show the key the player
 * actually has bound (if they moved "Swap Item With Offhand" to G, the hint says G).
 */
public enum ThrowKey {
    SWAP("swap", Component.keybind("key.swapOffhand"), "Swap Hands"),
    DROP("drop", Component.keybind("key.drop"), "Drop"),
    RIGHT_CLICK("right_click", Component.keybind("key.use"), "Use / Right-Click"),
    SNEAK_RIGHT_CLICK("sneak_right_click",
            Component.keybind("key.sneak").append(Component.text(" + ")).append(Component.keybind("key.use")),
            "Sneak + Use");

    private final String id;
    private final Component keyComponent;
    private final String label;

    ThrowKey(String id, Component keyComponent, String label) {
        this.id = id;
        this.keyComponent = keyComponent;
        this.label = label;
    }

    public String id() { return id; }
    /** Renders as the player's own bound key, e.g. "F". */
    public Component keyComponent() { return keyComponent; }
    public String label() { return label; }

    public static ThrowKey byId(String input) {
        if (input == null) {
            return null;
        }
        String key = input.toLowerCase(Locale.ROOT).replace('-', '_');
        for (ThrowKey throwKey : values()) {
            if (throwKey.id.equals(key) || throwKey.name().equalsIgnoreCase(key)) {
                return throwKey;
            }
        }
        return switch (key) {
            case "f", "offhand" -> SWAP;
            case "q" -> DROP;
            case "right", "rightclick", "rclick", "use" -> RIGHT_CLICK;
            case "sneak", "shift", "shift_right_click", "sneak_right" -> SNEAK_RIGHT_CLICK;
            default -> null;
        };
    }
}
