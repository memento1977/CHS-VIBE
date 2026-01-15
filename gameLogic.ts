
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

    // Spezifische Bauern-Logik: Linear vorwärts, Angriff nur diagonal
    if (type === PieceType.PAWN) {
      const moveDir = enemy.color === 'WHITE' ? -1 : 1;
      const nextY = currentPos.y + moveDir;

      // Diagonaler Angriff Check
      const diagLeft = { x: currentPos.x - 1, y: nextY };
      const diagRight = { x: currentPos.x + 1, y: nextY };

      if (isSamePos(target, diagLeft)) return { pos: diagLeft, orientation: enemy.color === 'WHITE' ? Direction.NW : Direction.SW };
      if (isSamePos(target, diagRight)) return { pos: diagRight, orientation: enemy.color === 'WHITE' ? Direction.NE : Direction.SE };

      // Normale Vorwärtsbewegung
      const forwardPos = { x: currentPos.x, y: nextY };
      const isBlocked = forbidden.some(f => isSamePos(f, forwardPos)) || forwardPos.y < 0 || forwardPos.y >= gridSize;

      if (!isBlocked) {
        return { pos: forwardPos, orientation: enemy.color === 'WHITE' ? Direction.N : Direction.S };
      }
      // Bleibe stehen, wenn blockiert
      return { pos: currentPos, orientation: currentOrientation };
    }

    // Allgemeine Logik für andere Figuren
    const canSeePlayer = this.checkVision(enemy, target, gridSize);
    const legalMoves = this.getLegalMoves(enemy, gridSize, forbidden);

    if (canSeePlayer) {
      // Wenn Spieler gesehen wird, versuche in Sichtrichtung zu ziehen
      const moveInDir = legalMoves.find(m => this.getDirectionBetween(currentPos, m) === currentOrientation);
      
      if (moveInDir) {
        return { pos: moveInDir, orientation: currentOrientation };
      } else {
        // Wenn blockiert, ändere ggf. die Orientierung zum Spieler
        const desiredDir = this.getDirectionBetween(currentPos, target);
        if (desiredDir) return { pos: currentPos, orientation: desiredDir };
      }
    }

    // Heuristik: Wähle Zug, der Distanz zum Spieler verringert
    if (legalMoves.length > 0) {
      const bestMove = legalMoves.reduce((best, current) => {
        const dBest = getManhattanDistance(best, target);
        const dCurrent = getManhattanDistance(current, target);
        return dCurrent < dBest ? current : best;
      }, legalMoves[0]);

      if (getManhattanDistance(bestMove, target) < getManhattanDistance(currentPos, target) || Math.random() > 0.7) {
        const moveDir = this.getDirectionBetween(currentPos, bestMove) || currentOrientation;
        return { pos: bestMove, orientation: moveDir };
      }
    }

    // Fallback: Zufällige Orientierung aus erlaubten Richtungen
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
      case PieceType.PAWN: return enemy.color === 'WHITE' ? [Direction.N, Direction.NW, Direction.NE] : [Direction.S, Direction.SW, Direction.SE];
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
        const moveDir = enemy.color === 'WHITE' ? -1 : 1;
        // Vorwärts
        const fwd = { x: pos.x, y: pos.y + moveDir };
        if (fwd.y >= 0 && fwd.y < size) moves.push(fwd);
        // Schlagen (theoretisch legal, KI entscheidet in getNextAction ob sinnvoll)
        const sL = { x: pos.x - 1, y: pos.y + moveDir };
        const sR = { x: pos.x + 1, y: pos.y + moveDir };
        if (sL.x >= 0 && sL.y >= 0 && sL.y < size) moves.push(sL);
        if (sR.x < size && sR.y >= 0 && sR.y < size) moves.push(sR);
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
