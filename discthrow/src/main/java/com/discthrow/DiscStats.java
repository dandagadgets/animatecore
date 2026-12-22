package com.discthrow;

/** Stats for one disc after config overrides. Speed is blocks per tick, range in blocks. */
public record DiscStats(boolean enabled, double damage, double speed, double range, int cooldownTicks, double knockback) {
}
