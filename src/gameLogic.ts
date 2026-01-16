
import type { Position, Entity } from './types';
import { PieceType, Direction } from './types';
import { getManhattanDistance, isSamePos } from './utils';

export type AIResult = {
  pos: Position;
  orientation: Direction;
};

export class ChessAI {
  static getNextAction(
    enemy: Entity,
    target: Position,
    gridSize: number,
    forbidden: Position[] = []
  ): AIResult {
    const type = enemy.subType!;
    const currentPos = enemy.pos;
    const currentOrientation = enemy.orientation!;
    const canSeePlayer = enemy.canSeePlayer;

    // Specific Pawn Logic
    if (type === PieceType.PAWN) {
      const moveDir = enemy.color === 'WHITE' ? -1 : 1;
      const nextY = currentPos.y + moveDir;

      // Diagonal attack check (Priority if player is in range)
      const diagLeft = { x: currentPos.x - 1, y: nextY };
      const diagRight = { x: currentPos.x + 1, y: nextY };

      if (isSamePos(target, diagLeft)) return { pos: diagLeft, orientation: enemy.color === 'WHITE' ? Direction.NW : Direction.SW };
      if (isSamePos(target, diagRight)) return { pos: diagRight, orientation: enemy.color === 'WHITE' ? Direction.NE : Direction.SE };

      // Chase logic for Pawn if seen ahead
      if (canSeePlayer) {
        const forwardPos = { x: currentPos.x, y: nextY };
        if (isSamePos(target, forwardPos)) {
          return { pos: forwardPos, orientation: enemy.color === 'WHITE' ? Direction.N : Direction.S };
        }
      }

      // No longer staying still. Forward movement is mandatory for pawns.
      const forwardPos = { x: currentPos.x, y: nextY };
      const isOutOfBounds = forwardPos.y < 0 || forwardPos.y >= gridSize;
      const isBlocked = forbidden.some(f => isSamePos(f, forwardPos));

      if (!isOutOfBounds && !isBlocked) {
        return { pos: forwardPos, orientation: enemy.color === 'WHITE' ? Direction.N : Direction.S };
      }
      
      // If blocked or at edge, keep orientation but stay (pawn reached end or is obstructed)
      return { pos: currentPos, orientation: currentOrientation };
    }

    // General Logic for other pieces
    const legalMoves = this.getLegalMoves(enemy, gridSize, forbidden);

    if (canSeePlayer) {
      // RAGE-MODUS: move towards player using heuristic
      let bestMove = currentPos;
      let minDist = getManhattanDistance(currentPos, target);

      for (const m of legalMoves) {
        const d = getManhattanDistance(m, target);
        // Prioritize moves that land on the player
        if (isSamePos(m, target)) return { pos: m, orientation: this.getDirectionBetween(currentPos, m) || currentOrientation };
        
        if (d < minDist) {
          minDist = d;
          bestMove = m;
        }
      }
      
      const newDir = this.getDirectionBetween(currentPos, bestMove) || currentOrientation;
      return { pos: bestMove, orientation: newDir };
    }

    // Wandering: NO STAYING STILL.
    if (legalMoves.length > 0) {
      // Try to maintain current direction if possible (pseudo-momentum)
      const forwardMove = legalMoves.find(m => this.getDirectionBetween(currentPos, m) === currentOrientation);
      
      // 70% chance to continue straight if possible, otherwise pick random
      if (forwardMove && Math.random() < 0.7) {
        return { pos: forwardMove, orientation: currentOrientation };
      }

      const randomMove = legalMoves[Math.floor(Math.random() * legalMoves.length)];
      const moveDir = this.getDirectionBetween(currentPos, randomMove) || currentOrientation;
      return { pos: randomMove, orientation: moveDir };
    }

    return { pos: currentPos, orientation: currentOrientation };
  }

  static getDirectionBetween(from: Position, to: Position): Direction | null {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    if (dx === 0 && dy === 0) return null;

    if (dx === 0) return dy > 0 ? Direction.S : Direction.N;
    if (dy === 0) return dx > 0 ? Direction.E : Direction.W;
    
    // Exact Diagonals
    if (Math.abs(dx) === Math.abs(dy)) {
      if (dx > 0 && dy > 0) return Direction.SE;
      if (dx > 0 && dy < 0) return Direction.NE;
      if (dx < 0 && dy > 0) return Direction.SW;
      if (dx < 0 && dy < 0) return Direction.NW;
    }
    
    // Knights and other multi-steppers return primary axis
    if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? Direction.E : Direction.W;
    return dy > 0 ? Direction.S : Direction.N;
  }

  static getLegalMoves(enemy: Entity, size: number, forbidden: Position[] = []): Position[] {
    const type = enemy.subType!;
    const pos = enemy.pos;
    const moves: Position[] = [];
    const isForbidden = (p: Position) => forbidden.some(f => isSamePos(f, p));

    const ortho = [{dx: 1, dy: 0}, {dx: -1, dy: 0}, {dx: 0, dy: 1}, {dx: 0, dy: -1}];
    const diag = [{dx: 1, dy: 1}, {dx: 1, dy: -1}, {dx: -1, dy: 1}, {dx: -1, dy: -1}];

    switch (type) {
      case PieceType.ROOK:
        for (const d of ortho) {
          const nx = pos.x + d.dx, ny = pos.y + d.dy;
          if (nx >= 0 && nx < size && ny >= 0 && ny < size) moves.push({ x: nx, y: ny });
        }
        break;
      case PieceType.BISHOP:
        for (const d of diag) {
          const nx = pos.x + d.dx, ny = pos.y + d.dy;
          if (nx >= 0 && nx < size && ny >= 0 && ny < size) moves.push({ x: nx, y: ny });
        }
        break;
      case PieceType.QUEEN:
      case PieceType.KING:
        for (const d of [...ortho, ...diag]) {
          const nx = pos.x + d.dx, ny = pos.y + d.dy;
          if (nx >= 0 && nx < size && ny >= 0 && ny < size) moves.push({ x: nx, y: ny });
        }
        break;
      case PieceType.KNIGHT:
        const knightOffsets = [
          {dx: 2, dy: 1}, {dx: 2, dy: -1}, {dx: -2, dy: 1}, {dx: -2, dy: -1},
          {dx: 1, dy: 2}, {dx: 1, dy: -2}, {dx: -1, dy: 2}, {dx: -1, dy: -2}
        ];
        for (const o of knightOffsets) {
          const nx = pos.x + o.dx, ny = pos.y + o.dy;
          if (nx >= 0 && nx < size && ny >= 0 && ny < size) moves.push({ x: nx, y: ny });
        }
        break;
      case PieceType.PAWN:
        const moveDir = enemy.color === 'WHITE' ? -1 : 1;
        const fwd = { x: pos.x, y: pos.y + moveDir };
        if (fwd.y >= 0 && fwd.y < size) moves.push(fwd);
        // Pawns can move diagonally only for attacking in standard chess, 
        // but for our survival game we allow diagonal wandering if they get stuck or see player.
        break;
    }
    return moves.filter(m => !isForbidden(m));
  }

  static isPathClear(pos1: Position, pos2: Position, obstacles: Position[]): boolean {
    const dx = Math.sign(pos2.x - pos1.x);
    const dy = Math.sign(pos2.y - pos1.y);
    let curX = pos1.x + dx;
    let curY = pos1.y + dy;

    // Safety check for non-linear lines (should not happen with filtered inputs)
    if (dx !== 0 && dy !== 0 && Math.abs(pos2.x - pos1.x) !== Math.abs(pos2.y - pos1.y)) return true;

    while (curX !== pos2.x || curY !== pos2.y) {
      if (obstacles.some(o => o.x === curX && o.y === curY)) return false;
      curX += dx;
      curY += dy;
    }
    return true;
  }

  static checkVision(enemy: Entity, target: Position, size: number, obstacles: Position[] = []): boolean {
    const type = enemy.subType!;
    const pos = enemy.pos;
    const dx = target.x - pos.x;
    const dy = target.y - pos.y;
    const absDx = Math.abs(dx);
    const absDy = Math.abs(dy);

    if (type === PieceType.KNIGHT) {
      return getManhattanDistance(pos, target) <= 3;
    }

    if (type === PieceType.KING) {
      return absDx <= 1 && absDy <= 1;
    }

    if (type === PieceType.PAWN) {
      const pawnMoveDir = enemy.color === 'WHITE' ? -1 : 1;
      return (dx === 0 && dy === pawnMoveDir) || (absDx === 1 && dy === pawnMoveDir);
    }

    // Sliding pieces: Rook, Bishop, Queen
    let isLineMatch = false;
    if (type === PieceType.ROOK) {
      isLineMatch = dx === 0 || dy === 0;
    } else if (type === PieceType.BISHOP) {
      isLineMatch = absDx === absDy;
    } else if (type === PieceType.QUEEN) {
      isLineMatch = dx === 0 || dy === 0 || absDx === absDy;
    }

    if (!isLineMatch) return false;

    return this.isPathClear(pos, target, obstacles);
  }
}
