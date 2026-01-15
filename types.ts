
export type Position = {
  x: number;
  y: number;
};

export enum PieceType {
  ROOK = 'ROOK',
  BISHOP = 'BISHOP',
  QUEEN = 'QUEEN',
  KNIGHT = 'KNIGHT',
  KING = 'KING',
  PAWN = 'PAWN'
}

export type Entity = {
  id: string;
  type: 'PLAYER' | 'ENEMY' | 'TRAP' | 'COIN' | 'EXTRA_LIFE' | 'EXIT' | 'START';
  pos: Position;
  subType?: PieceType;
  speed?: number;
  lastMoveTick?: number;
};

export enum GameStatus {
  PLAYING = 'PLAYING',
  LEVEL_UP = 'LEVEL_UP',
  GAME_OVER = 'GAME_OVER',
  RESETTING = 'RESETTING'
}
