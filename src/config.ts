export const CHUNK_SIZE = 16;          // x and z
export const WORLD_HEIGHT = 128;       // y in [0, 127]
export const SEA_LEVEL = 48;
export const CHUNK_VOLUME = CHUNK_SIZE * CHUNK_SIZE * WORLD_HEIGHT; // 32768

export const DEFAULT_RENDER_DISTANCE = 6; // chunks (radius); settings range 2..12
export const GEN_BUDGET_MS = 6;           // per frame for terrain generation + lighting
export const MESH_BUDGET_MS = 6;          // per frame for meshing
export const MAX_GEN_PER_FRAME = 4;

export const PHYSICS_HZ = 60;             // fixed step
export const TICKS_PER_SECOND = 20;       // game logic tick (every 3rd physics step)

export const PLAYER_WIDTH = 0.6;
export const PLAYER_HEIGHT = 1.8;
export const PLAYER_EYE = 1.62;
export const PLAYER_SNEAK_HEIGHT = 1.5;   // eye drops to 1.32 while sneaking
export const GRAVITY = 32;                // blocks/s^2
export const JUMP_VELOCITY = 9.0;         // ~1.25 block jump
export const TERMINAL_VELOCITY = 60;
export const WALK_SPEED = 4.3;
export const SPRINT_SPEED = 5.6;
export const SNEAK_SPEED = 1.3;
export const FLY_SPEED = 10.9;
export const FLY_SPRINT_SPEED = 21.6;
export const SWIM_SPEED = 2.2;
export const REACH = 5;                   // blocks

export const DAY_LENGTH_SECONDS = 1200;   // full cycle, 20 minutes
export const MAX_HEALTH = 20;             // 10 hearts
export const MAX_HUNGER = 20;
export const MAX_AIR = 10;                // seconds of breath
export const AUTOSAVE_SECONDS = 30;
export const MAX_STACK = 64;
