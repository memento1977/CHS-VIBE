
import { PieceType, Position } from './types';

export type LevelConfig = {
  level: number;
  gridSize: number;
  trapCount: number;
  coinCount: number;
  wallCount: number;
  enemyTypes: PieceType[];
  enemyCount: number;
  fixedStart?: Position;
  fixedExit?: Position;
  hasSlowMo?: boolean;
};

/**
 * Generates a structured list of 100 levels with increasing difficulty and gradual introduction of mechanics.
 */
const generate100Levels = (): LevelConfig[] => {
  const levels: LevelConfig[] = [];

  for (let i = 1; i <= 100; i++) {
    // 1. Grid Size Scaling
    let gridSize = 8;
    if (i > 15) gridSize = 10;
    if (i > 35) gridSize = 12;
    if (i > 60) gridSize = 14;
    if (i > 85) gridSize = 16;

    // 2. Chess Piece Introduction (The "Curriculum")
    let enemyTypes: PieceType[] = [PieceType.PAWN];
    if (i >= 5) enemyTypes.push(PieceType.ROOK);
    if (i >= 15) enemyTypes.push(PieceType.BISHOP);
    if (i >= 30) enemyTypes.push(PieceType.KNIGHT);
    if (i >= 50) enemyTypes.push(PieceType.KING);
    if (i >= 75) enemyTypes.push(PieceType.QUEEN);

    // 3. Boss Levels (Every 10th level, except if it's the very first level)
    const isBossLevel = i % 10 === 0;
    
    // 4. Enemy Count Progression
    // Starts at 1, goes up to 12-18 depending on grid size and boss status
    let baseEnemyCount = 1 + Math.floor(i / 5);
    if (isBossLevel) baseEnemyCount += 3;
    const maxEnemies = gridSize === 8 ? 8 : gridSize === 10 ? 12 : 20;
    const enemyCount = Math.min(baseEnemyCount, maxEnemies);

    // 5. Item Unlocks
    // Slow Motion items are introduced after level 10
    const hasSlowMo = i > 10 && (i % 3 === 0 || isBossLevel);

    // 6. Trap and Wall Scaling
    // Traps become more frequent and walls create more complex mazes
    const trapCount = Math.floor(2 + (i * 0.45) + (isBossLevel ? 4 : 0));
    const wallCount = Math.floor(3 + (i * 0.35) + (gridSize > 10 ? 5 : 0));

    // 7. Coin Count
    // More coins in earlier levels to help with shop, fewer as difficulty increases but with higher variance
    const coinCount = Math.max(2, 6 - Math.floor(i / 20) + (isBossLevel ? 5 : 0));

    levels.push({
      level: i,
      gridSize: gridSize,
      trapCount: trapCount,
      wallCount: wallCount,
      coinCount: coinCount,
      enemyTypes: enemyTypes,
      enemyCount: enemyCount,
      hasSlowMo: hasSlowMo
    });
  }

  return levels;
};

export const LEVEL_DATA = generate100Levels();

/**
 * Retrieves the configuration for a specific level.
 * Scaling for level > 100 follows the trend of the last defined level.
 */
export const getLevelConfig = (level: number): LevelConfig => {
  const index = level - 1;
  
  if (index < LEVEL_DATA.length) {
    return LEVEL_DATA[index];
  }

  // Endless Mode Scaling beyond Level 100
  const base = LEVEL_DATA[LEVEL_DATA.length - 1];
  return {
    ...base,
    level: level,
    gridSize: 16, // Max grid size
    trapCount: base.trapCount + Math.floor((level - 100) * 0.6),
    wallCount: base.wallCount + Math.floor((level - 100) * 0.4),
    enemyCount: Math.min(base.enemyCount + Math.floor((level - 100) / 10), 30),
    hasSlowMo: level % 2 === 0
  };
};
