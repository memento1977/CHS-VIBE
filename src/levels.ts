
import type { Position } from './types';
import { PieceType } from './types';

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
    if (i > 20) gridSize = 10;
    if (i > 40) gridSize = 12;
    if (i > 65) gridSize = 14;
    if (i > 90) gridSize = 16;

    // 2. Chess Piece Introduction (gradual learning curve)
    let enemyTypes: PieceType[] = [PieceType.PAWN];
    if (i >= 4) enemyTypes.push(PieceType.ROOK);
    if (i >= 12) enemyTypes.push(PieceType.BISHOP);
    if (i >= 25) enemyTypes.push(PieceType.KNIGHT);
    if (i >= 45) enemyTypes.push(PieceType.KING);
    if (i >= 70) enemyTypes.push(PieceType.QUEEN);

    // 3. Boss Levels (Every 10th level)
    const isBossLevel = i % 10 === 0;
    
    // 4. Enemy Count Progression
    let baseEnemyCount = Math.floor(i / 6) + 1;
    if (isBossLevel) baseEnemyCount += 2;
    // Cap enemies relative to grid space
    const maxEnemies = Math.floor((gridSize * gridSize) / 10);
    const enemyCount = Math.min(baseEnemyCount, maxEnemies);

    // 5. Item Unlocks
    // Slow Motion items are introduced from Level 2
    const hasSlowMo = i >= 2 && (i % 4 === 0 || isBossLevel || i < 8);

    // 6. Trap and Wall Scaling
    const trapCount = Math.floor(2 + (i * 0.4) + (isBossLevel ? 3 : 0));
    const wallCount = Math.floor(4 + (i * 0.3) + (gridSize > 10 ? 4 : 0));

    // 7. Coin Count
    const coinCount = Math.max(2, 7 - Math.floor(i / 15) + (isBossLevel ? 6 : 0));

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
    trapCount: base.trapCount + Math.floor((level - 100) * 0.5),
    wallCount: base.wallCount + Math.floor((level - 100) * 0.3),
    enemyCount: Math.min(base.enemyCount + Math.floor((level - 100) / 12), 35),
    hasSlowMo: level % 3 === 0
  };
};
