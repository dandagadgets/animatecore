package com.discthrow;

import org.bukkit.configuration.ConfigurationSection;
import org.bukkit.configuration.file.FileConfiguration;

import java.util.EnumMap;
import java.util.EnumSet;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Set;

public final class DiscThrowConfig {

    private final boolean pvp;
    private final boolean hitTamedPets;
    private final ThrowKey defaultKey;
    private final Set<ThrowKey> allowedKeys;
    private final boolean holdHint;
    private final double returnSpeed;
    private final int maxFlightTicks;
    private final boolean blinkEnabled;
    private final boolean packEnabled;
    private final String packUrl;
    private final byte[] packHash;
    private final boolean packRequired;
    private final String packPrompt;
    private final Map<DiscPower, DiscStats> stats = new EnumMap<>(DiscPower.class);

    public DiscThrowConfig(FileConfiguration config, java.util.logging.Logger log) {
        this.pvp = config.getBoolean("pvp", true);
        this.hitTamedPets = config.getBoolean("hit-own-pets", false);
        ThrowKey key = ThrowKey.byId(config.getString("default-key", "swap"));
        this.defaultKey = key != null ? key : ThrowKey.SWAP;

        Set<ThrowKey> allowed = EnumSet.noneOf(ThrowKey.class);
        List<String> allowedList = config.getStringList("allowed-keys");
        for (String entry : allowedList) {
            ThrowKey k = ThrowKey.byId(entry);
            if (k != null) {
                allowed.add(k);
            } else {
                log.warning("Unknown key in allowed-keys: " + entry);
            }
        }
        if (allowed.isEmpty()) {
            allowed = EnumSet.allOf(ThrowKey.class);
        }
        allowed.add(this.defaultKey);
        this.allowedKeys = allowed;

        this.holdHint = config.getBoolean("hold-hint", true);
        this.returnSpeed = Math.max(0.3, config.getDouble("boomerang.return-speed", 1.4));
        this.maxFlightTicks = Math.max(40, config.getInt("boomerang.max-flight-seconds", 15) * 20);
        this.blinkEnabled = config.getBoolean("otherside-teleport", true);

        this.packEnabled = config.getBoolean("resource-pack.enabled", false);
        this.packUrl = config.getString("resource-pack.url", "");
        byte[] hash = null;
        String sha1 = config.getString("resource-pack.sha1", "").trim();
        if (sha1.length() == 40) {
            try {
                hash = HexFormat.of().parseHex(sha1);
            } catch (IllegalArgumentException e) {
                log.warning("resource-pack.sha1 is not a valid 40-character hex string; sending the pack without a hash.");
            }
        }
        this.packHash = hash;
        this.packRequired = config.getBoolean("resource-pack.required", false);
        this.packPrompt = config.getString("resource-pack.prompt", "Discthrow disc textures");

        ConfigurationSection discs = config.getConfigurationSection("discs");
        for (DiscPower power : DiscPower.values()) {
            ConfigurationSection s = discs == null ? null : discs.getConfigurationSection(power.id());
            boolean enabled = s == null || s.getBoolean("enabled", true);
            double damage = s == null ? power.defaultDamage() : s.getDouble("damage", power.defaultDamage());
            double speed = s == null ? power.defaultSpeed() : s.getDouble("speed", power.defaultSpeed());
            double range = s == null ? power.defaultRange() : s.getDouble("range", power.defaultRange());
            double cooldown = s == null ? power.defaultCooldownSeconds() : s.getDouble("cooldown", power.defaultCooldownSeconds());
            double knockback = s == null ? power.defaultKnockback() : s.getDouble("knockback", power.defaultKnockback());
            stats.put(power, new DiscStats(enabled, Math.max(0, damage), clamp(speed, 0.2, 4.0),
                    clamp(range, 2, 128), (int) Math.round(Math.max(0, cooldown) * 20), Math.max(0, knockback)));
        }
    }

    private static double clamp(double v, double min, double max) {
        return Math.max(min, Math.min(max, v));
    }

    public boolean pvp() { return pvp; }
    public boolean hitTamedPets() { return hitTamedPets; }
    public ThrowKey defaultKey() { return defaultKey; }
    public Set<ThrowKey> allowedKeys() { return allowedKeys; }
    public boolean holdHint() { return holdHint; }
    public double returnSpeed() { return returnSpeed; }
    public int maxFlightTicks() { return maxFlightTicks; }
    public boolean blinkEnabled() { return blinkEnabled; }
    public boolean packEnabled() { return packEnabled && packUrl != null && !packUrl.isBlank(); }
    public String packUrl() { return packUrl; }
    public byte[] packHash() { return packHash; }
    public boolean packRequired() { return packRequired; }
    public String packPrompt() { return packPrompt; }
    public DiscStats stats(DiscPower power) { return stats.get(power); }
}
