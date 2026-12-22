package com.discthrow;

import net.kyori.adventure.text.Component;
import net.kyori.adventure.text.event.ClickEvent;
import net.kyori.adventure.text.event.HoverEvent;
import net.kyori.adventure.text.format.NamedTextColor;
import net.kyori.adventure.text.format.TextDecoration;
import org.bukkit.Bukkit;
import org.bukkit.command.Command;
import org.bukkit.command.CommandExecutor;
import org.bukkit.command.CommandSender;
import org.bukkit.command.TabCompleter;
import org.bukkit.entity.Player;
import org.bukkit.inventory.ItemStack;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

final class DiscThrowCommand implements CommandExecutor, TabCompleter {

    private final DiscThrowPlugin plugin;

    DiscThrowCommand(DiscThrowPlugin plugin) {
        this.plugin = plugin;
    }

    @Override
    public boolean onCommand(CommandSender sender, Command command, String label, String[] args) {
        String sub = args.length == 0 ? "help" : args[0].toLowerCase(Locale.ROOT);
        switch (sub) {
            case "key", "keybind", "bind" -> key(sender, args);
            case "list", "powers", "discs" -> list(sender);
            case "pack" -> pack(sender);
            case "give" -> give(sender, args);
            case "reload" -> reload(sender);
            default -> help(sender, label);
        }
        return true;
    }

    private void help(CommandSender sender, String label) {
        sender.sendMessage(Component.text("Discthrow", NamedTextColor.GOLD, TextDecoration.BOLD)
                .append(Component.text(" - hold a music disc and press your throw key.", NamedTextColor.GRAY)));
        line(sender, "/" + label + " key [swap|drop|right_click|sneak_right_click]", "choose the key that throws");
        line(sender, "/" + label + " list", "every disc and its power");
        line(sender, "/" + label + " pack", "get the disc texture pack");
        if (sender.hasPermission("discthrow.admin")) {
            line(sender, "/" + label + " give <player> <disc|all>", "give discs");
            line(sender, "/" + label + " reload", "reload config.yml");
        }
    }

    private static void line(CommandSender sender, String usage, String what) {
        sender.sendMessage(Component.text(" " + usage, NamedTextColor.YELLOW)
                .clickEvent(ClickEvent.suggestCommand(usage.replaceAll(" [\\[<].*", " ")))
                .append(Component.text("  " + what, NamedTextColor.GRAY)));
    }

    // ---------------------------------------------------------------- key

    private void key(CommandSender sender, String[] args) {
        if (!(sender instanceof Player player)) {
            sender.sendMessage(Component.text("Only players have a throw key.", NamedTextColor.RED));
            return;
        }
        if (!player.hasPermission("discthrow.use")) {
            sender.sendMessage(Component.text("You can't throw discs here.", NamedTextColor.RED));
            return;
        }
        if (args.length >= 2) {
            ThrowKey key = ThrowKey.byId(args[1]);
            if (key == null || !plugin.config().allowedKeys().contains(key)) {
                player.sendMessage(Component.text("Unknown or disabled key: " + args[1], NamedTextColor.RED));
            } else {
                plugin.setThrowKey(player, key);
                player.sendMessage(Component.text("Discs now throw with ", NamedTextColor.GREEN)
                        .append(key.keyComponent().color(NamedTextColor.YELLOW))
                        .append(Component.text(" (" + key.label() + ").", NamedTextColor.GRAY)));
                return;
            }
        }
        ThrowKey current = plugin.throwKey(player);
        player.sendMessage(Component.text("Your throw key: ", NamedTextColor.GRAY)
                .append(current.keyComponent().color(NamedTextColor.YELLOW))
                .append(Component.text(" (" + current.label() + ")", NamedTextColor.GRAY)));
        Component menu = Component.text("Pick one: ", NamedTextColor.GRAY);
        for (ThrowKey key : ThrowKey.values()) {
            if (!plugin.config().allowedKeys().contains(key)) {
                continue;
            }
            boolean selected = key == current;
            menu = menu.append(Component.text("[", NamedTextColor.DARK_GRAY))
                    .append(key.keyComponent().color(selected ? NamedTextColor.GREEN : NamedTextColor.YELLOW)
                            .clickEvent(ClickEvent.runCommand("/discthrow key " + key.id()))
                            .hoverEvent(HoverEvent.showText(Component.text(key.label()))))
                    .append(Component.text("] ", NamedTextColor.DARK_GRAY));
        }
        player.sendMessage(menu);
        player.sendMessage(Component.text("The hint shows your own key binding, so rebinding it in Controls works too.",
                NamedTextColor.DARK_GRAY));
    }

    // ---------------------------------------------------------------- list

    private void list(CommandSender sender) {
        sender.sendMessage(Component.text("Disc powers", NamedTextColor.GOLD, TextDecoration.BOLD));
        for (DiscPower power : DiscPower.values()) {
            if (power.material() == null) {
                continue;
            }
            DiscStats s = plugin.config().stats(power);
            Component stats = Component.text(String.format(Locale.ROOT,
                    "Damage %.1f%nSpeed %.1f blocks/tick%nRange %.0f blocks%nCooldown %.1fs%nKnockback %.1f",
                    s.damage(), s.speed(), s.range(), s.cooldownTicks() / 20.0, s.knockback()));
            sender.sendMessage(Component.text(" " + discName(power), NamedTextColor.WHITE)
                    .append(Component.text(" " + power.powerName(), s.enabled() ? power.textColor() : NamedTextColor.DARK_GRAY))
                    .append(Component.text(s.enabled() ? " - " + power.description() : " - turned off", NamedTextColor.GRAY))
                    .hoverEvent(HoverEvent.showText(stats)));
        }
    }

    private static String discName(DiscPower power) {
        String id = power.id().replace('_', ' ');
        return Character.toUpperCase(id.charAt(0)) + id.substring(1);
    }

    // ---------------------------------------------------------------- pack

    private void pack(CommandSender sender) {
        if (!(sender instanceof Player player)) {
            sender.sendMessage(Component.text("Only players can load the pack.", NamedTextColor.RED));
            return;
        }
        if (!plugin.config().packEnabled()) {
            player.sendMessage(Component.text("This server has not set up the disc texture pack (resource-pack in config.yml).",
                    NamedTextColor.GRAY));
            return;
        }
        plugin.sendPack(player);
    }

    // ---------------------------------------------------------------- give / reload

    private void give(CommandSender sender, String[] args) {
        if (!sender.hasPermission("discthrow.admin")) {
            sender.sendMessage(Component.text("No permission.", NamedTextColor.RED));
            return;
        }
        if (args.length < 3) {
            sender.sendMessage(Component.text("Usage: /discthrow give <player> <disc|all>", NamedTextColor.RED));
            return;
        }
        Player target = Bukkit.getPlayerExact(args[1]);
        if (target == null) {
            sender.sendMessage(Component.text("Player not online: " + args[1], NamedTextColor.RED));
            return;
        }
        List<DiscPower> powers = new ArrayList<>();
        if (args[2].equalsIgnoreCase("all")) {
            for (DiscPower p : DiscPower.values()) {
                if (p.material() != null) {
                    powers.add(p);
                }
            }
        } else {
            DiscPower p = DiscPower.byId(args[2]);
            if (p == null || p.material() == null) {
                sender.sendMessage(Component.text("Unknown disc: " + args[2], NamedTextColor.RED));
                return;
            }
            powers.add(p);
        }
        for (DiscPower p : powers) {
            target.getInventory().addItem(new ItemStack(p.material()))
                    .values().forEach(rest -> target.getWorld().dropItem(target.getLocation(), rest));
        }
        sender.sendMessage(Component.text("Gave " + powers.size() + " disc(s) to " + target.getName() + ".", NamedTextColor.GREEN));
    }

    private void reload(CommandSender sender) {
        if (!sender.hasPermission("discthrow.admin")) {
            sender.sendMessage(Component.text("No permission.", NamedTextColor.RED));
            return;
        }
        plugin.reloadDiscConfig();
        sender.sendMessage(Component.text("Discthrow config reloaded.", NamedTextColor.GREEN));
    }

    // ---------------------------------------------------------------- tab

    @Override
    public List<String> onTabComplete(CommandSender sender, Command command, String alias, String[] args) {
        List<String> options = new ArrayList<>();
        if (args.length == 1) {
            options.addAll(List.of("key", "list", "pack"));
            if (sender.hasPermission("discthrow.admin")) {
                options.addAll(List.of("give", "reload"));
            }
        } else if (args.length == 2 && args[0].equalsIgnoreCase("key")) {
            for (ThrowKey k : plugin.config().allowedKeys()) {
                options.add(k.id());
            }
        } else if (args.length == 2 && args[0].equalsIgnoreCase("give") && sender.hasPermission("discthrow.admin")) {
            Bukkit.getOnlinePlayers().forEach(p -> options.add(p.getName()));
        } else if (args.length == 3 && args[0].equalsIgnoreCase("give") && sender.hasPermission("discthrow.admin")) {
            options.add("all");
            for (DiscPower p : DiscPower.values()) {
                if (p.material() != null) {
                    options.add(p.id());
                }
            }
        }
        String prefix = args[args.length - 1].toLowerCase(Locale.ROOT);
        options.removeIf(o -> !o.toLowerCase(Locale.ROOT).startsWith(prefix));
        return options;
    }
}
