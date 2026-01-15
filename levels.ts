
import { PieceType, Position } from './types';

export type LevelConfig = {
  level: number;
  gridSize: number;
  trapCount: number;
  coinCount: number;
  enemyTypes: PieceType[];
  enemyCount: number;
  fixedStart?: Position;
  fixedExit?: Position;
};

/**
 * Generates or retrieves a specific configuration for a level.
 * This allows us to scale the difficulty predictably from Level 1 to 500.
 */
export const getLevelConfig = (level: number): LevelConfig => {
  // Define progression rules
  const gridSize = 8 + Math.floor((level - 1) / 10) * 2; // Increase size every 10 levels
  const trapCount = 2 + Math.floor(level * 0.8);
  const coinCount = 3 + Math.floor(level / 5);
  
  // Logic for which enemies appear at which levels
  const enemyTypes: PieceType[] = [PieceType.PAWN];
  if (level >= 3) enemyTypes.push(PieceType.ROOK);
  if (level >= 7) enemyTypes.push(PieceType.BISHOP);
  if (level >= 12) enemyTypes.push(PieceType.KNIGHT);
  if (level >= 18) enemyTypes.push(PieceType.KING);
  if (level >= 25) enemyTypes.push(PieceType.QUEEN);
  
  const enemyCount = Math.min(1 + Math.floor(level / 4), 12);

  // Manual Overrides for specific "Boss" or "Tutorial" levels
  if (level === 1) {
    return {
      level: 1,
      gridSize: 8,
      trapCount: 3,
      coinCount: 3,
      enemyTypes: [PieceType.PAWN],
      enemyCount: 1,
    };
  }

  if (level === 10) {
    return {
      level: 10,
      gridSize: 10,
      trapCount: 15,
      coinCount: 5,
      enemyTypes: [PieceType.ROOK, PieceType.PAWN],
      enemyCount: 4,
    };
  }

  // Default scaled config
  return {
    level,
    gridSize,
    trapCount,
    coinCount,
    enemyTypes,
    enemyCount
  };
};
