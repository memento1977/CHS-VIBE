
import { PieceType, Direction } from './types';

export const BASE_GRID_SIZE = 8;
export const INITIAL_LIVES = 3;
export const TICK_RATE_MS = 100; // 10 ticks per second
export const TRAP_CYCLE_MS = 10000; // 10 seconds total cycle
export const TRAP_VISIBLE_MS = 2000; // 2 seconds visible
export const RESET_DELAY_MS = 1000;

// Movement Contingents
export const INITIAL_CONTINGENTS = {
  ortho: 25,
  diag: 20,
  knight: 10
};
export const MAX_CONTINGENT = 50;
export const FUEL_RECHARGE_AMOUNT = 10;

// Player speed: 10 ticks = 1 second
export const PLAYER_SPEED = 10; 

// Piece speeds: Lower number = faster (ticks between moves). 
// 10 ticks is exactly 1 second.
export const PIECE_SPEEDS: Record<PieceType, number> = {
  [PieceType.QUEEN]: 10,   // Fast (1.0s) - Capped to 1s/move as per requirement
  [PieceType.BISHOP]: 12,  // 1.2s
  [PieceType.ROOK]: 12,    // 1.2s
  [PieceType.KNIGHT]: 15,  // 1.5s
  [PieceType.KING]: 15,    // 1.5s
  [PieceType.PAWN]: 20     // 2.0s
};

export const COLORS = {
  BOARD_LIGHT: 'bg-amber-100',
  BOARD_DARK: 'bg-amber-800',
  PLAYER: 'bg-blue-500',
  EXIT: 'bg-green-500',
  START: 'bg-slate-400',
  TRAP: 'bg-red-600',
  COIN: 'bg-yellow-400',
  EXTRA_LIFE: 'bg-pink-500',
  ENEMY: 'bg-purple-600',
  FUEL_ORTHO: 'bg-emerald-500',
  FUEL_DIAG: 'bg-sky-500',
  FUEL_KNIGHT: 'bg-indigo-500',
  WALL: 'bg-slate-700',
  SLOW_MO: 'bg-violet-400'
};

export const PIECE_SYMBOLS_BLACK: Record<PieceType, string> = {
  [PieceType.ROOK]: '♜',
  [PieceType.BISHOP]: '♝',
  [PieceType.QUEEN]: '♛',
  [PieceType.KNIGHT]: '♞',
  [PieceType.KING]: '♚',
  [PieceType.PAWN]: '♟'
};

export const PIECE_SYMBOLS_WHITE: Record<PieceType, string> = {
  [PieceType.ROOK]: '♖',
  [PieceType.BISHOP]: '♗',
  [PieceType.QUEEN]: '♕',
  [PieceType.KNIGHT]: '♘',
  [PieceType.KING]: '♔',
  [PieceType.PAWN]: '♙'
};

export const DIRECTION_ARROWS: Record<Direction, string> = {
  [Direction.N]: '↑',
  [Direction.S]: '↓',
  [Direction.E]: '→',
  [Direction.W]: '←',
  [Direction.NE]: '↗',
  [Direction.NW]: '↖',
  [Direction.SE]: '↘',
  [Direction.SW]: '↙'
};
