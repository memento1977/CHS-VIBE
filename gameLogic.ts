
import { Position, PieceType, Entity } from './types';
import { getManhattanDistance, isSamePos } from './utils';

export class ChessAI {
  static getNextMove(
    type: PieceType, 
    current: Position, 
    target: Position, 
    gridSize: number, 
    isHunting: boolean,
    forbidden: Position[] = []
  ): Position {
    if (!isHunting) {
      return this.getRandomMove(type, current, gridSize, forbidden);
    }
    return this.getChasingMove(type, current, target, gridSize, forbidden);
  }

  private static getRandomMove(type: PieceType, current: Position, gridSize: number, forbidden: Position[]): Position {
    const moves = this.getLegalMoves(type, current, gridSize, forbidden);
    if (moves.length === 0) return current;
    return moves[Math.floor(Math.random() * moves.length)];
  }

  private static getChasingMove(type: PieceType, current: Position, target: Position, gridSize: number, forbidden: Position[]): Position {
    const moves = this.getLegalMoves(type, current, gridSize, forbidden);
    if (moves.length === 0) return current;
    
    let bestMove = current;
    let minDistance = getManhattanDistance(current, target);
    
    for (const move of moves) {
      const dist = getManhattanDistance(move, target);
      if (dist < minDistance) {
        minDistance = dist;
        bestMove = move;
      }
    }
    return bestMove;
  }

  static getLegalMoves(type: PieceType, pos: Position, size: number, forbidden: Position[] = []): Position[] {
    const moves: Position[] = [];
    
    const isForbidden = (p: Position) => forbidden.some(f => isSamePos(f, p));

    switch (type) {
      case PieceType.ROOK:
        for (let i = 0; i < size; i++) {
          if (i !== pos.x) moves.push({ x: i, y: pos.y });
          if (i !== pos.y) moves.push({ x: pos.x, y: i });
        }
        break;
      case PieceType.BISHOP:
        for (let i = 1; i < size; i++) {
          if (pos.x + i < size && pos.y + i < size) moves.push({ x: pos.x + i, y: pos.y + i });
          if (pos.x - i >= 0 && pos.y - i >= 0) moves.push({ x: pos.x - i, y: pos.y - i });
          if (pos.x + i < size && pos.y - i >= 0) moves.push({ x: pos.x + i, y: pos.y - i });
          if (pos.x - i >= 0 && pos.y + i < size) moves.push({ x: pos.x - i, y: pos.y + i });
        }
        break;
      case PieceType.QUEEN:
        moves.push(...this.getLegalMoves(PieceType.ROOK, pos, size));
        moves.push(...this.getLegalMoves(PieceType.BISHOP, pos, size));
        break;
      case PieceType.KNIGHT:
        const knightOffsets = [
          {dx: 2, dy: 1}, {dx: 2, dy: -1}, {dx: -2, dy: 1}, {dx: -2, dy: -1},
          {dx: 1, dy: 2}, {dx: 1, dy: -2}, {dx: -1, dy: 2}, {dx: -1, dy: -2}
        ];
        for (const o of knightOffsets) {
          const nx = pos.x + o.dx;
          const ny = pos.y + o.dy;
          if (nx >= 0 && nx < size && ny >= 0 && ny < size) moves.push({ x: nx, y: ny });
        }
        break;
      case PieceType.KING:
        for (let dx = -1; dx <= 1; dx++) {
          for (let dy = -1; dy <= 1; dy++) {
            if (dx === 0 && dy === 0) continue;
            const nx = pos.x + dx;
            const ny = pos.y + dy;
            if (nx >= 0 && nx < size && ny >= 0 && ny < size) moves.push({ x: nx, y: ny });
          }
        }
        break;
      case PieceType.PAWN:
        const ny = pos.y + 1; 
        if (ny < size) moves.push({ x: pos.x, y: ny });
        break;
    }
    return moves.filter(m => !isForbidden(m));
  }

  static checkVision(type: PieceType, pos: Position, target: Position, size: number): boolean {
    const dx = Math.abs(pos.x - target.x);
    const dy = Math.abs(pos.y - target.y);

    switch (type) {
      case PieceType.ROOK: return dx === 0 || dy === 0;
      case PieceType.BISHOP: return dx === dy;
      case PieceType.QUEEN: return dx === 0 || dy === 0 || dx === dy;
      case PieceType.KNIGHT: return getManhattanDistance(pos, target) <= 3;
      case PieceType.KING: return dx <= 1 && dy <= 1;
      case PieceType.PAWN: return dy === 1 && dx <= 1;
      default: return false;
    }
  }
}
