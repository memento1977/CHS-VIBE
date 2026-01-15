
import { Position, PieceType, Entity, Direction } from './types';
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

    const canSeePlayer = this.checkVision(enemy, target, gridSize);
    const legalMoves = this.getLegalMoves(enemy, gridSize, forbidden);

    if (canSeePlayer) {
      const moveInDir = legalMoves.find(m => this.getDirectionBetween(currentPos, m) === currentOrientation);
      
      if (moveInDir) {
        return { pos: moveInDir, orientation: currentOrientation };
      } else {
        const allowedDirs = this.getAllowedDirections(enemy);
        const bestAltDir = allowedDirs.find(d => 
          d !== currentOrientation && 
          legalMoves.some(m => this.getDirectionBetween(currentPos, m) === d)
        );

        if (bestAltDir) {
          return { pos: currentPos, orientation: bestAltDir };
        }
      }
    }

    const desiredDirection = this.getDirectionBetween(currentPos, target);
    if (desiredDirection && desiredDirection !== currentOrientation) {
      const allowedDirs = this.getAllowedDirections(enemy);
      if (allowedDirs.includes(desiredDirection)) {
        const canMoveInNewDir = legalMoves.some(m => this.getDirectionBetween(currentPos, m) === desiredDirection);
        if (canMoveInNewDir) {
          return { pos: currentPos, orientation: desiredDirection };
        }
      }
    }

    if (legalMoves.length > 0 && Math.random() > 0.3) {
      const randomMove = legalMoves[Math.floor(Math.random() * legalMoves.length)];
      const moveDir = this.getDirectionBetween(currentPos, randomMove) || currentOrientation;
      
      if (moveDir === currentOrientation) {
        return { pos: randomMove, orientation: currentOrientation };
      } else {
        return { pos: currentPos, orientation: moveDir };
      }
    }

    const allowed = this.getAllowedDirections(enemy);
    return { pos: currentPos, orientation: allowed[Math.floor(Math.random() * allowed.length)] };
  }

  static getDirectionBetween(from: Position, to: Position): Direction | null {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    if (dx === 0 && dy === 0) return null;

    if (dx === 0) return dy > 0 ? Direction.S : Direction.N;
    if (dy === 0) return dx > 0 ? Direction.E : Direction.W;
    if (Math.abs(dx) === Math.abs(dy)) {
      if (dx > 0 && dy > 0) return Direction.SE;
      if (dx > 0 && dy < 0) return Direction.NE;
      if (dx < 0 && dy > 0) return Direction.SW;
      if (dx < 0 && dy < 0) return Direction.NW;
    }
    
    if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? Direction.E : Direction.W;
    return dy > 0 ? Direction.S : Direction.N;
  }

  static getAllowedDirections(enemy: Entity): Direction[] {
    const type = enemy.subType!;
    switch (type) {
      case PieceType.ROOK: return [Direction.N, Direction.S, Direction.E, Direction.W];
      case PieceType.BISHOP: return [Direction.NE, Direction.NW, Direction.SE, Direction.SW];
      case PieceType.PAWN: return enemy.color === 'WHITE' ? [Direction.N] : [Direction.S];
      default: return Object.values(Direction);
    }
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
        if (enemy.color === 'WHITE') {
          if (pos.y - 1 >= 0) moves.push({ x: pos.x, y: pos.y - 1 });
        } else {
          if (pos.y + 1 < size) moves.push({ x: pos.x, y: pos.y + 1 });
        }
        break;
    }
    return moves.filter(m => !isForbidden(m));
  }

  static checkVision(enemy: Entity, target: Position, size: number): boolean {
    const type = enemy.subType!;
    const pos = enemy.pos;
    const orientation = enemy.orientation!;
    const dx = target.x - pos.x;
    const dy = target.y - pos.y;
    const absDx = Math.abs(dx);
    const absDy = Math.abs(dy);

    if (type === PieceType.KNIGHT) {
      return getManhattanDistance(pos, target) <= 2 || (absDx <= 2 && absDy <= 2);
    }

    const targetDir = this.getDirectionBetween(pos, target);
    if (targetDir !== orientation) return false;

    switch (type) {
      case PieceType.ROOK:
        return dx === 0 || dy === 0;
      case PieceType.BISHOP:
        return absDx === absDy;
      case PieceType.QUEEN:
        return dx === 0 || dy === 0 || absDx === absDy;
      case PieceType.KING:
      case PieceType.PAWN:
        return absDx <= 1 && absDy <= 1;
      default:
        return false;
    }
  }
}
