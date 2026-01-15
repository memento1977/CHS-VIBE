
import { Position } from './types';

export const getManhattanDistance = (p1: Position, p2: Position): number => {
  return Math.abs(p1.x - p2.x) + Math.abs(p1.y - p2.y);
};

export const getRandomBorderPosition = (gridSize: number): Position => {
  const side = Math.floor(Math.random() * 4);
  const offset = Math.floor(Math.random() * gridSize);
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
