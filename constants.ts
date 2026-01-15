
import { PieceType, Direction } from './types';

export const BASE_GRID_SIZE = 8;
export const INITIAL_LIVES = 3;
export const TICK_RATE_MS = 100; // 10 ticks per second
export const TRAP_CYCLE_MS = 10000; // 10 seconds total cycle
export const TRAP_VISIBLE_MS = 2000; // 2 seconds visible
export const RESET_DELAY_MS = 1000;

export const PLAYER_SPEED = 4; // Moves every 4 ticks (slightly faster than Pawns)

export const PIECE_SPEEDS: Record<PieceType, number> = {
  [PieceType.QUEEN]: 7,
  [PieceType.BISHOP]: 7,
  [PieceType.ROOK]: 7,
  [PieceType.KNIGHT]: 5,
  [PieceType.KING]: 5,
  [PieceType.PAWN]: 5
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
  ENEMY: 'bg-purple-600'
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
