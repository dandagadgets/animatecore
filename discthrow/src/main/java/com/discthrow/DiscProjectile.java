package com.discthrow;

import org.bukkit.FluidCollisionMode;
import org.bukkit.GameMode;
import org.bukkit.Location;
import org.bukkit.Particle;
import org.bukkit.Sound;
import org.bukkit.SoundCategory;
import org.bukkit.World;
import org.bukkit.damage.DamageSource;
import org.bukkit.damage.DamageType;
import org.bukkit.entity.ArmorStand;
import org.bukkit.entity.Display;
import org.bukkit.entity.Entity;
import org.bukkit.entity.ItemDisplay;
import org.bukkit.entity.LivingEntity;
import org.bukkit.entity.Player;
import org.bukkit.entity.Tameable;
import org.bukkit.inventory.ItemStack;
import org.bukkit.inventory.PlayerInventory;
import org.bukkit.util.RayTraceResult;
import org.bukkit.util.Transformation;
import org.bukkit.util.Vector;
import org.joml.AxisAngle4f;
import org.joml.Quaternionf;
import org.joml.Vector3f;

import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * A thrown disc. It is drawn with an ItemDisplay (so the resource pack texture shows while it
 * spins), moved by hand every tick, flies out to its range or until it hits something, then
 * flies back to the thrower like a boomerang and goes back into their inventory.
 */
public final class DiscProjectile {

    enum State { OUTBOUND, RETURNING, DONE }

    private static final double HIT_RADIUS = 0.4;

    private final DiscThrowPlugin plugin;
    private final UUID ownerId;
    private final DiscPower power;
    private final DiscStats stats;
    private final ItemStack item;     // null for Triple's extra discs, which vanish instead of returning
    private final int homeSlot;
    private final Set<UUID> hit = new HashSet<>();

    private ItemDisplay display;
    private Location pos;
    private Vector velocity;
    private double traveled;
    private State state = State.OUTBOUND;
    private int ticks;
    private int bounces;
    private float spin;

    DiscProjectile(DiscThrowPlugin plugin, Player owner, DiscPower power, DiscStats stats,
                   ItemStack item, int homeSlot, Location start, Vector direction) {
        this.plugin = plugin;
        this.ownerId = owner.getUniqueId();
        this.power = power;
        this.stats = stats;
        this.item = item;
        this.homeSlot = homeSlot;
        this.pos = start.clone();
        this.velocity = direction.clone().normalize().multiply(stats.speed());
        spawnDisplay(item != null ? item : new ItemStack(power.material()));
    }

    private void spawnDisplay(ItemStack shown) {
        Location at = pos.clone();
        at.setPitch(0);
        display = pos.getWorld().spawn(at, ItemDisplay.class, d -> {
            d.setItemStack(shown.clone());
            d.setPersistent(false);
            d.setBillboard(Display.Billboard.FIXED);
            d.setItemDisplayTransform(ItemDisplay.ItemDisplayTransform.NONE);
            d.setTeleportDuration(1);
            d.setBrightness(new Display.Brightness(15, 15));
            // Lay the disc flat like a frisbee; spinning is done by turning the entity's yaw.
            d.setTransformation(new Transformation(
                    new Vector3f(0, 0, 0),
                    new Quaternionf(new AxisAngle4f((float) Math.toRadians(-90), 1, 0, 0)),
                    new Vector3f(0.85f, 0.85f, 0.85f),
                    new Quaternionf()));
        });
    }

    public DiscPower power() { return power; }
    public DiscStats stats() { return stats; }
    public UUID ownerId() { return ownerId; }
    public Player owner() { return plugin.getServer().getPlayer(ownerId); }
    public Location position() { return pos.clone(); }
    public Vector velocity() { return velocity.clone(); }
    public double traveled() { return traveled; }
    public boolean isPhantom() { return item == null; }
    public DiscThrowPlugin plugin() { return plugin; }
    Entity displayEntity() { return display; }

    /** Runs once a tick. Returns false once the projectile is finished. */
    boolean tick() {
        if (state == State.DONE) {
            return false;
        }
        ticks++;
        Player owner = owner();
        if (display == null || !display.isValid()) {
            // Display removed by something else (chunk unload, /kill): give the disc back.
            finishReturn(owner);
            return false;
        }
        if (ticks > plugin.config().maxFlightTicks()) {
            dropHere();
            return false;
        }
        if (state == State.OUTBOUND) {
            tickOutbound(owner);
        } else {
            tickReturning(owner);
        }
        if (state == State.DONE) {
            return false;
        }
        spin += 40f;
        Location view = pos.clone();
        view.setYaw(spin % 360f);
        view.setPitch(0);
        display.teleport(view);
        PowerEffects.trail(this, pos);
        return true;
    }

    private void tickOutbound(Player owner) {
        World world = pos.getWorld();
        double step = velocity.length();
        Vector dir = velocity.clone().normalize();
        Location next = pos.clone().add(velocity);
        if (!world.isChunkLoaded(next.getBlockX() >> 4, next.getBlockZ() >> 4)) {
            startReturn();
            return;
        }

        RayTraceResult blockHit = world.rayTraceBlocks(pos, dir, step, FluidCollisionMode.NEVER, true);
        double blockDist = blockHit == null ? Double.MAX_VALUE : blockHit.getHitPosition().distance(pos.toVector());

        // Entity hits along this tick's path, nearest first. Sonic keeps going through all of them.
        boolean pierce = power == DiscPower.FIVE;
        for (int guard = 0; guard < 12; guard++) {
            RayTraceResult entityHit = world.rayTraceEntities(pos, dir, step, HIT_RADIUS, e -> canHit(owner, e));
            if (entityHit == null || !(entityHit.getHitEntity() instanceof LivingEntity target)) {
                break;
            }
            Vector hitPoint = entityHit.getHitPosition();
            double entityDist = hitPoint.distance(pos.toVector());
            if (entityDist > blockDist) {
                break;
            }
            hitEntity(owner, target);
            if (state != State.OUTBOUND) {
                return; // returning or done (Blink, owner gone)
            }
            if (power == DiscPower.CAT && bounces < 3) {
                LivingEntity nextTarget = findBounceTarget(owner, target);
                if (nextTarget != null) {
                    bounces++;
                    pos = hitPoint.toLocation(world);
                    Vector aim = nextTarget.getLocation().add(0, nextTarget.getHeight() * 0.5, 0).toVector().subtract(pos.toVector());
                    velocity = aim.normalize().multiply(stats.speed());
                    traveled = Math.max(0, traveled - 6); // a bounce earns some extra distance
                    world.playSound(pos, Sound.BLOCK_NOTE_BLOCK_PLING, SoundCategory.PLAYERS, 0.8f, 1.6f + bounces * 0.15f);
                    return;
                }
            }
            if (!pierce) {
                PowerEffects.onImpact(this, hitPoint.toLocation(world), target);
                if (state == State.OUTBOUND) {
                    pos = hitPoint.toLocation(world);
                    startReturn();
                }
                return;
            }
        }

        if (blockHit != null) {
            Location impact = blockHit.getHitPosition().toLocation(world).subtract(dir.clone().multiply(0.3));
            pos = impact;
            world.playSound(impact, Sound.BLOCK_NOTE_BLOCK_BASEDRUM, SoundCategory.PLAYERS, 0.7f, 1.4f);
            PowerEffects.onImpact(this, impact, null);
            if (state == State.OUTBOUND) {
                startReturn();
            }
            return;
        }

        pos = next;
        traveled += step;
        if (traveled >= stats.range()) {
            startReturn();
        }
    }

    private void tickReturning(Player owner) {
        if (isPhantom()) {
            vanish();
            return;
        }
        if (owner == null || !owner.isOnline() || owner.isDead() || !owner.getWorld().equals(pos.getWorld())) {
            dropHere();
            return;
        }
        Location target = owner.getLocation().add(0, 1.1, 0);
        Vector toOwner = target.toVector().subtract(pos.toVector());
        double dist = toOwner.length();
        // Speeds up the longer it has been coming back, so it always catches a running player.
        double speed = plugin.config().returnSpeed() + Math.min(1.5, ticks * 0.01);
        if (dist <= Math.max(1.4, speed)) {
            finishReturn(owner);
            return;
        }
        // Flies through walls on the way back so it can never get stuck.
        velocity = toOwner.normalize().multiply(speed);
        pos.add(velocity);
    }

    void startReturn() {
        if (state == State.OUTBOUND) {
            state = State.RETURNING;
        }
    }

    private void hitEntity(Player owner, LivingEntity target) {
        hit.add(target.getUniqueId());
        double damage = stats.damage();
        if (power == DiscPower.FAR) {
            damage += traveled / 6.0;
        }
        damage += PowerEffects.bonusDamage(this, target);
        Vector push = velocity.clone().normalize().multiply(stats.knockback()).setY(stats.knockback() > 0 ? 0.25 : 0);

        if (damage > 0) {
            DamageSource.Builder source = DamageSource.builder(DamageType.THROWN).withDirectEntity(display);
            if (owner != null) {
                source.withCausingEntity(owner);
            }
            target.setNoDamageTicks(0);
            target.damage(damage, source.build());
        }
        if (stats.knockback() > 0 && target.isValid()) {
            target.setVelocity(target.getVelocity().add(push));
        }
        World world = target.getWorld();
        world.playSound(target.getLocation(), Sound.ENTITY_PLAYER_ATTACK_CRIT, SoundCategory.PLAYERS, 0.8f, 1.2f);
        world.spawnParticle(Particle.CRIT, target.getLocation().add(0, target.getHeight() * 0.6, 0), 10, 0.25, 0.25, 0.25, 0.2);
        PowerEffects.onHit(this, target, damage);
    }

    private LivingEntity findBounceTarget(Player owner, LivingEntity from) {
        LivingEntity best = null;
        double bestDist = Double.MAX_VALUE;
        for (LivingEntity e : from.getWorld().getNearbyLivingEntities(from.getLocation(), 10)) {
            if (!canHit(owner, e) || !from.hasLineOfSight(e)) {
                continue;
            }
            double d = e.getLocation().distanceSquared(from.getLocation());
            if (d < bestDist) {
                bestDist = d;
                best = e;
            }
        }
        return best;
    }

    /** Whether this disc may hit the entity: living, not the thrower, not already hit, PvP rules, pets. */
    boolean canHit(Player owner, Entity e) {
        if (!(e instanceof LivingEntity living) || e instanceof ArmorStand || e == display) {
            return false;
        }
        if (e.getUniqueId().equals(ownerId) || hit.contains(e.getUniqueId()) || living.isDead() || !living.isValid()) {
            return false;
        }
        return plugin.mayAffect(owner, living);
    }

    /** Teleports the thrower to the given spot (Blink). Ends the throw: the disc is handed straight back. */
    void blinkOwnerTo(Location spot) {
        Player owner = owner();
        if (owner == null) {
            return;
        }
        Location dest = spot.clone();
        dest.setYaw(owner.getLocation().getYaw());
        dest.setPitch(owner.getLocation().getPitch());
        owner.setFallDistance(0);
        owner.teleport(dest);
        finishReturn(owner);
    }

    /** Puts the disc back into the thrower's inventory (its old slot when free), or drops it. */
    void finishReturn(Player owner) {
        if (state == State.DONE) {
            return;
        }
        state = State.DONE;
        removeDisplay();
        if (item == null) {
            return;
        }
        if (owner == null || !owner.isOnline() || owner.isDead()) {
            dropAt(pos);
            return;
        }
        PlayerInventory inv = owner.getInventory();
        ItemStack inSlot = homeSlot >= 0 ? inv.getItem(homeSlot) : null;
        if (homeSlot >= 0 && (inSlot == null || inSlot.getType().isAir())) {
            inv.setItem(homeSlot, item);
        } else {
            Map<Integer, ItemStack> left = inv.addItem(item);
            left.values().forEach(rest -> owner.getWorld().dropItem(owner.getLocation(), rest));
        }
        owner.playSound(owner.getLocation(), Sound.ENTITY_ITEM_PICKUP, SoundCategory.PLAYERS, 0.6f, 1.6f);
    }

    /** Ends the throw where the disc is now, dropping it as an item. */
    void dropHere() {
        if (state == State.DONE) {
            return;
        }
        state = State.DONE;
        removeDisplay();
        if (item != null) {
            dropAt(pos);
        }
    }

    private void vanish() {
        state = State.DONE;
        pos.getWorld().spawnParticle(Particle.CLOUD, pos, 4, 0.1, 0.1, 0.1, 0.02);
        removeDisplay();
    }

    private void dropAt(Location at) {
        if (at.getWorld() != null) {
            at.getWorld().dropItemNaturally(at, item);
        }
    }

    private void removeDisplay() {
        if (display != null && display.isValid()) {
            display.remove();
        }
    }

    static boolean isTargetablePlayer(Player p) {
        return p.getGameMode() != GameMode.CREATIVE && p.getGameMode() != GameMode.SPECTATOR;
    }

    static boolean isOwnPet(Player owner, LivingEntity e) {
        return owner != null && e instanceof Tameable t && t.isTamed() && owner.getUniqueId().equals(t.getOwnerUniqueId());
    }
}
