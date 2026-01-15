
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
};

/**
 * Generiert eine Liste von 100 Levels mit steigendem Schwierigkeitsgrad.
 * Die Level sind in Schwierigkeitsstufen (Tiers) unterteilt.
 */
const generate100Levels = (): LevelConfig[] => {
  const levels: LevelConfig[] = [];

  for (let i = 1; i <= 100; i++) {
    let gridSize = 8;
    let enemyTypes: PieceType[] = [PieceType.PAWN];
    
    // Grid-Größen Progression
    if (i > 15) gridSize = 10;
    if (i > 40) gridSize = 12;
    if (i > 70) gridSize = 14;
    if (i > 90) gridSize = 16;

    // Gegner-Freischaltung
    if (i >= 5) enemyTypes.push(PieceType.ROOK);
    if (i >= 15) enemyTypes.push(PieceType.BISHOP);
    if (i >= 30) enemyTypes.push(PieceType.KNIGHT);
    if (i >= 50) enemyTypes.push(PieceType.KING);
    if (i >= 75) enemyTypes.push(PieceType.QUEEN);

    // Spezial-Eigenschaften für Boss-Levels (alle 10 Level)
    const isBossLevel = i % 10 === 0;
    
    levels.push({
      level: i,
      gridSize: gridSize,
      // Fallenanzahl steigt linear, bei Boss-Levels +20%
      trapCount: Math.floor((2 + i * 0.6) * (isBossLevel ? 1.3 : 1.0)),
      // Maueranzahl: Startet bei 4 und wächst moderat
      wallCount: 4 + Math.floor(i * 0.5),
      // Münzen bleiben relativ stabil für Scoring
      coinCount: 3 + Math.floor(i / 15),
      enemyTypes: enemyTypes,
      // Gegneranzahl steigt alle 4 Level
      enemyCount: Math.min(1 + Math.floor(i / 4), isBossLevel ? 15 : 12),
    });
  }

  return levels;
};

export const LEVEL_DATA = generate100Levels();

/**
 * Holt die Konfiguration für ein spezifisches Level.
 * Falls Level > 100, wird die Schwierigkeit des 100er Levels als Basis genommen
 * und mit einem Faktor weiter skalierte.
 */
export const getLevelConfig = (level: number): LevelConfig => {
  const index = level - 1;
  
  if (index < LEVEL_DATA.length) {
    return LEVEL_DATA[index];
  }

  // Fallback für Endless-Modus über Level 100 hinaus
  const base = LEVEL_DATA[LEVEL_DATA.length - 1];
  return {
    ...base,
    level: level,
    trapCount: base.trapCount + Math.floor((level - 100) * 0.8),
    wallCount: base.wallCount + Math.floor((level - 100) * 0.5),
    enemyCount: Math.min(base.enemyCount + Math.floor((level - 100) / 10), 20)
  };
};
