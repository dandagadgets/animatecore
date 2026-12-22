package com.discthrow;

import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.format.NamedTextColor;
import org.bukkit.Material;
import org.bukkit.entity.AbstractVillager;
import org.bukkit.entity.ArmorStand;
import org.bukkit.entity.LivingEntity;
import org.bukkit.entity.Player;
import org.bukkit.event.EventHandler;
import org.bukkit.event.EventPriority;
import org.bukkit.event.Listener;
import org.bukkit.event.block.Action;
import org.bukkit.event.entity.PlayerDeathEvent;
import org.bukkit.event.inventory.InventoryClickEvent;
import org.bukkit.event.player.PlayerDropItemEvent;
import org.bukkit.event.player.PlayerInteractEntityEvent;
import org.bukkit.event.player.PlayerInteractEvent;
import org.bukkit.event.player.PlayerItemHeldEvent;
import org.bukkit.event.player.PlayerJoinEvent;
import org.bukkit.event.player.PlayerQuitEvent;
import org.bukkit.event.player.PlayerSwapHandItemsEvent;
import org.bukkit.inventory.EquipmentSlot;
import org.bukkit.inventory.ItemStack;

import java.util.HashSet;
import java.util.Set;
import java.util.UUID;

/** Turns each player's chosen key into a throw, and hands discs back on quit/death. */
final class ThrowListener implements Listener {

    private final DiscThrowPlugin plugin;
    /** Players who just dropped something from an inventory screen this tick (not a throw). */
    private final Set<UUID> inventoryDrops = new HashSet<>();

    ThrowListener(DiscThrowPlugin plugin) {
        this.plugin = plugin;
    }

    // ---------------------------------------------------------------- F (swap hands)

    @EventHandler(priority = EventPriority.HIGH, ignoreCancelled = true)
    public void onSwap(PlayerSwapHandItemsEvent event) {
        Player player = event.getPlayer();
        if (plugin.throwKey(player) != ThrowKey.SWAP) {
            return;
        }
        if (DiscPower.of(player.getInventory().getItemInMainHand()) != null && plugin.tryThrow(player)) {
            event.setCancelled(true);
        }
    }

    // ---------------------------------------------------------------- Q (drop)

    @EventHandler(priority = EventPriority.MONITOR)
    public void onInventoryClick(InventoryClickEvent event) {
        if (event.getWhoClicked() instanceof Player player) {
            switch (event.getAction()) {
                case DROP_ALL_CURSOR, DROP_ONE_CURSOR, DROP_ALL_SLOT, DROP_ONE_SLOT -> {
                    UUID id = player.getUniqueId();
                    inventoryDrops.add(id);
                    plugin.getServer().getScheduler().runTask(plugin, () -> inventoryDrops.remove(id));
                }
                default -> {
                }
            }
        }
    }

    @EventHandler(priority = EventPriority.HIGH, ignoreCancelled = true)
    public void onDrop(PlayerDropItemEvent event) {
        Player player = event.getPlayer();
        if (plugin.throwKey(player) != ThrowKey.DROP || inventoryDrops.contains(player.getUniqueId())) {
            return;
        }
        ItemStack dropped = event.getItemDrop().getItemStack();
        DiscPower power = DiscPower.of(dropped);
        if (power == null || !player.hasPermission("discthrow.use")) {
            return;
        }
        // Cancelling puts the disc back in the hand; throw it from there on the next tick.
        event.setCancelled(true);
        plugin.getServer().getScheduler().runTask(plugin, () -> {
            if (player.isOnline() && DiscPower.of(player.getInventory().getItemInMainHand()) == power) {
                plugin.tryThrow(player);
            }
        });
    }

    // ---------------------------------------------------------------- right-click / sneak + right-click

    @EventHandler(priority = EventPriority.HIGH)
    public void onInteract(PlayerInteractEvent event) {
        if (event.getHand() != EquipmentSlot.HAND) {
            return;
        }
        if (event.getAction() != Action.RIGHT_CLICK_AIR && event.getAction() != Action.RIGHT_CLICK_BLOCK) {
            return;
        }
        Player player = event.getPlayer();
        if (!usesClickKey(player)) {
            return;
        }
        // Jukeboxes still take discs normally.
        if (event.getClickedBlock() != null && event.getClickedBlock().getType() == Material.JUKEBOX) {
            return;
        }
        if (DiscPower.of(event.getItem()) != null && plugin.tryThrow(player)) {
            event.setCancelled(true);
        }
    }

    @EventHandler(priority = EventPriority.HIGH, ignoreCancelled = true)
    public void onInteractEntity(PlayerInteractEntityEvent event) {
        if (event.getHand() != EquipmentSlot.HAND) {
            return;
        }
        if (!(event.getRightClicked() instanceof LivingEntity) || event.getRightClicked() instanceof ArmorStand
                || event.getRightClicked() instanceof AbstractVillager) {
            return;
        }
        Player player = event.getPlayer();
        if (usesClickKey(player) && DiscPower.of(player.getInventory().getItemInMainHand()) != null && plugin.tryThrow(player)) {
            event.setCancelled(true);
        }
    }

    private boolean usesClickKey(Player player) {
        ThrowKey key = plugin.throwKey(player);
        return key == ThrowKey.RIGHT_CLICK || (key == ThrowKey.SNEAK_RIGHT_CLICK && player.isSneaking());
    }

    // ---------------------------------------------------------------- hint when picking a disc

    @EventHandler(priority = EventPriority.MONITOR, ignoreCancelled = true)
    public void onHeld(PlayerItemHeldEvent event) {
        if (!plugin.config().holdHint()) {
            return;
        }
        Player player = event.getPlayer();
        DiscPower power = DiscPower.of(player.getInventory().getItem(event.getNewSlot()));
        if (power == null || !player.hasPermission("discthrow.use") || !plugin.config().stats(power).enabled()) {
            return;
        }
        player.sendActionBar(Component.text()
                .append(Component.text(power.powerName(), power.textColor()))
                .append(Component.text(" - " + power.description() + "  ", NamedTextColor.GRAY))
                .append(Component.text("[", NamedTextColor.DARK_GRAY))
                .append(plugin.throwKey(player).keyComponent().color(NamedTextColor.YELLOW))
                .append(Component.text("] throw", NamedTextColor.DARK_GRAY))
                .build());
    }

    // ---------------------------------------------------------------- join / quit / death

    @EventHandler
    public void onJoin(PlayerJoinEvent event) {
        plugin.sendPack(event.getPlayer());
    }

    @EventHandler
    public void onQuit(PlayerQuitEvent event) {
        plugin.endThrows(event.getPlayer().getUniqueId(), true);
    }

    @EventHandler
    public void onDeath(PlayerDeathEvent event) {
        plugin.endThrows(event.getPlayer().getUniqueId(), false);
    }
}
