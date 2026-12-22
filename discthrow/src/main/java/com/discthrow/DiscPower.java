package com.discthrow;

import net.kyori.adventure.text.format.TextColor;
import org.bukkit.Color;
import org.bukkit.Material;
import org.bukkit.inventory.ItemStack;

import java.util.Locale;

/**
 * One entry per vanilla music disc. Each disc has its own power and its own default stats;
 * the stats can be changed per disc in config.yml under discs.&lt;id&gt;.
 */
public enum DiscPower {
    //            id                  material name                   power name   description                                                  colour   dmg  speed range cd(s) kb
    THIRTEEN("13", "MUSIC_DISC_13", "Echo", "Blinds the target with Darkness and slows it.", 0x2FD6C8, 5, 1.3, 24, 6, 0.4),
    CAT("cat", "MUSIC_DISC_CAT", "Ricochet", "Bounces on to up to 3 more targets.", 0x7CE04A, 4, 1.5, 24, 5, 0.3),
    BLOCKS("blocks", "MUSIC_DISC_BLOCKS", "Quake", "Shockwave on impact throws everything nearby into the air.", 0xE0663A, 6, 1.1, 20, 8, 0.2),
    CHIRP("chirp", "MUSIC_DISC_CHIRP", "Updraft", "Makes the target float up with Levitation.", 0xE84A4A, 4, 1.4, 24, 6, 0.2),
    FAR("far", "MUSIC_DISC_FAR", "Longshot", "Very fast, very long range; hits harder the farther it flies.", 0xB6E84A, 5, 2.4, 48, 7, 0.5),
    MALL("mall", "MUSIC_DISC_MALL", "Magnet", "Pulls every mob around the impact point together.", 0x8A5CF0, 4, 1.2, 24, 8, 0.0),
    MELLOHI("mellohi", "MUSIC_DISC_MELLOHI", "Lullaby", "Puts the target to sleep: heavy Slowness and Weakness.", 0xD58AF0, 4, 1.3, 24, 6, 0.2),
    STAL("stal", "MUSIC_DISC_STAL", "Shadow", "Blinds and dizzies the target.", 0x5A5A6A, 5, 1.4, 24, 7, 0.3),
    STRAD("strad", "MUSIC_DISC_STRAD", "Triple", "Throws three discs at once in a fan.", 0xF0F0F0, 4, 1.4, 22, 7, 0.3),
    WARD("ward", "MUSIC_DISC_WARD", "Guardian", "Each hit gives you Absorption and Resistance.", 0x3AB86A, 4, 1.2, 22, 10, 0.3),
    ELEVEN("11", "MUSIC_DISC_11", "Shatter", "Blows up on impact (no block damage).", 0xA8A8A8, 6, 1.2, 22, 9, 0.6),
    WAIT("wait", "MUSIC_DISC_WAIT", "Frostbite", "Freezes the target solid.", 0x7FD4FF, 5, 1.3, 24, 7, 0.2),
    OTHERSIDE("otherside", "MUSIC_DISC_OTHERSIDE", "Blink", "Teleports you to where the disc lands.", 0x3AE0E0, 3, 1.8, 32, 12, 0.2),
    FIVE("5", "MUSIC_DISC_5", "Sonic", "A sonic blast that pierces through every target in its path.", 0x2A9DB0, 7, 2.0, 30, 10, 0.6),
    PIGSTEP("pigstep", "MUSIC_DISC_PIGSTEP", "Inferno", "Sets the target on fire.", 0xFF7A1A, 5, 1.4, 24, 7, 0.4),
    RELIC("relic", "MUSIC_DISC_RELIC", "Lifesteal", "Heals you for half the damage dealt.", 0xE0405A, 6, 1.3, 24, 8, 0.3),
    CREATOR("creator", "MUSIC_DISC_CREATOR", "Thunder", "Calls lightning down on the target.", 0xFFE040, 6, 1.5, 28, 12, 0.4),
    CREATOR_MUSIC_BOX("creator_music_box", "MUSIC_DISC_CREATOR_MUSIC_BOX", "Harmony", "Heals you and nearby players where it lands.", 0xFF9AD0, 2, 1.1, 20, 12, 0.1),
    PRECIPICE("precipice", "MUSIC_DISC_PRECIPICE", "Gale", "A gust of wind that blasts everything away.", 0xC8E8F0, 4, 1.6, 26, 8, 1.8),
    TEARS("tears", "MUSIC_DISC_TEARS", "Sorrow", "Poisons and slows the target.", 0x9AC8FF, 5, 1.3, 24, 7, 0.3),
    LAVA_CHICKEN("lava_chicken", "MUSIC_DISC_LAVA_CHICKEN", "Hot Wings", "Launches the target up in flames and speeds you up.", 0xFF4A1A, 5, 1.6, 24, 8, 0.5);

    private final String id;
    private final String materialName;
    private final String powerName;
    private final String description;
    private final int rgb;
    private final double defaultDamage;
    private final double defaultSpeed;
    private final double defaultRange;
    private final double defaultCooldownSeconds;
    private final double defaultKnockback;
    private Material material; // resolved lazily; null if this server version lacks the disc

    DiscPower(String id, String materialName, String powerName, String description, int rgb,
              double damage, double speed, double range, double cooldownSeconds, double knockback) {
        this.id = id;
        this.materialName = materialName;
        this.powerName = powerName;
        this.description = description;
        this.rgb = rgb;
        this.defaultDamage = damage;
        this.defaultSpeed = speed;
        this.defaultRange = range;
        this.defaultCooldownSeconds = cooldownSeconds;
        this.defaultKnockback = knockback;
    }

    public String id() { return id; }
    public String powerName() { return powerName; }
    public String description() { return description; }
    public TextColor textColor() { return TextColor.color(rgb); }
    public Color particleColor() { return Color.fromRGB(rgb); }
    public double defaultDamage() { return defaultDamage; }
    public double defaultSpeed() { return defaultSpeed; }
    public double defaultRange() { return defaultRange; }
    public double defaultCooldownSeconds() { return defaultCooldownSeconds; }
    public double defaultKnockback() { return defaultKnockback; }

    /** The disc item, or null when this server version does not have it. */
    public Material material() {
        if (material == null) {
            material = Material.matchMaterial(materialName);
        }
        return material;
    }

    public static DiscPower of(ItemStack item) {
        if (item == null || item.getType().isAir()) {
            return null;
        }
        for (DiscPower power : values()) {
            if (power.material() == item.getType()) {
                return power;
            }
        }
        return null;
    }

    public static DiscPower byId(String input) {
        String key = input.toLowerCase(Locale.ROOT).replace("music_disc_", "");
        for (DiscPower power : values()) {
            if (power.id.equals(key) || power.powerName.toLowerCase(Locale.ROOT).replace(" ", "_").equals(key)) {
                return power;
            }
        }
        return null;
    }
}
