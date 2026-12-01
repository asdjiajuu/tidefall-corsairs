// Tidefall Corsairs — tuning constants.
// Plain classic script: attaches to window.TidefallConfig in the browser,
// and to module.exports in Node (for the logic tests).
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.TidefallConfig = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  return {
    WORLD_W: 2600,
    WORLD_H: 1900,
    VIEW_W: 960,
    VIEW_H: 600,

    // Player sloop.
    PLAYER_RADIUS: 22,
    PLAYER_MAX_HULL: 100,
    PLAYER_LIVES: 3,
    PLAYER_THRUST: 240,      // px/s^2 forward
    PLAYER_REVERSE: 110,     // px/s^2 backward
    PLAYER_TURN: 2.6,        // rad/s
    PLAYER_DRAG: 1.1,        // 1/s velocity damping (glides to a stop in ~3s)
    PLAYER_MAX_SPEED: 265,
    FIRE_COOLDOWN: 0.55,     // s between volleys
    CANNONBALL_SPEED: 520,
    CANNONBALL_LIFE: 1.1,    // s
    CANNONBALL_DAMAGE: 12,
    CANNON_SPREAD: 0.16,     // rad between balls in a volley
    INVULN_AFTER_HIT: 0.9,   // s of mercy after taking a hit
    RESPAWN_INVULN: 2.0,

    // Enemies.
    SLOOP_RADIUS: 20,
    SLOOP_HULL: 30,
    SLOOP_SPEED: 150,
    SLOOP_FIRE_RANGE: 340,
    SLOOP_FIRE_COOLDOWN: 2.4,
    SLOOP_SCORE: 100,
    GALLEON_RADIUS: 34,
    GALLEON_HULL: 90,
    GALLEON_SPEED: 95,
    GALLEON_FIRE_RANGE: 380,
    GALLEON_FIRE_COOLDOWN: 3.0,
    GALLEON_SCORE: 250,
    ENEMY_CANNON_DAMAGE: 8,
    ENEMY_TURN: 2.0,

    // Waves: a wave ends when every spawned enemy is sunk; every 400
    // score the wave number rises and the next wave is bigger.
    WAVE_SCORE_STEP: 400,
    WAVE_BASE_SLOOPS: 3,
    WAVE_SLOOPS_PER_WAVE: 1,
    WAVE_GALLEONS_FROM: 3,
    WAVE_GALLEONS_PER_WAVE: 1,
    WAVE_MAX_ALIVE: 6,
    SPAWN_INTERVAL: 1.6,     // s between spawns while a wave is filling
    SPAWN_MARGIN: 120,       // px from the view edge, off-screen

    // Pickups.
    COIN_VALUE: 10,
    COIN_MAGNET: 130,        // px: coins drift to the player inside this
    COIN_COLLECT: 34,
    CHEST_VALUE: 50,
    CHEST_DROP_CHANCE: 0.22, // chance a sunk enemy drops a chest
    TREASURE_VALUE: 150,     // buried treasure on an island beach
    TREASURE_RADIUS: 90,     // px from an island centre to dig it up
    COMBO_WINDOW: 4.0,       // s to keep the combo alive
    COMBO_MAX: 5,

    // Obstacles.
    ROCK_COUNT: 7,
    ROCK_RADIUS_MIN: 26,
    ROCK_RADIUS_MAX: 48,
    ROCK_DAMAGE: 14,
    ROCK_HIT_COOLDOWN: 1.0,
    ISLAND_COUNT: 3,
    ISLAND_RADIUS_MIN: 110,
    ISLAND_RADIUS_MAX: 170,

    // Storm cells.
    STORM_COUNT: 2,
    STORM_RADIUS: 130,
    STORM_SPEED: 26,
    STORM_WARN: 1.2,         // s of telegraph before a strike
    STORM_STRIKE_EVERY: 2.6, // s between strikes while a ship is inside
    STORM_DAMAGE: 10,

    // Shop (between waves).
    SHOP_SAIL_COST: 30,      // x sail level
    SHOP_SAIL_BONUS: 0.12,   // +12% max speed per level
    SHOP_SAIL_MAX: 3,
    SHOP_CANNON_COST: 50,
    SHOP_CANNON_MAX_BALLS: 5,
    SHOP_HULL_COST: 40,
    SHOP_HULL_BONUS: 25,     // +max hull
    SHOP_HULL_REPAIR: 50,    // and repair this much

    // Particles / juice.
    SPLASH_PARTICLES: 14,
    SHAKE_ON_HIT: 7,
    SHAKE_ON_SINK: 12,
  };
});
