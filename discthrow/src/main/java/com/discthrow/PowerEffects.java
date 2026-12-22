package com.discthrow;

import org.bukkit.Location;
import org.bukkit.Material;
import org.bukkit.Particle;
import org.bukkit.Sound;
import org.bukkit.SoundCategory;
import org.bukkit.World;
import org.bukkit.attribute.Attribute;
import org.bukkit.attribute.AttributeInstance;
import org.bukkit.block.Block;
import org.bukkit.entity.LivingEntity;
import org.bukkit.entity.Player;
import org.bukkit.potion.PotionEffect;
import org.bukkit.potion.PotionEffectType;
import org.bukkit.util.Vector;

/** What each disc's power does: on throw, along its flight, when it hits a target, and where it lands. */
final class PowerEffects {

    private PowerEffects() {
    }

    // ---------------------------------------------------------------- throw

    static void onThrow(DiscProjectile disc, Player owner) {
        World world = owner.getWorld();
        DiscPower power = disc.power();
        float pitch = 0.8f + (power.ordinal() % 7) * 0.1f;
        world.playSound(owner.getLocation(), Sound.ITEM_TRIDENT_THROW, SoundCategory.PLAYERS, 0.9f, pitch);
        switch (power) {
            case FIVE -> world.playSound(owner.getLocation(), Sound.ENTITY_WARDEN_SONIC_CHARGE, SoundCategory.PLAYERS, 0.6f, 1.8f);
            case PIGSTEP, LAVA_CHICKEN -> world.playSound(owner.getLocation(), Sound.ITEM_FIRECHARGE_USE, SoundCategory.PLAYERS, 0.6f, 1.2f);
            case PRECIPICE -> world.playSound(owner.getLocation(), Sound.ENTITY_BREEZE_SHOOT, SoundCategory.PLAYERS, 0.8f, 1.2f);
            case WAIT -> world.playSound(owner.getLocation(), Sound.BLOCK_POWDER_SNOW_STEP, SoundCategory.PLAYERS, 1f, 1.4f);
            default -> {
            }
        }
    }

    // ---------------------------------------------------------------- trail

    static void trail(DiscProjectile disc, Location at) {
        World world = at.getWorld();
        world.spawnParticle(Particle.DUST, at, 2, 0.08, 0.08, 0.08, 0,
                new Particle.DustOptions(disc.power().particleColor(), 1.1f));
        switch (disc.power()) {
            case THIRTEEN -> world.spawnParticle(Particle.SCULK_SOUL, at, 1, 0.05, 0.05, 0.05, 0.01);
            case PIGSTEP -> world.spawnParticle(Particle.FLAME, at, 2, 0.05, 0.05, 0.05, 0.01);
            case LAVA_CHICKEN -> world.spawnParticle(Particle.LAVA, at, 1, 0.05, 0.05, 0.05, 0);
            case WAIT -> world.spawnParticle(Particle.SNOWFLAKE, at, 2, 0.05, 0.05, 0.05, 0.01);
            case FIVE -> world.spawnParticle(Particle.SONIC_BOOM, at, 1, 0, 0, 0, 0);
            case OTHERSIDE -> world.spawnParticle(Particle.PORTAL, at, 4, 0.1, 0.1, 0.1, 0.3);
            case CREATOR -> world.spawnParticle(Particle.ELECTRIC_SPARK, at, 2, 0.1, 0.1, 0.1, 0.05);
            case PRECIPICE -> world.spawnParticle(Particle.SMALL_GUST, at, 1, 0.05, 0.05, 0.05, 0);
            case MELLOHI, CREATOR_MUSIC_BOX -> {
                if (disc.traveled() % 3 < disc.stats().speed()) {
                    world.spawnParticle(Particle.NOTE, at, 1, 0, 0, 0, 0);
                }
            }
            case TEARS -> world.spawnParticle(Particle.FALLING_WATER, at, 2, 0.05, 0.05, 0.05, 0);
            case STAL -> world.spawnParticle(Particle.SQUID_INK, at, 1, 0.05, 0.05, 0.05, 0.01);
            case RELIC -> world.spawnParticle(Particle.DAMAGE_INDICATOR, at, 1, 0.05, 0.05, 0.05, 0);
            case WARD -> world.spawnParticle(Particle.HAPPY_VILLAGER, at, 1, 0.05, 0.05, 0.05, 0);
            case MALL -> world.spawnParticle(Particle.REVERSE_PORTAL, at, 2, 0.05, 0.05, 0.05, 0.02);
            default -> {
            }
        }
    }

    // ---------------------------------------------------------------- hits

    static double bonusDamage(DiscProjectile disc, LivingEntity target) {
        return disc.power() == DiscPower.CREATOR ? 4.0 : 0.0;
    }

    static void onHit(DiscProjectile disc, LivingEntity target, double damageDealt) {
        Player owner = disc.owner();
        World world = target.getWorld();
        Location at = target.getLocation().add(0, target.getHeight() * 0.5, 0);
        switch (disc.power()) {
            case THIRTEEN -> {
                effect(target, PotionEffectType.DARKNESS, 100, 0);
                effect(target, PotionEffectType.SLOWNESS, 60, 1);
                world.spawnParticle(Particle.SCULK_SOUL, at, 12, 0.3, 0.4, 0.3, 0.03);
                world.playSound(at, Sound.BLOCK_SCULK_SHRIEKER_SHRIEK, SoundCategory.PLAYERS, 0.5f, 1.6f);
            }
            case CHIRP -> {
                effect(target, PotionEffectType.LEVITATION, 40, 1);
                world.spawnParticle(Particle.CLOUD, at, 10, 0.3, 0.3, 0.3, 0.05);
                world.playSound(at, Sound.ENTITY_PARROT_FLY, SoundCategory.PLAYERS, 1f, 1.4f);
            }
            case MELLOHI -> {
                effect(target, PotionEffectType.SLOWNESS, 80, 2);
                effect(target, PotionEffectType.WEAKNESS, 80, 1);
                world.spawnParticle(Particle.NOTE, at.clone().add(0, 0.6, 0), 6, 0.4, 0.3, 0.4, 0);
                world.playSound(at, Sound.BLOCK_NOTE_BLOCK_CHIME, SoundCategory.PLAYERS, 1f, 0.6f);
            }
            case STAL -> {
                effect(target, PotionEffectType.BLINDNESS, 80, 0);
                effect(target, PotionEffectType.NAUSEA, 120, 0);
                world.spawnParticle(Particle.SQUID_INK, at, 20, 0.3, 0.4, 0.3, 0.05);
                world.playSound(at, Sound.ENTITY_SQUID_SQUIRT, SoundCategory.PLAYERS, 1f, 0.8f);
            }
            case WARD -> {
                if (owner != null) {
                    effect(owner, PotionEffectType.ABSORPTION, 160, 1);
                    effect(owner, PotionEffectType.RESISTANCE, 80, 0);
                    owner.getWorld().spawnParticle(Particle.HAPPY_VILLAGER, owner.getLocation().add(0, 1, 0), 12, 0.4, 0.5, 0.4, 0);
                    owner.playSound(owner.getLocation(), Sound.ITEM_ARMOR_EQUIP_DIAMOND, SoundCategory.PLAYERS, 1f, 1.2f);
                }
            }
            case WAIT -> {
                target.setFreezeTicks(Math.max(target.getFreezeTicks(), 300));
                effect(target, PotionEffectType.SLOWNESS, 60, 3);
                world.spawnParticle(Particle.SNOWFLAKE, at, 25, 0.4, 0.5, 0.4, 0.05);
                world.playSound(at, Sound.ENTITY_PLAYER_HURT_FREEZE, SoundCategory.PLAYERS, 1f, 1f);
            }
            case FIVE -> {
                world.spawnParticle(Particle.SONIC_BOOM, at, 1, 0, 0, 0, 0);
                world.playSound(at, Sound.ENTITY_WARDEN_SONIC_BOOM, SoundCategory.PLAYERS, 0.6f, 1.6f);
            }
            case PIGSTEP -> {
                target.setFireTicks(Math.max(target.getFireTicks(), 100));
                world.spawnParticle(Particle.FLAME, at, 20, 0.3, 0.4, 0.3, 0.04);
                world.playSound(at, Sound.ENTITY_BLAZE_SHOOT, SoundCategory.PLAYERS, 0.8f, 1f);
            }
            case RELIC -> {
                if (owner != null && damageDealt > 0) {
                    heal(owner, damageDealt * 0.5);
                    owner.getWorld().spawnParticle(Particle.HEART, owner.getLocation().add(0, 2, 0), 3, 0.3, 0.2, 0.3, 0);
                }
                world.spawnParticle(Particle.DAMAGE_INDICATOR, at, 8, 0.3, 0.3, 0.3, 0.1);
                world.playSound(at, Sound.ENTITY_PHANTOM_BITE, SoundCategory.PLAYERS, 1f, 1f);
            }
            case CREATOR -> world.strikeLightningEffect(target.getLocation());
            case TEARS -> {
                effect(target, PotionEffectType.POISON, 80, 1);
                effect(target, PotionEffectType.SLOWNESS, 60, 0);
                world.spawnParticle(Particle.FALLING_WATER, at.clone().add(0, 0.8, 0), 25, 0.4, 0.2, 0.4, 0);
                world.playSound(at, Sound.ENTITY_GHAST_HURT, SoundCategory.PLAYERS, 0.6f, 1.4f);
            }
            case LAVA_CHICKEN -> {
                target.setFireTicks(Math.max(target.getFireTicks(), 60));
                target.setVelocity(target.getVelocity().setY(0.9));
                if (owner != null) {
                    effect(owner, PotionEffectType.SPEED, 80, 1);
                }
                world.spawnParticle(Particle.LAVA, at, 8, 0.3, 0.3, 0.3, 0);
                world.playSound(at, Sound.ENTITY_CHICKEN_HURT, SoundCategory.PLAYERS, 1f, 0.7f);
            }
            default -> {
            }
        }
    }

    // ---------------------------------------------------------------- impact (entity or block)

    /** Where the disc stops: on a target (target set) or on a block (target null). */
    static void onImpact(DiscProjectile disc, Location at, LivingEntity directTarget) {
        Player owner = disc.owner();
        World world = at.getWorld();
        switch (disc.power()) {
            case BLOCKS -> {
                for (LivingEntity e : world.getNearbyLivingEntities(at, 3.5)) {
                    if (e == directTarget || !disc.canHit(owner, e)) {
                        continue;
                    }
                    damage(disc, owner, e, disc.stats().damage() * 0.5);
                    e.setVelocity(e.getVelocity().setY(0.8));
                }
                if (directTarget != null) {
                    directTarget.setVelocity(directTarget.getVelocity().setY(0.8));
                }
                Block below = at.clone().subtract(0, 1, 0).getBlock();
                Material crack = below.getType().isSolid() ? below.getType() : Material.DIRT;
                world.spawnParticle(Particle.BLOCK, at, 60, 1.5, 0.3, 1.5, 0.1, crack.createBlockData());
                world.playSound(at, Sound.ENTITY_GENERIC_EXPLODE, SoundCategory.PLAYERS, 0.6f, 0.6f);
            }
            case MALL -> {
                for (LivingEntity e : world.getNearbyLivingEntities(at, 6)) {
                    if (!disc.canHit(owner, e) && e != directTarget) {
                        continue;
                    }
                    Vector pull = at.toVector().subtract(e.getLocation().toVector());
                    if (pull.lengthSquared() < 0.01) {
                        continue;
                    }
                    e.setVelocity(pull.normalize().multiply(Math.min(1.2, pull.length() * 0.25)).setY(0.25));
                }
                world.spawnParticle(Particle.REVERSE_PORTAL, at, 60, 2, 1, 2, 0.1);
                world.playSound(at, Sound.BLOCK_BEACON_DEACTIVATE, SoundCategory.PLAYERS, 1f, 1.6f);
            }
            case ELEVEN -> {
                for (LivingEntity e : world.getNearbyLivingEntities(at, 3)) {
                    if (e == directTarget || !disc.canHit(owner, e)) {
                        continue;
                    }
                    damage(disc, owner, e, disc.stats().damage() * 0.6);
                    Vector away = e.getLocation().toVector().subtract(at.toVector());
                    if (away.lengthSquared() > 0.01) {
                        e.setVelocity(e.getVelocity().add(away.normalize().multiply(0.8).setY(0.4)));
                    }
                }
                world.spawnParticle(Particle.EXPLOSION, at, 3, 0.5, 0.5, 0.5, 0);
                world.playSound(at, Sound.ENTITY_GENERIC_EXPLODE, SoundCategory.PLAYERS, 1f, 1.2f);
            }
            case OTHERSIDE -> {
                if (disc.plugin().config().blinkEnabled()) {
                    Location safe = safeSpot(at, disc.velocity());
                    if (safe != null) {
                        world.spawnParticle(Particle.PORTAL, safe, 60, 0.5, 1, 0.5, 0.5);
                        world.playSound(safe, Sound.ENTITY_ENDERMAN_TELEPORT, SoundCategory.PLAYERS, 1f, 1f);
                        if (owner != null) {
                            world.spawnParticle(Particle.REVERSE_PORTAL, owner.getLocation().add(0, 1, 0), 40, 0.4, 0.8, 0.4, 0.05);
                        }
                        disc.blinkOwnerTo(safe);
                    }
                }
            }
            case CREATOR_MUSIC_BOX -> {
                for (Player p : world.getNearbyPlayers(at, 4)) {
                    if (!DiscProjectile.isTargetablePlayer(p) && !p.getUniqueId().equals(disc.ownerId())) {
                        continue;
                    }
                    heal(p, 4);
                    effect(p, PotionEffectType.REGENERATION, 100, 0);
                    world.spawnParticle(Particle.HEART, p.getLocation().add(0, 2, 0), 4, 0.3, 0.3, 0.3, 0);
                }
                if (owner != null && owner.getWorld().equals(world) && owner.getLocation().distanceSquared(at) > 16) {
                    heal(owner, 2); // the thrower always gets a little back
                }
                world.spawnParticle(Particle.NOTE, at.clone().add(0, 0.5, 0), 15, 1.5, 0.6, 1.5, 0);
                world.playSound(at, Sound.BLOCK_AMETHYST_BLOCK_RESONATE, SoundCategory.PLAYERS, 1f, 1.2f);
            }
            case PRECIPICE -> {
                for (LivingEntity e : world.getNearbyLivingEntities(at, 4)) {
                    if (!disc.canHit(owner, e) && e != directTarget) {
                        continue;
                    }
                    Vector away = e.getLocation().toVector().subtract(at.toVector()).setY(0);
                    if (away.lengthSquared() < 0.01) {
                        away = disc.velocity().setY(0);
                    }
                    double strength = disc.stats().knockback();
                    e.setVelocity(away.normalize().multiply(strength).setY(0.6 + strength * 0.2));
                }
                world.spawnParticle(Particle.GUST_EMITTER_SMALL, at, 1, 0, 0, 0, 0);
                world.playSound(at, Sound.ENTITY_WIND_CHARGE_WIND_BURST, SoundCategory.PLAYERS, 1f, 1f);
            }
            default -> {
            }
        }
    }

    // ---------------------------------------------------------------- helpers

    private static void damage(DiscProjectile disc, Player owner, LivingEntity e, double amount) {
        if (amount <= 0) {
            return;
        }
        org.bukkit.damage.DamageSource.Builder source = org.bukkit.damage.DamageSource
                .builder(org.bukkit.damage.DamageType.THROWN)
                .withDirectEntity(disc.displayEntity());
        if (owner != null) {
            source.withCausingEntity(owner);
        }
        e.damage(amount, source.build());
    }

    private static void effect(LivingEntity e, PotionEffectType type, int ticks, int amplifier) {
        e.addPotionEffect(new PotionEffect(type, ticks, amplifier, false, true, true));
    }

    private static void heal(LivingEntity e, double amount) {
        AttributeInstance max = e.getAttribute(Attribute.MAX_HEALTH);
        double cap = max == null ? 20 : max.getValue();
        e.setHealth(Math.min(cap, e.getHealth() + amount));
    }

    /** A spot near the impact where a player fits (two passable blocks over a floor), or null. */
    private static Location safeSpot(Location impact, Vector travel) {
        Vector back = travel.clone();
        if (back.lengthSquared() > 0) {
            back.normalize().multiply(-0.6);
        }
        Location base = impact.clone().add(back);
        for (int dy : new int[]{0, -1, 1, -2}) {
            Block feet = base.clone().add(0, dy, 0).getBlock();
            Block head = feet.getRelative(0, 1, 0);
            if (feet.isPassable() && head.isPassable() && !feet.isLiquid()) {
                Location spot = feet.getLocation().add(0.5, 0, 0.5);
                // Drop to the floor if the spot is in the air (at most 3 blocks, no long falls).
                for (int i = 0; i < 3 && spot.clone().subtract(0, 1, 0).getBlock().isPassable(); i++) {
                    spot.subtract(0, 1, 0);
                }
                return spot;
            }
        }
        return null;
    }
}
