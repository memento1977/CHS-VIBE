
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

const App: React.FC = () => {
  // Game State
  const [level, setLevel] = useState(1);
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(INITIAL_LIVES);
  const [status, setStatus] = useState<GameStatus>(GameStatus.INITIALIZING);
  const [countdown, setCountdown] = useState(5);
  const [gridSize, setGridSize] = useState(BASE_GRID_SIZE);
  const [tick, setTick] = useState(0);
  const [isTrapsVisible, setIsTrapsVisible] = useState(false);
  const [isBlinking, setIsBlinking] = useState(false);
  const [explosions, setExplosions] = useState<Explosion[]>([]);
  const [deathReason, setDeathReason] = useState<DeathReason | null>(null);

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

  // Interaction Refs
  const lastClickRef = useRef<{ time: number; pos: Position | null }>({ time: 0, pos: null });
  const longPressTimerRef = useRef<number | null>(null);

  // Refs for logic to avoid stale closures in intervals
  const stateRef = useRef({ playerPos, targetStack, enemies, traps, coins, fuels, status, tick, level, gridSize, exitPos, startPos, countdown, isTrapsVisible, lives, isFrozen, contingents });
  stateRef.current = { playerPos, targetStack, enemies, traps, coins, fuels, status, tick, level, gridSize, exitPos, startPos, countdown, isTrapsVisible, lives, isFrozen, contingents };

  // Freeze Timer Management
  useEffect(() => {
    const freezeInterval = setInterval(() => {
      if (status !== GameStatus.PLAYING) return;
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
  }, [isFrozen, status]);

  // Helper to trigger error feedback
  const triggerErrorFeedback = useCallback((type: 'ortho' | 'diag' | 'knight', pos: Position) => {
    setErrorCell(pos);
    setFlashingFuel(type);
    setTimeout(() => {
      setErrorCell(null);
      setFlashingFuel(null);
    }, 600);
  }, []);

  // Helper to find a safe random position
  const findSafePosition = useCallback((size: number, traps: Entity[], exit: Position, enemies: Entity[], random: SeededRandom): Position => {
    let attempts = 0;
    while (attempts < 1000) {
      const p = {
        x: Math.floor(random.next() * size),
        y: Math.floor(random.next() * size)
      };
      if (isSamePos(p, exit)) { attempts++; continue; }
      if (traps.some(t => isSamePos(t.pos, p))) { attempts++; continue; }
      const nearEnemy = enemies.some(e => Math.abs(e.pos.x - p.x) <= 1 && Math.abs(e.pos.y - p.y) <= 1);
      if (nearEnemy) { attempts++; continue; }
      return p;
    }
    return { x: 0, y: 0 };
  }, []);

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
        const newSafePos = findSafePosition(
          stateRef.current.gridSize,
          stateRef.current.traps,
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
  }, [findSafePosition]);

  // Trigger Explosion logic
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
    }, 400);
  }, [handleDamage]);

  // Initialize Level
  const initLevel = useCallback((lvl: number) => {
    const config = getLevelConfig(lvl);
    const random = new SeededRandom(lvl);
    
    setGridSize(config.gridSize);
    setCountdown(5);
    setStatus(GameStatus.INITIALIZING);
    setExplosions([]);
    setTargetStack([]);
    setDeathReason(null);
    setIsFrozen(false);
    
    let ePos = config.fixedExit || getRandomBorderPosition(config.gridSize, () => random.next());
    setExitPos(ePos);

    const newTraps: Entity[] = [];
    while (newTraps.length < config.trapCount) {
      const p = { 
        x: Math.floor(random.next() * config.gridSize), 
        y: Math.floor(random.next() * config.gridSize) 
      };
      if (!isSamePos(p, ePos) && !newTraps.some(t => isSamePos(t.pos, p))) {
        newTraps.push({ id: generateID(), type: 'TRAP', pos: p, radius: Math.floor(random.next() * 3) + 1 });
      }
    }
    setTraps(newTraps);

    const newCoins: Entity[] = [];
    while (newCoins.length < config.coinCount) {
      const p = { 
        x: Math.floor(random.next() * config.gridSize), 
        y: Math.floor(random.next() * config.gridSize) 
      };
      if (!isSamePos(p, ePos) && !newTraps.some(t => isSamePos(t.pos, p)) && !newCoins.some(c => isSamePos(c.pos, p))) {
        newCoins.push({ id: generateID(), type: 'COIN', pos: p });
      }
    }
    setCoins(newCoins);

    // Fuel Spawning (3-5 per level)
    const newFuels: Entity[] = [];
    const fuelTypes: ('FUEL_ORTHO' | 'FUEL_DIAG' | 'FUEL_KNIGHT')[] = ['FUEL_ORTHO', 'FUEL_DIAG', 'FUEL_KNIGHT'];
    const fuelCount = random.nextInt(3, 5);
    while (newFuels.length < fuelCount) {
      const p = { 
        x: Math.floor(random.next() * config.gridSize), 
        y: Math.floor(random.next() * config.gridSize) 
      };
      if (!isSamePos(p, ePos) && !newTraps.some(t => isSamePos(t.pos, p)) && !newCoins.some(c => isSamePos(c.pos, p)) && !newFuels.some(f => isSamePos(f.pos, p))) {
        newFuels.push({ id: generateID(), type: random.pick(fuelTypes), pos: p });
      }
    }
    setFuels(newFuels);

    const newEnemies: Entity[] = [];
    let attempts = 0;
    while (newEnemies.length < config.enemyCount && attempts < 100) {
      attempts++;
      const type = random.pick(config.enemyTypes);
      let p: Position;
      let color: 'WHITE' | 'BLACK' = random.next() > 0.5 ? 'WHITE' : 'BLACK';
      let orientation: Direction = color === 'BLACK' ? Direction.S : Direction.N;

      p = { x: Math.floor(random.next() * config.gridSize), y: Math.floor(random.next() * config.gridSize) };

      if (!isSamePos(p, ePos) && !newTraps.some(t => isSamePos(t.pos, p)) && !newEnemies.some(e => isSamePos(e.pos, p))) {
        newEnemies.push({ 
          id: generateID(), type: 'ENEMY', subType: type, color, pos: p, orientation, speed: PIECE_SPEEDS[type], lastMoveTick: 0 
        });
      }
    }
    setEnemies(newEnemies);

    const sPos = config.fixedStart || findSafePosition(config.gridSize, newTraps, ePos, newEnemies, random);
    setStartPos(sPos);
    setPlayerPos(sPos);
  }, [findSafePosition]);

  useEffect(() => {
    initLevel(1);
  }, [initLevel]);

  // Main Tick Loop
  useEffect(() => {
    const timer = setInterval(() => {
      const currentStatus = stateRef.current.status;
      if (currentStatus === GameStatus.GAME_OVER || currentStatus === GameStatus.DYING) return;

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
          const cyclePosition = (newTick * TICK_RATE_MS) % TRAP_CYCLE_MS;
          const trapVisibility = cyclePosition < TRAP_VISIBLE_MS;
          if (!frozen) setIsTrapsVisible(trapVisibility);

          // Player Movement
          if (!frozen && newTick % PLAYER_SPEED === 0) {
            const currentStack = stateRef.current.targetStack;
            const currentPlr = stateRef.current.playerPos;
            const fuel = stateRef.current.contingents;
            
            if (currentStack.length > 0) {
              const currentTgt = currentStack[0];
              const dx = currentTgt.x - currentPlr.x;
              const dy = currentTgt.y - currentPlr.y;
              const absDx = Math.abs(dx);
              const absDy = Math.abs(dy);

              let consumedOrtho = 0;
              let consumedDiag = 0;
              let consumedKnight = 0;
              let nextPlr = { ...currentPlr };

              // Knight Jump Detection
              const isKnightJump = (absDx === 2 && absDy === 1) || (absDx === 1 && absDy === 2);
              
              if (isKnightJump) {
                if (fuel.knight > 0) {
                  nextPlr = { ...currentTgt };
                  consumedKnight = 1;
                } else {
                  // If out of knight fuel, can't jump, trigger flash feedback
                  triggerErrorFeedback('knight', currentTgt);
                  setTargetStack([]);
                  return newTick;
                }
              } else {
                // Regular Step
                const stepX = Math.sign(dx);
                const stepY = Math.sign(dy);
                nextPlr = { x: currentPlr.x + stepX, y: currentPlr.y + stepY };
                
                if (stepX !== 0 && stepY !== 0) {
                  if (fuel.diag > 0) {
                    consumedDiag = 1;
                  } else {
                    triggerErrorFeedback('diag', currentTgt);
                    setTargetStack([]);
                    return newTick;
                  }
                } else {
                  if (fuel.ortho > 0) {
                    consumedOrtho = 1;
                  } else {
                    triggerErrorFeedback('ortho', currentTgt);
                    setTargetStack([]);
                    return newTick;
                  }
                }
              }

              // Apply consumption and move
              setContingents(prev => ({
                ortho: Math.max(0, prev.ortho - consumedOrtho),
                diag: Math.max(0, prev.diag - consumedDiag),
                knight: Math.max(0, prev.knight - consumedKnight)
              }));

              setPlayerPos(nextPlr);
              if (isSamePos(nextPlr, currentTgt)) {
                setTargetStack(prev => prev.slice(1));
              }

              // Check Fuel Exhaustion
              const nextFuel = {
                ortho: Math.max(0, fuel.ortho - consumedOrtho),
                diag: Math.max(0, fuel.diag - consumedDiag),
                knight: Math.max(0, fuel.knight - consumedKnight)
              };

              if (nextFuel.ortho <= 0 && nextFuel.diag <= 0 && nextFuel.knight <= 0) {
                handleDamage('FUEL_EXHAUSTED');
              }
            }
          }

          // Enemy Movement
          if (!frozen) {
            setEnemies(prevEnemies => {
              let nextEnemies = [...prevEnemies];
              nextEnemies = nextEnemies.map(enemy => {
                if (newTick % (enemy.speed || 10) === 0) {
                  const trapPositions = trapVisibility ? stateRef.current.traps.map(trap => trap.pos) : [];
                  const otherEnemies = nextEnemies.filter(e => e.id !== enemy.id).map(e => e.pos);
                  const forbidden = [stateRef.current.exitPos, ...trapPositions, ...otherEnemies];
                  const action = ChessAI.getNextAction(enemy, stateRef.current.playerPos, stateRef.current.gridSize, forbidden);
                  
                  let movedEnemy = { ...enemy, pos: action.pos, orientation: action.orientation, lastMoveTick: newTick };
                  
                  // Bauern-Umwandlung Check
                  if (movedEnemy.subType === PieceType.PAWN) {
                    const atBottomEdge = movedEnemy.color === 'BLACK' && movedEnemy.pos.y === stateRef.current.gridSize - 1;
                    const atTopEdge = movedEnemy.color === 'WHITE' && movedEnemy.pos.y === 0;
                    if (atBottomEdge || atTopEdge) {
                      movedEnemy.subType = PieceType.QUEEN;
                      movedEnemy.speed = PIECE_SPEEDS[PieceType.QUEEN];
                    }
                  }

                  if (isSamePos(movedEnemy.pos, stateRef.current.playerPos)) handleDamage('ENEMY');
                  return movedEnemy;
                }
                return enemy;
              });
              return nextEnemies;
            });
          }
        }
        return newTick;
      });
    }, TICK_RATE_MS);
    return () => clearInterval(timer);
  }, [handleDamage, triggerErrorFeedback]);

  // Trap and Item Collision
  useEffect(() => {
    const { playerPos, traps, coins, fuels, status, exitPos, isFrozen } = stateRef.current;
    if (status !== GameStatus.PLAYING) return;

    const playerTrap = traps.find(t => isSamePos(t.pos, playerPos));
    if (playerTrap) {
      setTraps(prev => prev.filter(t => t.id !== playerTrap.id));
      triggerExplosion(playerTrap.pos, playerTrap.radius || 1, true);
      return;
    }

    if (isSamePos(playerPos, exitPos)) {
      setLevel(l => {
        const next = l + 1;
        initLevel(next);
        return next;
      });
      return;
    }

    const coinAt = coins.find(c => isSamePos(c.pos, playerPos));
    if (coinAt) {
      setScore(s => s + 1);
      setCoins(prev => prev.filter(c => c.id !== coinAt.id));
    }

    const fuelAt = fuels.find(f => isSamePos(f.pos, playerPos));
    if (fuelAt) {
      setContingents(prev => ({
        ortho: fuelAt.type === 'FUEL_ORTHO' ? Math.min(MAX_CONTINGENT, prev.ortho + FUEL_RECHARGE_AMOUNT) : prev.ortho,
        diag: fuelAt.type === 'FUEL_DIAG' ? Math.min(MAX_CONTINGENT, prev.diag + FUEL_RECHARGE_AMOUNT) : prev.diag,
        knight: fuelAt.type === 'FUEL_KNIGHT' ? Math.min(MAX_CONTINGENT, prev.knight + FUEL_RECHARGE_AMOUNT) : prev.knight,
      }));
      setFuels(prev => prev.filter(f => f.id !== fuelAt.id));
    }

  }, [tick, triggerExplosion, initLevel]);

  const restartGame = () => {
    setScore(0);
    setLives(INITIAL_LIVES);
    setLevel(1);
    setContingents(INITIAL_CONTINGENTS);
    initLevel(1);
    setFreezeTime(MAX_FREEZE_TIME);
  };

  const handlePointerDown = (pos: Position) => {
    if (status !== GameStatus.PLAYING || isBlinking) return;
    longPressTimerRef.current = window.setTimeout(() => {
      setTargetStack([pos]);
      longPressTimerRef.current = null;
    }, 500);
    const now = Date.now();
    const last = lastClickRef.current;
    if (last.pos && isSamePos(last.pos, pos) && now - last.time < 300) {
      setTargetStack([pos]);
      if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    }
    lastClickRef.current = { time: now, pos };
  };

  const handlePointerUp = (pos: Position) => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
      const now = Date.now();
      const last = lastClickRef.current;
      if (now - last.time < 300) {
        // Validation check for affordability upon adding to stack
        const lastTarget = stateRef.current.targetStack.length > 0 ? stateRef.current.targetStack[stateRef.current.targetStack.length - 1] : stateRef.current.playerPos;
        const dx = Math.abs(pos.x - lastTarget.x);
        const dy = Math.abs(pos.y - lastTarget.y);
        const isKnightJump = (dx === 2 && dy === 1) || (dx === 1 && dy === 2);
        const fuel = stateRef.current.contingents;

        if (isKnightJump && fuel.knight <= 0) {
          triggerErrorFeedback('knight', pos);
          return;
        } else if (!isKnightJump) {
          if (dx !== 0 && dy !== 0 && fuel.diag <= 0) {
            triggerErrorFeedback('diag', pos);
            return;
          }
          if ((dx === 0 || dy === 0) && (dx !== 0 || dy !== 0) && fuel.ortho <= 0) {
            triggerErrorFeedback('ortho', pos);
            return;
          }
        }

         setTargetStack(prev => {
           if (prev.length >= 3) return prev;
           if (prev.length > 0 && isSamePos(prev[prev.length - 1], pos)) return prev;
           if (isSamePos(stateRef.current.playerPos, pos)) return prev;
           return [...prev, pos];
         });
      }
    }
  };

  const toggleFreeze = () => {
    if (status !== GameStatus.PLAYING || (!isFrozen && freezeTime <= 0)) return;
    setIsFrozen(!isFrozen);
  };

  return (
    <div className={`relative h-screen w-screen flex flex-row items-center transition-colors duration-500 overflow-hidden ${isBlinking ? 'bg-red-900' : isFrozen ? 'bg-blue-900/40' : 'bg-slate-950'}`}>
      <style>{`
        .player-anim { animation: idleFloat 1.5s ease-in-out infinite; }
        @keyframes idleFloat { 0%, 100% { transform: scale(1.1); } 50% { transform: scale(1.3); } }
        .grid-cell { min-width: 0; min-height: 0; touch-action: none; }
        .explosion-overlay { animation: explosionBurst 0.4s ease-out forwards; background: radial-gradient(circle, rgba(255,100,0,0.9) 0%, rgba(255,0,0,0.4) 60%, transparent 100%); }
        @keyframes explosionBurst { 0% { transform: scale(0); opacity: 1; } 100% { transform: scale(1); opacity: 0; } }
        .target-indicator { animation: targetPulse 1.2s ease-in-out infinite; }
        @keyframes targetPulse { 0%, 100% { opacity: 0.4; transform: scale(0.6); } 50% { opacity: 0.8; transform: scale(0.9); } }
        .fuel-bar { transition: width 0.3s ease-out; }
        @keyframes errorFlash { 0%, 100% { background-color: transparent; border-color: transparent; } 50% { background-color: rgba(239, 68, 68, 0.4); border-color: #ef4444; } }
        .cell-error { animation: errorFlash 0.3s ease-in-out 2; border: 2px solid transparent; }
        @keyframes barFlash { 0%, 100% { border-color: rgba(255,255,255,0.1); } 50% { border-color: #ef4444; box-shadow: 0 0 10px #ef4444; } }
        .fuel-error { animation: barFlash 0.3s ease-in-out 2; border-width: 2px !important; }
        @keyframes rotateFuel { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        .fuel-anim { animation: rotateFuel 6s linear infinite; display: inline-block; }
        .sidebar { width: 300px; padding: 20px; background: rgba(0,0,0,0.4); height: 100%; border-right: 1px solid rgba(255,255,255,0.1); backdrop-filter: blur(10px); display: flex; flex-direction: column; gap: 24px; z-index: 50; }
      `}</style>

      {/* COMBINED SIDEBAR - LEFT SIDE */}
      <div className="sidebar shrink-0">
        <div className="flex flex-col gap-1">
          <div className="text-3xl font-black text-white drop-shadow-md tracking-tighter">LEVEL {level}</div>
          <div className="text-amber-400 font-bold drop-shadow-md text-xl">SCORE: {score}</div>
        </div>

        {/* LIVES SECTION */}
        <div className="bg-black/40 p-3 rounded-xl border border-white/10 flex flex-col gap-2">
          <div className="text-[10px] font-black text-white/40 uppercase tracking-widest mb-1">Vitality</div>
          <div className="flex gap-2">
            {Array.from({ length: lives }).map((_, i) => (
              <span key={i} className="text-red-500 text-3xl drop-shadow-sm">❤️</span>
            ))}
          </div>
        </div>
        
        {/* FUEL CENTER */}
        <div className="bg-black/60 p-4 rounded-xl border border-white/10 flex flex-col gap-4 min-w-[140px]">
          <div className="text-[10px] font-black text-white/40 uppercase tracking-widest mb-1 border-b border-white/5 pb-1">Move Reserves</div>
          
          <div className={`flex flex-col gap-2 p-2 rounded-lg border border-transparent transition-all ${flashingFuel === 'ortho' ? 'fuel-error' : ''}`}>
            <div className="flex justify-between items-center text-xs font-bold">
               <span className="text-emerald-400">♜ ORTHO</span>
               <span className="text-white">{contingents.ortho}</span>
            </div>
            <div className="w-full bg-slate-900 h-2.5 rounded-full overflow-hidden">
               <div className="fuel-bar bg-emerald-500 h-full shadow-[0_0_8px_rgba(16,185,129,0.5)]" style={{ width: `${(contingents.ortho / 50) * 100}%` }} />
            </div>
          </div>

          <div className={`flex flex-col gap-2 p-2 rounded-lg border border-transparent transition-all ${flashingFuel === 'diag' ? 'fuel-error' : ''}`}>
            <div className="flex justify-between items-center text-xs font-bold">
               <span className="text-sky-400">♝ DIAG</span>
               <span className="text-white">{contingents.diag}</span>
            </div>
            <div className="w-full bg-slate-900 h-2.5 rounded-full overflow-hidden">
               <div className="fuel-bar bg-sky-500 h-full shadow-[0_0_8px_rgba(14,165,233,0.5)]" style={{ width: `${(contingents.diag / 50) * 100}%` }} />
            </div>
          </div>

          <div className={`flex flex-col gap-2 p-2 rounded-lg border border-transparent transition-all ${flashingFuel === 'knight' ? 'fuel-error' : ''}`}>
            <div className="flex justify-between items-center text-xs font-bold">
               <span className="text-indigo-400">♞ KNIGHT</span>
               <span className="text-white">{contingents.knight}</span>
            </div>
            <div className="w-full bg-slate-900 h-2.5 rounded-full overflow-hidden">
               <div className="fuel-bar bg-indigo-500 h-full shadow-[0_0_8px_rgba(99,102,241,0.5)]" style={{ width: `${(contingents.knight / 50) * 100}%` }} />
            </div>
          </div>
        </div>

        {/* FREEZE BUTTON - LARGE */}
        <div className="flex flex-col items-center gap-3">
          <div className="text-[10px] font-black text-white/40 uppercase tracking-widest">Chronostasis Module</div>
          <button
            onClick={toggleFreeze}
            disabled={status !== GameStatus.PLAYING || (!isFrozen && freezeTime <= 0)}
            className={`relative flex items-center justify-center rounded-2xl border-4 transition-all duration-300 shadow-2xl w-40 h-40 text-6xl ${isFrozen ? 'bg-blue-600 border-white scale-105 shadow-blue-500/40' : 'bg-slate-800 border-slate-600 hover:border-blue-400'}`}
          >
            <div className="absolute bottom-0 left-0 right-0 bg-blue-400 opacity-20" style={{ height: `${(freezeTime / MAX_FREEZE_TIME) * 100}%` }} />
            <span>⏳</span>
            <div className="absolute inset-0 border-2 border-white/5 rounded-2xl pointer-events-none" />
            <span className="absolute text-xl font-black bottom-3 right-3 text-white drop-shadow-md">{Math.ceil(freezeTime)}s</span>
          </button>
        </div>

        {/* TARGET STACK STATUS */}
        <div className="mt-auto flex gap-3 bg-black/40 px-4 py-3 rounded-xl border border-white/10 items-center justify-center">
            <span className="text-[10px] text-white/60 uppercase tracking-widest font-black">Input Buffer</span>
            <div className="flex gap-2">
              {[0, 1, 2].map(i => (
                  <div key={i} className={`w-4 h-4 rounded-full border-2 border-white/20 transition-all ${targetStack.length > i ? 'bg-blue-400 border-white shadow-[0_0_12px_rgba(96,165,250,0.8)]' : 'bg-transparent opacity-10'}`} />
              ))}
            </div>
        </div>
      </div>

      {/* GAME BOARD AREA */}
      <div className="flex-1 h-full flex items-center justify-center p-8 bg-slate-900/50 relative">
        <div 
          className={`relative border-8 ${isFrozen ? 'border-blue-500 shadow-[0_0_50px_rgba(59,130,246,0.3)]' : 'border-amber-900'} shadow-2xl bg-amber-200 aspect-square transition-all duration-500`}
          style={{ width: 'min(85vw, 85vh)' }}
        >
          <div 
            className="grid w-full h-full relative"
            style={{ 
              gridTemplateColumns: `repeat(${gridSize}, 1fr)`,
              gridTemplateRows: `repeat(${gridSize}, 1fr)`
            }}
          >
            {Array.from({ length: gridSize * gridSize }).map((_, idx) => {
              const x = idx % gridSize;
              const y = Math.floor(idx / gridSize);
              const pos = { x, y };
              const isDark = (x + y) % 2 === 1;
              const isPlayer = isSamePos(pos, playerPos);
              const exit = isSamePos(pos, exitPos);
              const start = isSamePos(pos, startPos);
              const enemy = enemies.find(e => isSamePos(e.pos, pos));
              const trap = traps.find(t => isSamePos(t.pos, pos));
              const coin = coins.find(c => isSamePos(c.pos, pos));
              const fuel = fuels.find(f => isSamePos(f.pos, pos));
              const stackIdx = targetStack.findIndex(tp => isSamePos(tp, pos));
              const isError = errorCell && isSamePos(pos, errorCell);

              return (
                <div 
                  key={`${x}-${y}`}
                  onPointerDown={() => handlePointerDown(pos)}
                  onPointerUp={() => handlePointerUp(pos)}
                  className={`relative grid-cell flex items-center justify-center aspect-square transition-all duration-300 ${isDark ? COLORS.BOARD_DARK : COLORS.BOARD_LIGHT} ${isFrozen ? 'opacity-90' : ''} ${isError ? 'cell-error' : ''}`}
                >
                  {start && <div className="absolute inset-0 bg-slate-400/20" />}
                  {exit && <span className="text-[min(8vw,5vh)] opacity-80" style={{ fontSize: `${40/gridSize}vh` }}>⛩️</span>}
                  
                  {stackIdx !== -1 && !isPlayer && (
                    <div className={`absolute inset-0 flex items-center justify-center z-10 pointer-events-none rounded-full border-2 border-dashed ${stackIdx === 0 ? 'bg-blue-500/30 border-blue-400 target-indicator' : 'border-blue-400/40 opacity-40'}`} />
                  )}

                  {trap && (isTrapsVisible || isFrozen) && <span className="text-red-600 font-black animate-pulse z-10" style={{ fontSize: `${30/gridSize}vh` }}>⚠️</span>}
                  
                  {coin && <span className="text-yellow-500 animate-bounce" style={{ fontSize: `${25/gridSize}vh` }}>●</span>}

                  {fuel && (
                    <div className="absolute inset-0 flex items-center justify-center">
                      <span className={`drop-shadow-sm fuel-anim ${fuel.type === 'FUEL_ORTHO' ? 'text-emerald-500' : fuel.type === 'FUEL_DIAG' ? 'text-sky-500' : 'text-indigo-500'}`} style={{ fontSize: `${20/gridSize}vh` }}>
                        {fuel.type === 'FUEL_ORTHO' ? '♜' : fuel.type === 'FUEL_DIAG' ? '♝' : '♞'}
                      </span>
                    </div>
                  )}

                  {enemy && (
                    <div className={`absolute inset-0 flex flex-col items-center justify-center z-20 ${enemy.color === 'WHITE' ? 'text-slate-100' : 'text-slate-900'} drop-shadow-md`}>
                      <span style={{ fontSize: `${40/gridSize}vh` }}>{enemy.color === 'WHITE' ? PIECE_SYMBOLS_WHITE[enemy.subType!] : PIECE_SYMBOLS_BLACK[enemy.subType!]}</span>
                    </div>
                  )}

                  {isPlayer && <span className="absolute inset-0 flex items-center justify-center z-30 text-blue-600 font-bold player-anim" style={{ fontSize: `${50/gridSize}vh` }}>웃</span>}
                </div>
              );
            })}

            {explosions.map(exp => {
              const cellSize = 100 / gridSize;
              return (
                <div key={exp.id} className="absolute explosion-overlay z-50 pointer-events-none rounded-full"
                  style={{
                    left: `${(exp.pos.x - exp.radius) * cellSize}%`,
                    top: `${(exp.pos.y - exp.radius) * cellSize}%`,
                    width: `${(exp.radius * 2 + 1) * cellSize}%`,
                    height: `${(exp.radius * 2 + 1) * cellSize}%`
                  }}
                />
              );
            })}
          </div>

          {status === GameStatus.INITIALIZING && (
            <div className="absolute inset-0 bg-black/60 flex flex-col items-center justify-center z-40 pointer-events-none backdrop-blur-sm">
              <div className="text-white text-[12rem] font-black drop-shadow-2xl scale-anim">{countdown}</div>
              <div className="text-white/40 uppercase tracking-[2em] font-bold">Calibration</div>
            </div>
          )}
        </div>
      </div>

      {status === GameStatus.GAME_OVER && (
        <div className="fixed inset-0 bg-black/95 z-[100] flex items-center justify-center backdrop-blur-md">
          <div className="bg-slate-900 p-12 rounded-3xl border-4 border-red-500/50 text-center max-w-lg w-full mx-4 shadow-[0_0_100px_rgba(239,68,68,0.3)]">
            <h2 className="text-6xl font-black text-red-500 mb-2 italic tracking-tighter">MISSION FAILED</h2>
            {deathReason === 'FUEL_EXHAUSTED' && <p className="text-red-400/80 mb-6 uppercase text-sm tracking-widest font-black">Inertia Lockdown: Energy Depleted</p>}
            <div className="flex flex-col gap-6 mb-10 mt-8">
              <div className="flex justify-between text-2xl text-white/40 border-b border-white/5 pb-2"><span>LEVEL</span><span className="font-black text-white">{level}</span></div>
              <div className="flex justify-between text-2xl text-white/40 border-b border-white/5 pb-2"><span>RESOURCES</span><span className="font-black text-amber-400">{score}</span></div>
            </div>
            <button onClick={restartGame} className="w-full bg-white text-black py-4 rounded-xl font-black text-xl hover:bg-blue-500 hover:text-white transition-all transform active:scale-95 shadow-xl">INITIATE REBOOT</button>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
