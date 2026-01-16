
import type { Position } from './types';

export const getManhattanDistance = (p1: Position, p2: Position): number => {
  return Math.abs(p1.x - p2.x) + Math.abs(p1.y - p2.y);
};

export const getRandomBorderPosition = (gridSize: number, random: () => number): Position => {
  const side = Math.floor(random() * 4);
  const offset = Math.floor(random() * gridSize);
  switch (side) {
    case 0: return { x: offset, y: 0 }; // Top
    case 1: return { x: gridSize - 1, y: offset }; // Right
    case 2: return { x: offset, y: gridSize - 1 }; // Bottom
    case 3: return { x: 0, y: offset }; // Left
    default: return { x: 0, y: 0 };
  }
};

export const isSamePos = (p1: Position, p2: Position): boolean => {
  return p1.x === p2.x && p1.y === p2.y;
};

export const getInBounds = (p: Position, size: number): Position => {
  return {
    x: Math.max(0, Math.min(size - 1, p.x)),
    y: Math.max(0, Math.min(size - 1, p.y))
  };
};

export const generateID = () => Math.random().toString(36).substr(2, 9);

/**
 * A simple seeded random number generator (LCG).
 * Ensures that for a given seed (level number), the "random" values are always identical.
 */
export class SeededRandom {
  private seed: number;
  constructor(seed: number) {
    this.seed = seed;
  }
  // Returns a value between 0 and 1
  next(): number {
    this.seed = (this.seed * 1664525 + 1013904223) % 4294967296;
    return this.seed / 4294967296;
  }
  
  nextInt(min: number, max: number): number {
    return Math.floor(this.next() * (max - min + 1)) + min;
  }
  
  pick<T>(array: T[]): T {
    return array[Math.floor(this.next() * array.length)];
  }
}
