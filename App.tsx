
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Position, PieceType, Entity, GameStatus, Direction, Explosion, Contingents } from './types';
import { 
  BASE_GRID_SIZE, 
  INITIAL_LIVES, 
  TICK_RATE_MS, 
  TRAP_CYCLE_MS, 
  TRAP_VISIBLE_MS,
  PIECE_SPEEDS,
  PIECE_SYMBOLS_BLACK,
  PIECE_SYMBOLS_WHITE,
  DIRECTION_ARROWS,
  COLORS,
  RESET_DELAY_MS,
  PLAYER_SPEED,
  INITIAL_CONTINGENTS,
  FUEL_RECHARGE_AMOUNT,
  MAX_CONTINGENT
} from './constants';
import { 
  getManhattanDistance, 
  getRandomBorderPosition, 
  isSamePos, 
  getInBounds, 
  generateID,
  SeededRandom
} from './utils';
import { ChessAI } from './gameLogic';
import { getLevelConfig, LevelConfig } from './levels';

type DeathReason = 'EXPLOSION' | 'ENEMY' | 'TRAP' | 'FUEL_EXHAUSTED';

const MAX_FREEZE_TIME = 30;
const MAX_LIVES = 6;

// Shop costs
const SHOP_ITEMS = [
  { id: 'ortho', name: '+10 Ortho Moves', icon: '♜', cost: 10, amount: 10, type: 'reserves' },
  { id: 'diag', name: '+10 Diag Moves', icon: '♝', cost: 15, amount: 10, type: 'reserves' },
  { id: 'knight', name: '+5 Knight Moves', icon: '♞', cost: 20, amount: 5, type: 'reserves' },
  { id: 'life', name: '+1 Extra Life', icon: '❤️', cost: 40, amount: 1, type: 'life' },
];

const App: React.FC = () => {
  // Game State
  const [level, setLevel] = useState(1);
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(INITIAL_LIVES);
  const [status, setStatus] = useState<GameStatus>(GameStatus.LEVEL_UP); // Start with Level Transition
  const [countdown, setCountdown] = useState(5);
  const [gridSize, setGridSize] = useState(BASE_GRID_SIZE);
  const [tick, setTick] = useState(0);
  const [isTrapsVisible, setIsTrapsVisible] = useState(false);
  const [isBlinking, setIsBlinking] = useState(false);
  const [explosions, setExplosions] = useState<Explosion[]>([]);
  const [deathReason, setDeathReason] = useState<DeathReason | null>(null);
  const [slowMotionTime, setSlowMotionTime] = useState(0);

  // Error States for Feedback
  const [errorCell, setErrorCell] = useState<Position | null>(null);
  const [flashingFuel, setFlashingFuel] = useState<'ortho' | 'diag' | 'knight' | null>(null);

  // Contingents (Fuel)
  const [contingents, setContingents] = useState<Contingents>(INITIAL_CONTINGENTS);

  // Freeze Mechanic State
  const [isFrozen, setIsFrozen] = useState(false);
  const [freezeTime, setFreezeTime] = useState(MAX_FREEZE_TIME);

  // Entities
  const [playerPos, setPlayerPos] = useState<Position>({ x: 0, y: 0 });
  const [targetStack, setTargetStack] = useState<Position[]>([]);
  const [startPos, setStartPos] = useState<Position>({ x: 0, y: 0 });
  const [exitPos, setExitPos] = useState<Position>({ x: 0, y: 0 });
  const [enemies, setEnemies] = useState<Entity[]>([]);
  const [traps, setTraps] = useState<Entity[]>([]);
  const [coins, setCoins] = useState<Entity[]>([]);
  const [fuels, setFuels] = useState<Entity[]>([]);
  const [walls, setWalls] = useState<Entity[]>([]);
  const [slowMos, setSlowMos] = useState<Entity[]>([]);

  // Interaction Refs
  const lastClickRef = useRef<{ time: number; pos: Position | null }>({ time: 0, pos: null });
  const longPressTimerRef = useRef<number | null>(null);
  const wasLongPressRef = useRef<boolean>(false);

  // Refs for logic
  const stateRef = useRef({ playerPos, targetStack, enemies, traps, coins, fuels, walls, slowMos, status, tick, level, gridSize, exitPos, startPos, countdown, isTrapsVisible, lives, isFrozen, contingents, slowMotionTime });
  stateRef.current = { playerPos, targetStack, enemies, traps, coins, fuels, walls, slowMos, status, tick, level, gridSize, exitPos, startPos, countdown, isTrapsVisible, lives, isFrozen, contingents, slowMotionTime };

  // Freeze Timer Management
  useEffect(() => {
    const freezeInterval = setInterval(() => {
      if (status !== GameStatus.PLAYING) return;
      
      // Slow motion countdown
      if (slowMotionTime > 0) setSlowMotionTime(prev => Math.max(0, prev - 1));

      if (isFrozen) {
        setFreezeTime(prev => {
          const next = Math.max(0, prev - 1);
          if (next === 0) setIsFrozen(false);
          return next;
        });
      } else {
        setFreezeTime(prev => Math.min(MAX_FREEZE_TIME, prev + 0.5));
      }
    }, 1000);
    return () => clearInterval(freezeInterval);
  }, [isFrozen, status, slowMotionTime]);

  const toggleFreeze = useCallback(() => {
    const current = stateRef.current;
    if (current.status !== GameStatus.PLAYING || current.targetStack.length > 0) return;
    setIsFrozen(prev => {
      if (!prev && freezeTime <= 0) return prev;
      return !prev;
    });
  }, [freezeTime]);

  // Damage handling
  const handleDamage = useCallback((reason: DeathReason) => {
    if (stateRef.current.status === GameStatus.DYING || stateRef.current.status === GameStatus.GAME_OVER) return;

    setIsBlinking(true);
    setIsFrozen(false); 
    setTargetStack([]);
    setDeathReason(reason);
    setStatus(GameStatus.DYING);
    setLives(prev => prev - 1);

    setTimeout(() => {
      setIsBlinking(false);
      setDeathReason(null);

      if (stateRef.current.lives <= 0 || reason === 'FUEL_EXHAUSTED') {
        setStatus(GameStatus.GAME_OVER);
      } else {
        const rebootRandom = new SeededRandom(stateRef.current.level * 1000 + stateRef.current.lives);
        const forbiddenPositions = [
          ...stateRef.current.traps.map(t => t.pos),
          ...stateRef.current.walls.map(w => w.pos)
        ];
        const newSafePos = findSafePosition(
          stateRef.current.gridSize,
          forbiddenPositions,
          stateRef.current.exitPos,
          stateRef.current.enemies,
          rebootRandom
        );
        setPlayerPos(newSafePos);
        setStatus(GameStatus.INITIALIZING);
        setCountdown(5);
        setExplosions([]);
      }
    }, 3000); 
  }, [gridSize]);

  // Explosion logic
  const triggerExplosion = useCallback((pos: Position, radius: number, isCausedByPlayerStepping: boolean = false) => {
    const explosionId = generateID();
    const newExplosion: Explosion = { id: explosionId, pos, radius, tickCreated: stateRef.current.tick };
    setExplosions(prev => [...prev, newExplosion]);

    const killsEntity = (entityPos: Position) => {
      const dx = Math.abs(entityPos.x - pos.x);
      const dy = Math.abs(entityPos.y - pos.y);
      return dx <= radius && dy <= radius;
    };

    if (killsEntity(stateRef.current.playerPos)) {
      handleDamage(isCausedByPlayerStepping ? 'TRAP' : 'EXPLOSION');
    }

    setEnemies(prev => prev.filter(e => !killsEntity(e.pos)));
    setTimeout(() => {
      setExplosions(prev => prev.filter(exp => exp.id !== explosionId));
    }, 3000); 
  }, [handleDamage]);

  const findSafePosition = useCallback((size: number, obstacles: Position[], exit: Position, enemies: Entity[], random: SeededRandom): Position => {
    let attempts = 0;
    while (attempts < 1000) {
      const p = { x: Math.floor(random.next() * size), y: Math.floor(random.next() * size) };
      if (isSamePos(p, exit)) { attempts++; continue; }
      if (obstacles.some(o => isSamePos(o, p))) { attempts++; continue; }
      const nearEnemy = enemies.some(e => Math.abs(e.pos.x - p.x) <= 1 && Math.abs(e.pos.y - p.y) <= 1);
      if (nearEnemy) { attempts++; continue; }
      return p;
    }
    return { x: 0, y: 0 };
  }, []);

  // Level Setup Logic
  const initLevel = useCallback((lvl: number) => {
    const config = getLevelConfig(lvl);
    const random = new SeededRandom(lvl);
    
    setGridSize(config.gridSize);
    setCountdown(5);
    setExplosions([]);
    setTargetStack([]);
    setDeathReason(null);
    setIsFrozen(false);
    setSlowMotionTime(0);
    setErrorCell(null);
    setFlashingFuel(null);
    
    // Choose Exit Position first (Border)
    let ePos = config.fixedExit || getRandomBorderPosition(config.gridSize, () => random.next());
    setExitPos(ePos);

    // Choose Start Position (Border, >= 8 Manhattan Distance from Exit)
    let sPos = config.fixedStart;
    if (!sPos) {
      let attempts = 0;
      while (attempts < 200) {
        let potentialStart = getRandomBorderPosition(config.gridSize, () => random.next());
        if (!isSamePos(potentialStart, ePos) && getManhattanDistance(potentialStart, ePos) >= 8) {
          sPos = potentialStart;
          break;
        }
        attempts++;
      }
      // Absolute fallback if somehow border distance check fails
      if (!sPos) sPos = getRandomBorderPosition(config.gridSize, () => random.next());
    }
    setStartPos(sPos);
    setPlayerPos(sPos);

    const newEnemies: Entity[] = [];
    const pawnColumns = new Set<number>();
    let enemyAttempts = 0;
    while (newEnemies.length < config.enemyCount && enemyAttempts < 200) {
      enemyAttempts++;
      const type = random.pick(config.enemyTypes);
      let p = { x: Math.floor(random.next() * config.gridSize), y: Math.floor(random.next() * config.gridSize) };

      // Requirement: No Pawns in the same column as the Exit
      if (type === PieceType.PAWN && p.x === ePos.x) continue;

      if (!isSamePos(p, ePos) && !isSamePos(p, sPos) && !newEnemies.some(e => isSamePos(e.pos, p))) {
        let color: 'WHITE' | 'BLACK' = random.next() > 0.5 ? 'WHITE' : 'BLACK';
        let orientation: Direction = color === 'BLACK' ? Direction.S : Direction.N;
        newEnemies.push({ 
          id: generateID(), type: 'ENEMY', subType: type, color, pos: p, orientation, speed: PIECE_SPEEDS[type], lastMoveTick: 0, canSeePlayer: false
        });
        if (type === PieceType.PAWN) pawnColumns.add(p.x);
      }
    }
    setEnemies(newEnemies);

    const newWalls: Entity[] = [];
    let wallAttempts = 0;
    while (newWalls.length < config.wallCount && wallAttempts < 500) {
      wallAttempts++;
      const p = { x: Math.floor(random.next() * config.gridSize), y: Math.floor(random.next() * config.gridSize) };
      // Requirement: No Walls in Pawn columns
      if (pawnColumns.has(p.x)) continue;
      if (!isSamePos(p, ePos) && !isSamePos(p, sPos) && !newWalls.some(w => isSamePos(w.pos, p)) && !newEnemies.some(e => isSamePos(e.pos, p))) {
        newWalls.push({ id: generateID(), type: 'WALL', pos: p });
      }
    }
    setWalls(newWalls);

    const newTraps: Entity[] = [];
    while (newTraps.length < config.trapCount) {
      const p = { x: Math.floor(random.next() * config.gridSize), y: Math.floor(random.next() * config.gridSize) };
      if (!isSamePos(p, ePos) && !isSamePos(p, sPos) && !newWalls.some(w => isSamePos(w.pos, p)) && !newTraps.some(t => isSamePos(t.pos, p)) && !newEnemies.some(e => isSamePos(e.pos, p))) {
        newTraps.push({ id: generateID(), type: 'TRAP', pos: p, radius: Math.floor(random.next() * 3) + 1 });
      }
    }
    setTraps(newTraps);

    const newCoins: Entity[] = [];
    while (newCoins.length < config.coinCount) {
      const p = { x: Math.floor(random.next() * config.gridSize), y: Math.floor(random.next() * config.gridSize) };
      if (!isSamePos(p, ePos) && !isSamePos(p, sPos) && !newWalls.some(w => isSamePos(w.pos, p)) && !newTraps.some(t => isSamePos(t.pos, p)) && !newCoins.some(c => isSamePos(c.pos, p)) && !newEnemies.some(e => isSamePos(e.pos, p))) {
        newCoins.push({ id: generateID(), type: 'COIN', pos: p });
      }
    }
    setCoins(newCoins);

    const newSlowMos: Entity[] = [];
    if (config.hasSlowMo) {
       const p = { x: Math.floor(random.next() * config.gridSize), y: Math.floor(random.next() * config.gridSize) };
       if (!isSamePos(p, ePos) && !isSamePos(p, sPos) && !newWalls.some(w => isSamePos(w.pos, p)) && !newTraps.some(t => isSamePos(t.pos, p)) && !newCoins.some(c => isSamePos(c.pos, p)) && !newEnemies.some(e => isSamePos(e.pos, p))) {
        newSlowMos.push({ id: generateID(), type: 'SLOW_MO', pos: p });
       }
    }
    setSlowMos(newSlowMos);

    const newFuels: Entity[] = [];
    const fuelTypes: ('FUEL_ORTHO' | 'FUEL_DIAG' | 'FUEL_KNIGHT')[] = ['FUEL_ORTHO', 'FUEL_DIAG', 'FUEL_KNIGHT'];
    const fuelCount = random.nextInt(3, 5);
    while (newFuels.length < fuelCount) {
      const p = { x: Math.floor(random.next() * config.gridSize), y: Math.floor(random.next() * config.gridSize) };
      if (!isSamePos(p, ePos) && !isSamePos(p, sPos) && !newWalls.some(w => isSamePos(w.pos, p)) && !newTraps.some(t => isSamePos(t.pos, p)) && !newCoins.some(c => isSamePos(c.pos, p)) && !newFuels.some(f => isSamePos(f.pos, p)) && !newEnemies.some(e => isSamePos(e.pos, p)) && !newSlowMos.some(s => isSamePos(s.pos, p))) {
        newFuels.push({ id: generateID(), type: random.pick(fuelTypes), pos: p });
      }
    }
    setFuels(newFuels);
  }, []);

  const triggerLevelTransition = useCallback((lvl: number) => {
    setLevel(lvl); 
    setStatus(GameStatus.LEVEL_UP);
    setTimeout(() => {
      if (lvl > 1 && (lvl - 1) % 10 === 0) {
        setStatus(GameStatus.SHOP);
      } else {
        initLevel(lvl);
        setStatus(GameStatus.INITIALIZING);
      }
    }, 3000);
  }, [initLevel]);

  // Initial Level 1 Load
  useEffect(() => {
    triggerLevelTransition(1);
  }, []);

  // Tick logic for movement/collision
  useEffect(() => {
    const timer = setInterval(() => {
      const currentStatus = stateRef.current.status;
      if (currentStatus === GameStatus.GAME_OVER || currentStatus === GameStatus.DYING || currentStatus === GameStatus.LEVEL_UP || currentStatus === GameStatus.SHOP) return;

      setTick(t => {
        const newTick = t + 1;
        if (currentStatus === GameStatus.INITIALIZING) {
          if (newTick % 10 === 0) {
            setCountdown(prev => {
              const next = prev - 1;
              if (next <= 0) {
                setStatus(GameStatus.PLAYING);
                return 0;
              }
              return next;
            });
          }
          setIsTrapsVisible(true);
          return newTick;
        }

        if (currentStatus === GameStatus.PLAYING) {
          const frozen = stateRef.current.isFrozen;
          const trapVisibility = ((newTick * TICK_RATE_MS) % TRAP_CYCLE_MS) < TRAP_VISIBLE_MS;
          if (!frozen) setIsTrapsVisible(trapVisibility);

          const oldPlayerPos = { ...stateRef.current.playerPos };
          let newPlayerPos = { ...oldPlayerPos };

          // Player step
          if (!frozen && newTick % PLAYER_SPEED === 0 && stateRef.current.targetStack.length > 0) {
            const currentTgt = stateRef.current.targetStack[0];
            const currentPlr = stateRef.current.playerPos;
            const dx = currentTgt.x - currentPlr.x, dy = currentTgt.y - currentPlr.y;
            const isKnight = (Math.abs(dx) === 2 && Math.abs(dy) === 1) || (Math.abs(dx) === 1 && Math.abs(dy) === 2);
            let nextPlr = currentPlr;
            let consumed = { o: 0, d: 0, k: 0 };

            if (isKnight && stateRef.current.contingents.knight > 0) {
              if (!stateRef.current.walls.some(w => isSamePos(w.pos, currentTgt))) {
                nextPlr = currentTgt;
                consumed.k = 1;
              } else setTargetStack([]);
            } else if (!isKnight) {
              const step = { x: currentPlr.x + Math.sign(dx), y: currentPlr.y + Math.sign(dy) };
              if (!stateRef.current.walls.some(w => isSamePos(w.pos, step))) {
                nextPlr = step;
                if (Math.sign(dx) !== 0 && Math.sign(dy) !== 0) {
                  if (stateRef.current.contingents.diag > 0) consumed.d = 1;
                  else { setTargetStack([]); return newTick; }
                } else {
                  if (stateRef.current.contingents.ortho > 0) consumed.o = 1;
                  else { setTargetStack([]); return newTick; }
                }
              } else setTargetStack([]);
            }

            if (!isSamePos(nextPlr, currentPlr)) {
              setContingents(prev => ({ ortho: prev.ortho - consumed.o, diag: prev.diag - consumed.d, knight: prev.knight - consumed.k }));
              newPlayerPos = nextPlr;
              setPlayerPos(nextPlr);
              if (isSamePos(nextPlr, currentTgt)) setTargetStack(p => p.slice(1));
              if (contingents.ortho <= 0 && contingents.diag <= 0 && contingents.knight <= 0) handleDamage('FUEL_EXHAUSTED');
            }
          }

          // Enemy logic
          if (!frozen) {
            const isSlowed = stateRef.current.slowMotionTime > 0;
            setEnemies(prev => prev.map(enemy => {
              const obstacles = [...stateRef.current.walls.map(w => w.pos), ...prev.filter(p => p.id !== enemy.id).map(e => e.pos)];
              const canSee = ChessAI.checkVision(enemy, newPlayerPos, stateRef.current.gridSize, obstacles);
              let updated = { ...enemy, canSeePlayer: canSee };

              const effectiveSpeed = isSlowed ? (enemy.speed || 10) * 2 : (enemy.speed || 10);

              if (newTick % effectiveSpeed === 0) {
                const forbidden = [stateRef.current.exitPos, ...obstacles, ...(stateRef.current.isTrapsVisible ? stateRef.current.traps.map(t => t.pos) : [])];
                const oldEnemyPos = { ...enemy.pos };
                const action = ChessAI.getNextAction(updated, newPlayerPos, stateRef.current.gridSize, forbidden);
                updated = { ...updated, pos: action.pos, orientation: action.orientation };
                if (updated.subType === PieceType.PAWN && (updated.pos.y === 0 || updated.pos.y === stateRef.current.gridSize - 1)) {
                  updated.subType = PieceType.QUEEN; updated.speed = PIECE_SPEEDS[PieceType.QUEEN];
                }
                if (isSamePos(updated.pos, newPlayerPos) || (isSamePos(updated.pos, oldPlayerPos) && isSamePos(newPlayerPos, oldEnemyPos))) handleDamage('ENEMY');
              }
              return updated;
            }));
          }
        }
        return newTick;
      });
    }, TICK_RATE_MS);
    return () => clearInterval(timer);
  }, [handleDamage]);

  // Static interaction
  useEffect(() => {
    if (status !== GameStatus.PLAYING) return;
    const { playerPos, traps, coins, fuels, exitPos, level, slowMos } = stateRef.current;
    
    const tAt = traps.find(t => isSamePos(t.pos, playerPos));
    if (tAt) { setTraps(p => p.filter(t => t.id !== tAt.id)); triggerExplosion(tAt.pos, tAt.radius || 1, true); return; }
    
    if (isSamePos(playerPos, exitPos)) { triggerLevelTransition(level + 1); return; }
    
    const cAt = coins.find(c => isSamePos(c.pos, playerPos));
    if (cAt) { setScore(s => s + 1); setCoins(p => p.filter(c => c.id !== cAt.id)); }

    const sAt = slowMos.find(s => isSamePos(s.pos, playerPos));
    if (sAt) {
      setSlowMotionTime(15);
      setSlowMos(p => p.filter(s => s.id !== sAt.id));
    }

    const fAt = fuels.find(f => isSamePos(f.pos, playerPos));
    if (fAt) {
      setContingents(p => ({
        ortho: fAt.type === 'FUEL_ORTHO' ? Math.min(MAX_CONTINGENT, p.ortho + FUEL_RECHARGE_AMOUNT) : p.ortho,
        diag: fAt.type === 'FUEL_DIAG' ? Math.min(MAX_CONTINGENT, p.diag + FUEL_RECHARGE_AMOUNT) : p.diag,
        knight: fAt.type === 'FUEL_KNIGHT' ? Math.min(MAX_CONTINGENT, p.knight + FUEL_RECHARGE_AMOUNT) : p.knight,
      }));
      setFuels(p => p.filter(f => f.id !== fAt.id));
    }
  }, [tick, triggerExplosion, triggerLevelTransition]);

  const restartGame = () => { 
    setScore(0); 
    setLives(INITIAL_LIVES); 
    setContingents(INITIAL_CONTINGENTS); 
    triggerLevelTransition(1); 
  };

  const handleShopPurchase = (item: typeof SHOP_ITEMS[0]) => {
    if (score < item.cost) return;

    if (item.type === 'reserves') {
      const key = item.id as keyof Contingents;
      if (contingents[key] >= MAX_CONTINGENT) return;
      
      setContingents(prev => ({
        ...prev,
        [key]: Math.min(MAX_CONTINGENT, prev[key] + item.amount)
      }));
    } else if (item.type === 'life') {
      if (lives >= MAX_LIVES) return;
      setLives(prev => Math.min(MAX_LIVES, prev + 1));
    }

    setScore(prev => prev - item.cost);
  };

  const startLevelFromShop = () => {
    initLevel(level);
    setStatus(GameStatus.INITIALIZING);
  };

  const handlePointerDown = (pos: Position) => {
    if (status !== GameStatus.PLAYING || isBlinking) return;
    wasLongPressRef.current = false;
    longPressTimerRef.current = window.setTimeout(() => { setTargetStack([]); wasLongPressRef.current = true; longPressTimerRef.current = null; }, 600);
  };

  const handlePointerUp = (pos: Position) => {
    if (longPressTimerRef.current) { clearTimeout(longPressTimerRef.current); longPressTimerRef.current = null; }
    if (wasLongPressRef.current) return;
    const now = Date.now(), isDouble = lastClickRef.current.pos && isSamePos(lastClickRef.current.pos, pos) && now - lastClickRef.current.time < 300;
    
    if (isDouble && targetStack.length === 0) toggleFreeze();
    else {
      const lastT = targetStack.length > 0 ? targetStack[targetStack.length - 1] : playerPos;
      const dx = Math.abs(pos.x - lastT.x), dy = Math.abs(pos.y - lastT.y), isK = (dx === 2 && dy === 1) || (dx === 1 && dy === 2);
      
      // Determine fuel type
      let fuelType: 'ortho' | 'diag' | 'knight' | null = null;
      if (isK) fuelType = 'knight';
      else if (dx !== 0 && dy !== 0) fuelType = 'diag';
      else if (dx !== 0 || dy !== 0) fuelType = 'ortho';

      if (fuelType) {
        if (contingents[fuelType] > 0) {
          setTargetStack(prev => (prev.length >= 3 || isSamePos(playerPos, pos) || walls.some(w => isSamePos(w.pos, pos))) ? prev : [...prev, pos]);
        } else {
          // Visual feedback for out of fuel
          setErrorCell(pos);
          setFlashingFuel(fuelType);
          setTimeout(() => {
            setErrorCell(null);
            setFlashingFuel(null);
          }, 600);
        }
      }
    }
    lastClickRef.current = { time: now, pos };
  };

  return (
    <div className={`relative h-screen w-screen flex flex-row items-center transition-colors duration-500 overflow-hidden ${isBlinking ? 'bg-red-900' : isFrozen ? 'bg-blue-900/40' : slowMotionTime > 0 ? 'bg-violet-900/40' : 'bg-slate-950'}`}>
      <style>{`
        .player-anim { animation: idleFloat 1.5s ease-in-out infinite; }
        @keyframes idleFloat { 0%, 100% { transform: scale(1.1); } 50% { transform: scale(1.3); } }
        .grid-cell { min-width: 0; min-height: 0; touch-action: none; }
        .explosion-overlay { animation: explosionBurst 3s cubic-bezier(0.1, 0, 0.1, 1) forwards; background: rgba(255, 69, 0, 0.6); border: 2px solid #ff4500; box-shadow: inset 0 0 20px #ff4500; backdrop-filter: brightness(1.5); }
        @keyframes explosionBurst { 0% { opacity: 0; transform: scale(0.8); } 2% { opacity: 1; transform: scale(1); } 80% { opacity: 0.8; } 100% { opacity: 0; transform: scale(1); } }
        .trap-range-indicator { animation: rangePulse 2s ease-in-out infinite; background: rgba(239, 68, 68, 0.1); border: 1px dashed rgba(239, 68, 68, 0.4); }
        @keyframes rangePulse { 0%, 100% { opacity: 0.1; } 50% { opacity: 0.3; } }
        .target-indicator { animation: targetPulse 1.2s ease-in-out infinite; }
        @keyframes targetPulse { 0%, 100% { opacity: 0.4; transform: scale(0.6); } 50% { opacity: 0.8; transform: scale(0.9); } }
        .fuel-bar { transition: width 0.3s ease-out; }
        .fuel-anim { animation: rotateFuel 6s linear infinite; display: inline-block; }
        @keyframes rotateFuel { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        .sidebar { width: 300px; padding: 20px; background: rgba(0,0,0,0.4); height: 100%; border-right: 1px solid rgba(255,255,255,0.1); backdrop-filter: blur(10px); display: flex; flex-direction: column; gap: 24px; z-index: 50; }
        .wall-texture { background-image: linear-gradient(335deg, rgba(0,0,0,0.3) 23px, transparent 23px), linear-gradient(155deg, rgba(0,0,0,0.3) 23px, transparent 23px); background-size: 46px 46px; border: 2px solid rgba(0,0,0,0.5); }
        .rage-mode { filter: drop-shadow(0 0 15px #ff0000) saturate(2); animation: ragePulse 0.4s ease-in-out infinite !important; }
        @keyframes ragePulse { 0%, 100% { transform: scale(1.1); } 50% { transform: scale(1.4); } }
        @keyframes levelClearText { 0% { transform: scale(0.5); opacity: 0; } 20% { transform: scale(1.1); opacity: 1; } 80% { transform: scale(1); opacity: 1; } 100% { transform: scale(1.5); opacity: 0; } }
        .level-up-text { animation: levelClearText 3s cubic-bezier(0.23, 1, 0.32, 1) forwards; }
        .slow-mo-item { animation: slowFloat 2s ease-in-out infinite; }
        @keyframes slowFloat { 0%, 100% { transform: translateY(0px) rotate(0deg); } 50% { transform: translateY(-3px) rotate(15deg); } }
        
        .shop-modal { 
          animation: shopSlide 0.5s cubic-bezier(0.34, 1.56, 0.64, 1);
        }
        @keyframes shopSlide { 
          from { transform: translateY(50px); opacity: 0; } 
          to { transform: translateY(0); opacity: 1; } 
        }

        .spawn-highlight {
          animation: spawnPulse 1s ease-in-out infinite alternate;
          filter: drop-shadow(0 0 10px rgba(59, 130, 246, 1));
        }
        @keyframes spawnPulse {
          from { transform: scale(1.3); filter: drop-shadow(0 0 10px rgba(59, 130, 246, 0.6)); }
          to { transform: scale(1.8); filter: drop-shadow(0 0 20px rgba(59, 130, 246, 1)); }
        }

        .entrance-highlight {
          animation: entrancePulse 0.6s ease-in-out infinite alternate;
          filter: drop-shadow(0 0 20px white);
          box-shadow: inset 0 0 40px white;
          border: 4px solid white;
        }
        @keyframes entrancePulse {
          from { transform: scale(1); opacity: 0.6; }
          to { transform: scale(1.3); opacity: 1; }
        }

        .exit-highlight {
          animation: exitPulse 0.6s ease-in-out infinite alternate;
          filter: drop-shadow(0 0 15px rgba(245, 158, 11, 1));
        }
        @keyframes exitPulse {
          from { transform: scale(1); opacity: 0.5; }
          to { transform: scale(1.4); opacity: 1; }
        }

        .enemy-highlight-init {
          animation: enemyPulseInit 0.5s ease-in-out infinite alternate;
          filter: drop-shadow(0 0 15px rgba(168, 85, 247, 1));
        }
        @keyframes enemyPulseInit {
          from { transform: scale(1); opacity: 0.7; }
          to { transform: scale(1.3); opacity: 1; }
        }
        
        .error-pulse {
          animation: errorPulse 0.6s ease-out forwards;
        }
        @keyframes errorPulse {
          0% { transform: scale(0.5); opacity: 1; border-color: red; }
          100% { transform: scale(1.5); opacity: 0; border-color: red; }
        }
      `}</style>

      {/* SIDEBAR */}
      <div className="sidebar shrink-0">
        <div className="flex flex-col gap-1">
          <div className="text-3xl font-black text-white drop-shadow-md tracking-tighter">LEVEL {level}</div>
          <div className="text-amber-400 font-bold drop-shadow-md text-xl">SCORE: {score}</div>
        </div>

        {slowMotionTime > 0 && (
          <div className="bg-violet-600/60 p-3 rounded-xl border border-violet-400/50 flex flex-col gap-1 items-center animate-pulse">
            <div className="text-[10px] font-black text-white uppercase tracking-widest">Slow Motion</div>
            <div className="text-2xl font-black text-white">{slowMotionTime}s</div>
          </div>
        )}

        <div className="bg-black/40 p-3 rounded-xl border border-white/10 flex flex-col gap-2">
          <div className="text-[10px] font-black text-white/40 uppercase tracking-widest mb-1">Vitality</div>
          <div className="flex gap-2">{Array.from({ length: lives }).map((_, i) => <span key={i} className="text-red-500 text-3xl drop-shadow-sm">❤️</span>)}</div>
        </div>
        <div className="bg-black/60 p-4 rounded-xl border border-white/10 flex flex-col gap-4 min-w-[140px]">
          <div className="text-[10px] font-black text-white/40 uppercase tracking-widest mb-1 border-b border-white/5 pb-1">Reserves</div>
          <div className="flex flex-col gap-2 p-2">
            <div className={`flex justify-between text-xs font-bold transition-colors ${flashingFuel === 'ortho' ? 'text-red-500 animate-pulse' : 'text-emerald-400'}`}>
              <span>♜ ORTHO</span><span className="text-white">{contingents.ortho}</span>
            </div>
            <div className={`w-full bg-slate-900 h-2.5 rounded-full overflow-hidden border transition-all ${flashingFuel === 'ortho' ? 'border-red-500 ring-2 ring-red-500/50' : 'border-transparent'}`}>
              <div className={`fuel-bar h-full transition-all ${flashingFuel === 'ortho' ? 'bg-red-500' : 'bg-emerald-500'}`} style={{ width: `${(contingents.ortho / 50) * 100}%` }} />
            </div>

            <div className={`flex justify-between text-xs font-bold transition-colors ${flashingFuel === 'diag' ? 'text-red-500 animate-pulse' : 'text-sky-400'}`}>
              <span>♝ DIAG</span><span className="text-white">{contingents.diag}</span>
            </div>
            <div className={`w-full bg-slate-900 h-2.5 rounded-full overflow-hidden border transition-all ${flashingFuel === 'diag' ? 'border-red-500 ring-2 ring-red-500/50' : 'border-transparent'}`}>
              <div className={`fuel-bar h-full transition-all ${flashingFuel === 'diag' ? 'bg-red-500' : 'bg-sky-500'}`} style={{ width: `${(contingents.diag / 50) * 100}%` }} />
            </div>

            <div className={`flex justify-between text-xs font-bold transition-colors ${flashingFuel === 'knight' ? 'text-red-500 animate-pulse' : 'text-indigo-400'}`}>
              <span>♞ KNIGHT</span><span className="text-white">{contingents.knight}</span>
            </div>
            <div className={`w-full bg-slate-900 h-2.5 rounded-full overflow-hidden border transition-all ${flashingFuel === 'knight' ? 'border-red-500 ring-2 ring-red-500/50' : 'border-transparent'}`}>
              <div className={`fuel-bar h-full transition-all ${flashingFuel === 'knight' ? 'bg-red-500' : 'bg-indigo-500'}`} style={{ width: `${(contingents.knight / 50) * 100}%` }} />
            </div>
          </div>
        </div>
        <div className="flex flex-col items-center gap-3">
          <div className="text-[10px] font-black text-white/40 uppercase tracking-widest">Chronostasis</div>
          <button 
            onClick={toggleFreeze} 
            disabled={status !== GameStatus.PLAYING || targetStack.length > 0} 
            className={`relative flex items-center justify-center rounded-2xl border-4 transition-all w-40 h-40 text-6xl ${isFrozen ? 'bg-blue-600 border-white scale-105' : (targetStack.length > 0 ? 'bg-slate-900 border-slate-800 opacity-50 grayscale' : 'bg-slate-800 border-slate-600')}`}
          >
            <div className="absolute bottom-0 left-0 right-0 bg-blue-400 opacity-20" style={{ height: `${(freezeTime / MAX_FREEZE_TIME) * 100}%` }} />
            <span>⏳</span><span className="absolute text-xl font-black bottom-3 right-3 text-white drop-shadow-md">{Math.ceil(freezeTime)}s</span>
          </button>
        </div>
        <div className="mt-auto flex gap-3 bg-black/40 px-4 py-3 rounded-xl border border-white/10 items-center justify-center">
            <span className="text-[10px] text-white/60 uppercase tracking-widest font-black">Buffer</span>
            <div className="flex gap-2">{[0, 1, 2].map(i => <div key={i} className={`w-4 h-4 rounded-full border-2 border-white/20 transition-all ${targetStack.length > i ? 'bg-blue-400 border-white shadow-[0_0_12px_#3b82f6]' : 'bg-transparent opacity-10'}`} />)}</div>
        </div>
      </div>

      {/* GAME BOARD */}
      <div className="flex-1 h-full flex items-center justify-center p-8 bg-slate-900/50 relative">
        <div className={`relative border-8 ${isFrozen ? 'border-blue-500 shadow-[0_0_50px_rgba(59,130,246,0.3)]' : slowMotionTime > 0 ? 'border-violet-500 shadow-[0_0_50px_rgba(139,92,246,0.3)]' : 'border-amber-900'} shadow-2xl bg-amber-200 aspect-square transition-all duration-500`} style={{ width: 'min(85vw, 85vh)' }}>
          <div className="grid w-full h-full relative overflow-hidden" style={{ gridTemplateColumns: `repeat(${gridSize}, 1fr)`, gridTemplateRows: `repeat(${gridSize}, 1fr)` }}>
            {Array.from({ length: gridSize * gridSize }).map((_, idx) => {
              const x = idx % gridSize, y = Math.floor(idx / gridSize), pos = { x, y };
              const isDark = (x + y) % 2 === 1, isPlayer = isSamePos(pos, playerPos), exit = isSamePos(pos, exitPos), start = isSamePos(pos, startPos);
              const enemy = enemies.find(e => isSamePos(e.pos, pos)), trap = traps.find(t => isSamePos(t.pos, pos)), coin = coins.find(c => isSamePos(c.pos, pos)), fuel = fuels.find(f => isSamePos(f.pos, pos)), wall = walls.find(w => isSamePos(w.pos, pos)), slowMo = slowMos.find(s => isSamePos(s.pos, pos));
              const stackIdx = targetStack.findIndex(tp => isSamePos(tp, pos));
              
              const isInitializing = status === GameStatus.INITIALIZING;

              return (
                <div key={`${x}-${y}`} onPointerDown={() => handlePointerDown(pos)} onPointerUp={() => handlePointerUp(pos)} className={`relative grid-cell flex items-center justify-center aspect-square ${isDark ? COLORS.BOARD_DARK : COLORS.BOARD_LIGHT} ${wall ? COLORS.WALL + ' wall-texture' : ''}`}>
                  {errorCell && isSamePos(pos, errorCell) && <div className="absolute inset-0 z-[100] border-4 border-red-500 rounded-full error-pulse pointer-events-none" />}
                  
                  {start && !wall && (
                    <div className={`absolute inset-0 flex items-center justify-center transition-all duration-300 ${isInitializing ? 'entrance-highlight bg-white/100 z-[85]' : 'bg-slate-400/20'}`}>
                       {isInitializing && <span className="text-3xl drop-shadow-xl z-[86]">🚪</span>}
                    </div>
                  )}
                  {exit && !wall && (
                    <div className={`absolute inset-0 flex items-center justify-center ${isInitializing ? 'exit-highlight z-[81]' : 'z-40'}`}>
                       <span style={{ fontSize: `${40/gridSize}vh` }}>⛩️</span>
                    </div>
                  )}
                  {stackIdx !== -1 && !isPlayer && !wall && <div className={`absolute inset-0 flex items-center justify-center z-10 pointer-events-none rounded-full border-2 border-dashed ${stackIdx === 0 ? 'bg-blue-500/30 border-blue-400 target-indicator' : 'border-blue-400/40 opacity-40'}`} />}
                  {trap && !wall && isTrapsVisible && !isFrozen && (
                    <div className="absolute inset-0 flex items-center justify-center z-10 pointer-events-none">
                       <div className="absolute trap-range-indicator pointer-events-none" style={{ width: `${(trap.radius! * 2 + 1) * 100}%`, height: `${(trap.radius! * 2 + 1) * 100}%`, borderRadius: '2px' }} />
                       <span className="text-red-600 font-black relative" style={{ fontSize: `${30/gridSize}vh` }}>⚠️<span className="absolute -top-1 -right-1 text-[min(3vw,2vh)] bg-red-600 text-white rounded-full w-4 h-4 flex items-center justify-center border border-white/40 shadow-sm leading-none" style={{ fontSize: `${12/gridSize}vh` }}>{trap.radius}</span></span>
                    </div>
                  )}
                  {coin && !wall && <span className="text-yellow-500 animate-bounce" style={{ fontSize: `${25/gridSize}vh` }}>●</span>}
                  {slowMo && !wall && <span className="text-violet-500 slow-mo-item" style={{ fontSize: `${25/gridSize}vh` }}>★</span>}
                  {fuel && !wall && <div className="absolute inset-0 flex items-center justify-center"><span className={`drop-shadow-sm fuel-anim ${fuel.type === 'FUEL_ORTHO' ? 'text-emerald-500' : fuel.type === 'FUEL_DIAG' ? 'text-sky-500' : 'text-indigo-500'}`} style={{ fontSize: `${20/gridSize}vh` }}>{fuel.type === 'FUEL_ORTHO' ? '♜' : fuel.type === 'FUEL_DIAG' ? '♝' : '♞'}</span></div>}
                  
                  {enemy && !wall && (
                    <div className={`absolute inset-0 flex flex-col items-center justify-center drop-shadow-md transition-all duration-300 ${isInitializing ? 'z-[82] enemy-highlight-init' : 'z-20'} ${enemy.canSeePlayer ? 'rage-mode' : ''} ${enemy.color === 'WHITE' ? 'text-slate-100' : 'text-slate-900'}`}>
                       <span style={{ fontSize: `${40/gridSize}vh` }}>{enemy.color === 'WHITE' ? PIECE_SYMBOLS_WHITE[enemy.subType!] : PIECE_SYMBOLS_BLACK[enemy.subType!]}</span>
                    </div>
                  )}
                  
                  {isPlayer && (
                    <span 
                      className={`absolute inset-0 flex items-center justify-center font-bold player-anim transition-all duration-300 ${isInitializing ? 'z-[90] text-blue-400 spawn-highlight' : 'z-30 text-blue-600'}`} 
                      style={{ fontSize: `${50/gridSize}vh` }}
                    >
                      웃
                      {isInitializing && (
                        <div className="absolute inset-0 rounded-full bg-blue-400/30 animate-ping pointer-events-none" />
                      )}
                    </span>
                  )}
                </div>
              );
            })}
            {explosions.map(exp => {
              const cellSize = 100 / gridSize;
              return <div key={exp.id} className="absolute explosion-overlay z-50 pointer-events-none" style={{ left: `${(exp.pos.x - exp.radius) * cellSize}%`, top: `${(exp.pos.y - exp.radius) * cellSize}%`, width: `${(exp.radius * 2 + 1) * cellSize}%`, height: `${(exp.radius * 2 + 1) * cellSize}%`, borderRadius: '0' }} />;
            })}
          </div>
          {status === GameStatus.INITIALIZING && <div className="absolute inset-0 bg-black/60 flex flex-col items-center justify-center z-[80] pointer-events-none backdrop-blur-sm"><div className="text-white text-[12rem] font-black drop-shadow-2xl">{countdown}</div></div>}
        </div>
      </div>

      {/* SHOP OVERLAY */}
      {status === GameStatus.SHOP && (
        <div className="fixed inset-0 bg-black/90 z-[150] flex items-center justify-center backdrop-blur-md">
          <div className="shop-modal bg-slate-900 p-10 rounded-[3rem] border-4 border-amber-500/50 max-w-2xl w-full mx-4 shadow-[0_0_100px_rgba(245,158,11,0.2)]">
            <div className="text-center mb-8">
              <h2 className="text-5xl font-black text-amber-500 italic tracking-tighter mb-2">ZONE OUTPOST</h2>
              <p className="text-amber-200/60 font-bold tracking-widest uppercase text-sm">Convert resources to hardware upgrades</p>
            </div>

            <div className="grid grid-cols-2 gap-4 mb-10">
              {SHOP_ITEMS.map(item => {
                const canAfford = score >= item.cost;
                let isMaxed = false;
                if (item.type === 'reserves') {
                  isMaxed = contingents[item.id as keyof Contingents] >= MAX_CONTINGENT;
                } else if (item.type === 'life') {
                  isMaxed = lives >= MAX_LIVES;
                }

                return (
                  <button 
                    key={item.id}
                    onClick={() => handleShopPurchase(item)}
                    disabled={!canAfford || isMaxed}
                    className={`p-6 rounded-3xl border-2 flex flex-col items-center gap-2 transition-all active:scale-95 group ${
                      isMaxed 
                        ? 'border-white/5 bg-white/5 grayscale cursor-not-allowed opacity-40' 
                        : canAfford 
                          ? 'border-amber-500/30 bg-amber-500/5 hover:bg-amber-500/10 hover:border-amber-500/60' 
                          : 'border-red-500/20 bg-red-500/5 grayscale opacity-60'
                    }`}
                  >
                    <span className="text-4xl drop-shadow-md group-hover:scale-110 transition-transform">{item.icon}</span>
                    <span className="font-black text-white text-sm">{item.name}</span>
                    <div className={`mt-2 px-3 py-1 rounded-full font-black text-xs ${canAfford ? 'bg-amber-500 text-black' : 'bg-red-500/20 text-red-400'}`}>
                      {isMaxed ? 'MAXED' : `${item.cost} COINS`}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col gap-4">
              <div className="flex justify-between items-center px-4">
                <span className="text-amber-500/60 font-black text-xs uppercase tracking-widest">Available Credits</span>
                <span className="text-2xl font-black text-white">{score} ●</span>
              </div>
              <button 
                onClick={startLevelFromShop}
                className="w-full bg-amber-500 text-black py-4 rounded-2xl font-black text-xl hover:bg-amber-400 transition-all transform active:scale-95 shadow-xl shadow-amber-900/20"
              >
                PROCEED TO NEXT ZONE
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FULL SCREEN LEVEL TRANSITION OVERLAY */}
      {status === GameStatus.LEVEL_UP && (
        <div className="fixed inset-0 z-[200] flex flex-col items-center justify-center pointer-events-none backdrop-blur-xl bg-slate-950/95">
          <div className="flex flex-col items-center gap-2 level-up-text">
            <span className="text-white/40 font-black tracking-widest uppercase text-2xl">Zone Connection Established</span>
            <h1 className="text-white text-[10vw] font-black italic tracking-tighter drop-shadow-2xl leading-none">LEVEL {level}</h1>
            <div className="h-1 w-[20vw] bg-blue-500 rounded-full mt-4 shadow-[0_0_20px_#3b82f6]" />
            <span className="text-blue-400 font-bold tracking-widest uppercase mt-8 text-xl animate-pulse">Syncing Grid...</span>
          </div>
        </div>
      )}

      {status === GameStatus.GAME_OVER && (
        <div className="fixed inset-0 bg-black/95 z-[100] flex items-center justify-center backdrop-blur-md">
          <div className="bg-slate-900 p-12 rounded-3xl border-4 border-red-500/50 text-center max-w-lg w-full mx-4 shadow-[0_0_100px_rgba(239,68,68,0.3)]">
            <h2 className="text-6xl font-black text-red-500 mb-2 italic tracking-tighter">GAME OVER</h2>
            <div className="flex flex-col gap-6 mb-10 mt-8">
              <div className="flex justify-between text-2xl text-white/40 border-b border-white/5 pb-2"><span>LEVEL</span><span className="font-black text-white">{level}</span></div>
              <div className="flex justify-between text-2xl text-white/40 border-b border-white/5 pb-2"><span>RESOURCES</span><span className="font-black text-amber-400">{score}</span></div>
            </div>
            <button onClick={restartGame} className="w-full bg-white text-black py-4 rounded-xl font-black text-xl hover:bg-blue-500 hover:text-white transition-all transform active:scale-95 shadow-xl">REBOOT</button>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
