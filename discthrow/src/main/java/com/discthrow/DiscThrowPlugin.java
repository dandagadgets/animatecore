package com.discthrow;

import net.kyori.adventure.resource.ResourcePackInfo;
import net.kyori.adventure.resource.ResourcePackRequest;
import net.kyori.adventure.text.Component;
import org.bukkit.Location;
import org.bukkit.NamespacedKey;
import org.bukkit.entity.LivingEntity;
import org.bukkit.entity.Player;
import org.bukkit.inventory.ItemStack;
import org.bukkit.persistence.PersistentDataType;
import org.bukkit.plugin.java.JavaPlugin;
import org.bukkit.scheduler.BukkitTask;
import org.bukkit.util.Vector;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.UUID;

public final class DiscThrowPlugin extends JavaPlugin {

    private static final UUID PACK_ID = UUID.nameUUIDFromBytes("discthrow:textures".getBytes(StandardCharsets.UTF_8));

    private final List<DiscProjectile> projectiles = new ArrayList<>();
    private DiscThrowConfig config;
    private NamespacedKey keyPref;
    private BukkitTask ticker;

    @Override
    public void onEnable() {
        saveDefaultConfig();
        keyPref = new NamespacedKey(this, "throw_key");
        reloadDiscConfig();

        getServer().getPluginManager().registerEvents(new ThrowListener(this), this);

        DiscThrowCommand command = new DiscThrowCommand(this);
        var pluginCommand = getCommand("discthrow");
        if (pluginCommand != null) {
            pluginCommand.setExecutor(command);
            pluginCommand.setTabCompleter(command);
        }

        ticker = getServer().getScheduler().runTaskTimer(this, this::tickProjectiles, 1L, 1L);

        int missing = 0;
        for (DiscPower power : DiscPower.values()) {
            if (power.material() == null) {
                missing++;
            }
        }
        getLogger().info("Discthrow enabled: " + (DiscPower.values().length - missing) + " throwable discs"
                + (missing > 0 ? " (" + missing + " not on this server version)." : "."));
    }

    @Override
    public void onDisable() {
        if (ticker != null) {
            ticker.cancel();
        }
        // Hand every disc still in the air back to its owner so nothing is lost on stop or reload.
        for (DiscProjectile p : new ArrayList<>(projectiles)) {
            p.finishReturn(p.owner());
        }
        projectiles.clear();
    }

    public void reloadDiscConfig() {
        reloadConfig();
        this.config = new DiscThrowConfig(getConfig(), getLogger());
    }

    public DiscThrowConfig config() {
        return config;
    }

    // ---------------------------------------------------------------- resource pack

    /** Offers the disc texture pack to the player when resource-pack.enabled is on. */
    public void sendPack(Player player) {
        if (!config.packEnabled()) {
            return;
        }
        try {
            ResourcePackInfo info = ResourcePackInfo.resourcePackInfo(PACK_ID, URI.create(config.packUrl().trim()),
                    config.packHash() == null ? "" : HexFormat.of().formatHex(config.packHash()));
            player.sendResourcePacks(ResourcePackRequest.resourcePackRequest()
                    .packs(info)
                    .required(config.packRequired())
                    .replace(false)
                    .prompt(Component.text(config.packPrompt()))
                    .build());
        } catch (IllegalArgumentException e) {
            getLogger().warning("resource-pack.url is not a valid URL: " + config.packUrl());
        }
    }

    // ---------------------------------------------------------------- key preference

    public ThrowKey throwKey(Player player) {
        String stored = player.getPersistentDataContainer().get(keyPref, PersistentDataType.STRING);
        ThrowKey key = ThrowKey.byId(stored);
        if (key == null || !config.allowedKeys().contains(key)) {
            return config.defaultKey();
        }
        return key;
    }

    public void setThrowKey(Player player, ThrowKey key) {
        player.getPersistentDataContainer().set(keyPref, PersistentDataType.STRING, key.id());
    }

    // ---------------------------------------------------------------- throwing

    /** Whether discs from this thrower may affect the entity (PvP setting, world PvP, game mode, own pets). */
    public boolean mayAffect(Player owner, LivingEntity target) {
        if (target instanceof Player p) {
            if (!config.pvp() || !p.getWorld().getPVP() || !DiscProjectile.isTargetablePlayer(p)) {
                return false;
            }
        }
        return config.hitTamedPets() || !DiscProjectile.isOwnPet(owner, target);
    }

    /**
     * Throws the disc in the player's main hand. Returns true when a disc was thrown
     * (the caller should then cancel the vanilla action of the key).
     */
    public boolean tryThrow(Player player) {
        if (!player.hasPermission("discthrow.use")) {
            return false;
        }
        ItemStack hand = player.getInventory().getItemInMainHand();
        DiscPower power = DiscPower.of(hand);
        if (power == null) {
            return false;
        }
        DiscStats stats = config.stats(power);
        if (!stats.enabled()) {
            player.sendActionBar(Component.text(power.powerName() + " is turned off on this server.", power.textColor()));
            return true;
        }
        if (player.hasCooldown(hand.getType())) {
            return true; // the item shows the cooldown sweep; swallow the key so nothing else happens
        }

        int slot = player.getInventory().getHeldItemSlot();
        ItemStack thrown = hand.clone();
        thrown.setAmount(1);
        if (hand.getAmount() > 1) {
            hand.setAmount(hand.getAmount() - 1);
        } else {
            player.getInventory().setItemInMainHand(null);
        }

        Location eye = player.getEyeLocation();
        Vector dir = eye.getDirection();
        Location start = eye.clone().add(dir.clone().multiply(0.6)).subtract(0, 0.25, 0);

        DiscProjectile main = new DiscProjectile(this, player, power, stats, thrown, slot, start, dir);
        projectiles.add(main);
        PowerEffects.onThrow(main, player);

        if (power == DiscPower.STRAD) {
            // Triple: two extra discs fanned 15 degrees to each side. They do the same damage
            // but vanish at the end instead of coming back.
            for (double angle : new double[]{-15, 15}) {
                Vector side = dir.clone().rotateAroundY(Math.toRadians(angle));
                projectiles.add(new DiscProjectile(this, player, power, stats, null, -1, start, side));
            }
        }

        if (stats.cooldownTicks() > 0) {
            player.setCooldown(thrown.getType(), stats.cooldownTicks());
        }
        player.swingMainHand();
        return true;
    }

    private void tickProjectiles() {
        for (DiscProjectile p : new ArrayList<>(projectiles)) {
            boolean alive;
            try {
                alive = p.tick();
            } catch (RuntimeException e) {
                getLogger().warning("A thrown disc failed and was handed back: " + e);
                p.finishReturn(p.owner());
                alive = false;
            }
            if (!alive) {
                projectiles.remove(p);
            }
        }
    }

    /** The thrower left or died: end their throws (inventory on quit, ground on death). */
    void endThrows(UUID owner, boolean giveBack) {
        for (DiscProjectile p : new ArrayList<>(projectiles)) {
            if (!p.ownerId().equals(owner)) {
                continue;
            }
            if (giveBack) {
                p.finishReturn(p.owner());
            } else {
                p.dropHere();
            }
            projectiles.remove(p);
        }
    }
}
