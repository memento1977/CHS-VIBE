
export type Position = {
  x: number;
  y: number;
};

export enum Direction {
  N = 'N',
  S = 'S',
  E = 'E',
  W = 'W',
  NE = 'NE',
  NW = 'NW',
  SE = 'SE',
  SW = 'SW'
}

export enum PieceType {
  ROOK = 'ROOK',
  BISHOP = 'BISHOP',
  QUEEN = 'QUEEN',
  KNIGHT = 'KNIGHT',
  KING = 'KING',
  PAWN = 'PAWN'
}

export type EntityColor = 'WHITE' | 'BLACK';

export type Entity = {
  id: string;
  type: 'PLAYER' | 'ENEMY' | 'TRAP' | 'COIN' | 'EXTRA_LIFE' | 'EXIT' | 'START' | 'FUEL_ORTHO' | 'FUEL_DIAG' | 'FUEL_KNIGHT' | 'WALL' | 'SLOW_MO';
  pos: Position;
  subType?: PieceType;
  color?: EntityColor;
  orientation?: Direction;
  speed?: number;
  lastMoveTick?: number;
  radius?: number; // For Traps (1-3)
  canSeePlayer?: boolean; // New property for chase feedback
};

export type Explosion = {
  id: string;
  pos: Position;
  radius: number;
  tickCreated: number;
};

export enum GameStatus {
  INITIALIZING = 'INITIALIZING',
  PLAYING = 'PLAYING',
  LEVEL_UP = 'LEVEL_UP',
  DYING = 'DYING',
  GAME_OVER = 'GAME_OVER',
  RESETTING = 'RESETTING',
  SHOP = 'SHOP'
}

export type Contingents = {
  ortho: number;
  diag: number;
  knight: number;
};
