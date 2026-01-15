
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Position, PieceType, Entity, GameStatus, Direction, Explosion } from './types';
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
  PLAYER_SPEED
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

type DeathReason = 'EXPLOSION' | 'ENEMY' | 'TRAP';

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

  // Interaction Refs
  const lastClickRef = useRef<{ time: number; pos: Position | null }>({ time: 0, pos: null });
  const longPressTimerRef = useRef<number | null>(null);

  // Refs for logic to avoid stale closures in intervals
  const stateRef = useRef({ playerPos, targetStack, enemies, traps, coins, status, tick, level, gridSize, exitPos, startPos, countdown, isTrapsVisible, lives, isFrozen });
  stateRef.current = { playerPos, targetStack, enemies, traps, coins, status, tick, level, gridSize, exitPos, startPos, countdown, isTrapsVisible, lives, isFrozen };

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
        // Recharge rate: 1s freeze time needs 2s real time (0.5s per interval)
        setFreezeTime(prev => Math.min(MAX_FREEZE_TIME, prev + 0.5));
      }
    }, 1000);

    return () => clearInterval(freezeInterval);
  }, [isFrozen, status]);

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
    setIsFrozen(false); // Stop freeze on death
    setTargetStack([]);
    setDeathReason(reason);
    setStatus(GameStatus.DYING);

    setLives(prev => {
      const next = prev - 1;
      return next;
    });

    setTimeout(() => {
      setIsBlinking(false);
      setDeathReason(null);

      if (stateRef.current.lives <= 0) {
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
      if (!isSamePos(p, ePos)) {
        if (!newTraps.some(t => isSamePos(t.pos, p))) {
          newTraps.push({ 
            id: generateID(), 
            type: 'TRAP', 
            pos: p, 
            radius: Math.floor(random.next() * 3) + 1 
          });
        }
      }
    }
    setTraps(newTraps);

    const trapCols = new Set(newTraps.map(t => t.pos.x));
    const pawnSafeCols = Array.from({ length: config.gridSize }, (_, i) => i)
      .filter(col => !trapCols.has(col) && col !== ePos.x);

    const newCoins: Entity[] = [];
    while (newCoins.length < config.coinCount) {
      const p = { 
        x: Math.floor(random.next() * config.gridSize), 
        y: Math.floor(random.next() * config.gridSize) 
      };
      if (!isSamePos(p, ePos) && !newTraps.some(t => isSamePos(t.pos, p))) {
        if (!newCoins.some(c => isSamePos(c.pos, p))) {
          newCoins.push({ id: generateID(), type: 'COIN', pos: p });
        }
      }
    }
    setCoins(newCoins);

    const newEnemies: Entity[] = [];
    let attempts = 0;
    while (newEnemies.length < config.enemyCount && attempts < 100) {
      attempts++;
      const type = random.pick(config.enemyTypes);
      let p: Position;
      let color: 'WHITE' | 'BLACK' = random.next() > 0.5 ? 'WHITE' : 'BLACK';
      let orientation: Direction = color === 'BLACK' ? Direction.S : Direction.N;

      if (type === PieceType.PAWN && pawnSafeCols.length > 0) {
        const x = random.pick(pawnSafeCols);
        const y = color === 'BLACK' ? 1 : config.gridSize - 2;
        p = { x, y };
      } else {
        p = { 
          x: Math.floor(random.next() * config.gridSize), 
          y: Math.floor(random.next() * config.gridSize) 
        };
      }

      if (!isSamePos(p, ePos) && 
          !newTraps.some(t => isSamePos(t.pos, p)) &&
          !newEnemies.some(e => isSamePos(e.pos, p))) {
        newEnemies.push({ 
          id: generateID(), 
          type: 'ENEMY', 
          subType: type, 
          color,
          pos: p, 
          orientation,
          speed: PIECE_SPEEDS[type],
          lastMoveTick: 0 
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
          // If Frozen, we only allow player moves preparation (stack filling), 
          // but we PAUSE actual execution of movement.
          const frozen = stateRef.current.isFrozen;

          const msElapsed = newTick * TICK_RATE_MS;
          const cyclePosition = msElapsed % TRAP_CYCLE_MS;
          const trapVisibility = cyclePosition < TRAP_VISIBLE_MS;
          
          if (!frozen) {
            setIsTrapsVisible(trapVisibility);
          }

          // Player Movement (PAUSED during freeze)
          if (!frozen && newTick % PLAYER_SPEED === 0) {
            const currentStack = stateRef.current.targetStack;
            const currentPlr = stateRef.current.playerPos;
            
            if (currentStack.length > 0) {
              const currentTgt = currentStack[0];
              if (!isSamePos(currentPlr, currentTgt)) {
                const dx = Math.sign(currentTgt.x - currentPlr.x);
                const dy = Math.sign(currentTgt.y - currentPlr.y);
                const nextPlr = { x: currentPlr.x + dx, y: currentPlr.y + dy };
                setPlayerPos(nextPlr);
                
                if (isSamePos(nextPlr, currentTgt)) {
                  setTargetStack(prev => prev.slice(1));
                }
              } else {
                setTargetStack(prev => prev.slice(1));
              }
            }
          }

          // Enemy Movement (PAUSED if frozen)
          if (!frozen) {
            setEnemies(prevEnemies => {
              let nextEnemies = [...prevEnemies];
              nextEnemies = nextEnemies.map(enemy => {
                if (newTick % (enemy.speed || 10) === 0) {
                  const trapPositions = trapVisibility 
                    ? stateRef.current.traps.map(trap => trap.pos) 
                    : [];
                  
                  const otherEnemies = nextEnemies.filter(e => e.id !== enemy.id).map(e => e.pos);
                  const forbidden = [stateRef.current.exitPos, ...trapPositions, ...otherEnemies];

                  const action = ChessAI.getNextAction(
                    enemy,
                    stateRef.current.playerPos,
                    stateRef.current.gridSize,
                    forbidden
                  );
                  
                  let nextType = enemy.subType;
                  if (nextType === PieceType.PAWN) {
                    if (enemy.color === 'BLACK' && action.pos.y === stateRef.current.gridSize - 1) {
                      nextType = PieceType.QUEEN;
                    } else if (enemy.color === 'WHITE' && action.pos.y === 0) {
                      nextType = PieceType.QUEEN;
                    }
                  }

                  const movedEnemy = { 
                    ...enemy, 
                    pos: action.pos, 
                    orientation: action.orientation, 
                    subType: nextType, 
                    lastMoveTick: newTick 
                  };

                  if (isSamePos(action.pos, stateRef.current.playerPos)) {
                    handleDamage('ENEMY');
                  }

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
  }, [handleDamage]);

  // Trap Triggering and Collision
  useEffect(() => {
    const { playerPos, traps, coins, enemies, status, exitPos, isFrozen } = stateRef.current;
    if (status !== GameStatus.PLAYING) return;

    // Check Player-Trap
    const playerTrap = traps.find(t => isSamePos(t.pos, playerPos));
    if (playerTrap) {
      setTraps(prev => prev.filter(t => t.id !== playerTrap.id));
      triggerExplosion(playerTrap.pos, playerTrap.radius || 1, true);
      return;
    }

    // Check Enemy-Trap
    if (!isFrozen) {
      const enemyTrap = traps.find(t => enemies.some(e => isSamePos(t.pos, e.pos)));
      if (enemyTrap) {
        setTraps(prev => prev.filter(t => t.id !== enemyTrap.id));
        triggerExplosion(enemyTrap.pos, enemyTrap.radius || 1, false);
        return;
      }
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

  }, [tick, triggerExplosion, initLevel]);

  const restartGame = () => {
    setScore(0);
    setLives(INITIAL_LIVES);
    setLevel(1);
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
      if (longPressTimerRef.current) {
        clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }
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
    if (status !== GameStatus.PLAYING) return;
    if (!isFrozen && freezeTime <= 0) return;
    setIsFrozen(!isFrozen);
  };

  return (
    <div className={`relative h-screen w-screen flex flex-col items-center justify-center transition-colors duration-500 overflow-hidden ${isBlinking ? 'bg-red-900' : isFrozen ? 'bg-blue-900/40' : 'bg-slate-950'}`}>
      <style>{`
        @keyframes idleFloat {
          0%, 100% { transform: scale(1.1) translateY(0); }
          50% { transform: scale(1.3) translateY(-10%); }
        }
        .player-anim {
          animation: idleFloat 1.5s ease-in-out infinite;
        }
        @keyframes preparingToMove {
          0%, 100% { transform: translate(0,0); }
          25% { transform: translate(-1px, 1px); }
          75% { transform: translate(1px, -1px); }
        }
        .preparing-move {
          animation: preparingToMove 0.1s linear infinite;
        }
        @keyframes aggroPulse {
          0%, 100% { box-shadow: inset 0 0 10px rgba(255, 0, 0, 0.4); }
          50% { box-shadow: inset 0 0 20px rgba(255, 0, 0, 0.8); }
        }
        .aggro-pulse {
          animation: aggroPulse 0.5s ease-in-out infinite;
        }
        .grid-cell {
          min-width: 0;
          min-height: 0;
          touch-action: none;
        }
        @keyframes countdownBounce {
          0%, 100% { transform: scale(1); opacity: 1; }
          50% { transform: scale(1.5); opacity: 0.5; }
        }
        .countdown-anim {
          animation: countdownBounce 1s ease-in-out infinite;
        }
        @keyframes explosionBurst {
          0% { transform: scale(0); opacity: 1; }
          100% { transform: scale(1); opacity: 0; }
        }
        .explosion-overlay {
          animation: explosionBurst 0.4s ease-out forwards;
          background: radial-gradient(circle, rgba(255,100,0,0.9) 0%, rgba(255,0,0,0.4) 60%, transparent 100%);
        }
        @keyframes targetPulse {
          0%, 100% { opacity: 0.4; transform: scale(0.6); }
          50% { opacity: 0.8; transform: scale(0.9); }
        }
        .target-indicator {
          animation: targetPulse 1.2s ease-in-out infinite;
        }
        @keyframes freezeBorder {
          0%, 100% { border-color: rgba(96, 165, 250, 0.4); }
          50% { border-color: rgba(96, 165, 250, 1); }
        }
        .freeze-active {
          animation: freezeBorder 2s ease-in-out infinite;
        }
      `}</style>

      {/* HUD */}
      <div className="absolute top-0 left-0 right-0 p-4 flex justify-between items-start z-30 pointer-events-none">
        <div className="flex flex-col gap-1">
          <div className="text-2xl font-bold text-white drop-shadow-md">Level {level}</div>
          <div className="text-lg text-amber-400 font-semibold drop-shadow-md">Score: {score}</div>
        </div>
        <div className="flex flex-col items-center gap-2">
            <div className="flex gap-2 bg-black/40 px-3 py-1 rounded-full border border-white/20">
                <span className="text-[10px] text-white/60 uppercase tracking-tighter self-center mr-1">Stack</span>
                {[0, 1, 2].map(i => (
                    <div key={i} className={`w-3 h-3 rounded-full border border-white/40 ${targetStack.length > i ? 'bg-blue-400 shadow-[0_0_8px_rgba(96,165,250,0.8)]' : 'bg-transparent opacity-20'}`} />
                ))}
            </div>
            {isFrozen && (
              <div className="text-blue-400 font-black text-xs uppercase animate-pulse">Freeze Protocol Active</div>
            )}
        </div>
        <div className="flex flex-col items-end gap-1">
          <div className="flex gap-1">
            {Array.from({ length: lives }).map((_, i) => (
              <span key={i} className="text-red-500 text-2xl drop-shadow-sm">❤️</span>
            ))}
          </div>
          <div className="text-xs text-slate-400 mt-2">
            Status: {status === GameStatus.INITIALIZING ? <span className="text-blue-400 font-bold uppercase tracking-wider">Scanning</span> : isTrapsVisible ? <span className="text-red-500 font-bold uppercase animate-pulse">Warning</span> : <span className="text-slate-500 uppercase">Stealth</span>}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-6">
        {/* Main Square Container */}
        <div 
          className={`relative border-8 ${isFrozen ? 'border-blue-500 freeze-active' : 'border-amber-900'} shadow-2xl bg-amber-200 aspect-square transition-colors duration-500`}
          style={{ 
            width: 'min(90vw, 75vh)',
          }}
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

              const stackIndex = targetStack.findIndex(tp => isSamePos(tp, pos));
              const isTarget = stackIndex !== -1;

              const isPreparingToMove = !isFrozen && enemy && (tick % (enemy.speed || 10) >= (enemy.speed || 10) - 2);
              const hasAggro = enemy && ChessAI.checkVision(enemy, playerPos, gridSize);

              return (
                <div 
                  key={`${x}-${y}`}
                  onPointerDown={() => handlePointerDown(pos)}
                  onPointerUp={() => handlePointerUp(pos)}
                  className={`relative grid-cell flex items-center justify-center aspect-square overflow-hidden cursor-crosshair transition-all duration-300 ${isDark ? COLORS.BOARD_DARK : COLORS.BOARD_LIGHT} ${hasAggro && !isFrozen ? 'aggro-pulse' : ''} ${isFrozen ? 'opacity-90 grayscale-[0.3]' : ''}`}
                >
                  {start && <div className="absolute inset-0 bg-slate-400/20" />}
                  
                  {exit && (
                    <div className="absolute inset-0 flex items-center justify-center bg-green-500/20">
                      <span className="text-[min(8vw,5vh)] leading-none drop-shadow-lg opacity-80" style={{ fontSize: `${40/gridSize}vh` }}>⛩️</span>
                    </div>
                  )}

                  {isTarget && !isPlayer && (
                    <div className="absolute inset-0 flex items-center justify-center z-10 pointer-events-none">
                      <div className={`rounded-full border-2 border-dashed ${stackIndex === 0 ? 'bg-blue-500/30 border-blue-400 w-3/4 h-3/4 target-indicator shadow-[0_0_15px_rgba(59,130,246,0.5)]' : 'bg-blue-500/10 border-blue-400/40 w-1/2 h-1/2 opacity-60'}`} />
                      <span className="absolute text-[8px] font-bold text-white opacity-40 translate-y-4">{stackIndex + 1}</span>
                    </div>
                  )}

                  {trap && (isTrapsVisible || isFrozen) && (
                    <div className="absolute inset-0 flex items-center justify-center animate-pulse z-10">
                      <div className="flex flex-col items-center">
                         <span className="text-red-600 font-black drop-shadow-sm" style={{ fontSize: `${30/gridSize}vh` }}>⚠️</span>
                      </div>
                    </div>
                  )}

                  {coin && (
                    <div className="absolute inset-0 flex items-center justify-center">
                      <span className="text-yellow-500 animate-bounce" style={{ fontSize: `${25/gridSize}vh` }}>●</span>
                    </div>
                  )}

                  {enemy && (
                    <div className={`absolute inset-0 flex flex-col items-center justify-center z-20 ${enemy.color === 'WHITE' ? 'text-slate-100' : 'text-slate-900'} drop-shadow-md transition-all duration-300 pointer-events-none ${isPreparingToMove ? 'preparing-move' : ''} ${isFrozen ? 'opacity-60 blur-[0.5px]' : ''}`}>
                      <span style={{ fontSize: `${40/gridSize}vh` }}>
                        {enemy.color === 'WHITE' ? PIECE_SYMBOLS_WHITE[enemy.subType!] : PIECE_SYMBOLS_BLACK[enemy.subType!]}
                      </span>
                      {!isFrozen && (
                        <span 
                          className={`${enemy.color === 'WHITE' ? 'text-blue-300' : 'text-purple-600'} font-bold leading-none absolute`} 
                          style={{ 
                            fontSize: `${25/gridSize}vh`,
                            transform: `translate(${
                              enemy.orientation === Direction.N ? '0, -60%' :
                              enemy.orientation === Direction.S ? '0, 60%' :
                              enemy.orientation === Direction.E ? '60%, 0' :
                              enemy.orientation === Direction.W ? '-60%, 0' :
                              enemy.orientation === Direction.NE ? '40%, -40%' :
                              enemy.orientation === Direction.NW ? '-40%, -40%' :
                              enemy.orientation === Direction.SE ? '40%, 40%' :
                              '-40%, 40%'
                            })`
                          }}
                        >
                          {DIRECTION_ARROWS[enemy.orientation!]}
                        </span>
                      )}
                    </div>
                  )}

                  {isPlayer && (
                    <div className="absolute inset-0 flex items-center justify-center z-30 text-blue-600 drop-shadow-lg font-bold player-anim pointer-events-none">
                      <span style={{ fontSize: `${50/gridSize}vh` }}>웃</span>
                    </div>
                  )}
                </div>
              );
            })}

            {explosions.map(exp => {
              const size = exp.radius * 2 + 1;
              const cellSize = 100 / gridSize;
              return (
                <div 
                  key={exp.id}
                  className="absolute explosion-overlay z-50 pointer-events-none rounded-full"
                  style={{
                    left: `${(exp.pos.x - exp.radius) * cellSize}%`,
                    top: `${(exp.pos.y - exp.radius) * cellSize}%`,
                    width: `${size * cellSize}%`,
                    height: `${size * cellSize}%`
                  }}
                />
              );
            })}
          </div>

          {status === GameStatus.INITIALIZING && (
            <div className="absolute inset-0 bg-black/40 flex flex-col items-center justify-center z-40 pointer-events-none">
              <div className="text-white text-9xl font-black drop-shadow-[0_10px_10px_rgba(0,0,0,0.5)] countdown-anim">
                {countdown}
              </div>
              <div className="text-white text-2xl font-bold mt-4 uppercase tracking-widest drop-shadow-lg text-center px-4">
                {lives < INITIAL_LIVES ? "EMERGENCY SAFE SPOTTING" : "Analyze Minefield"}
              </div>
            </div>
          )}

          {status === GameStatus.DYING && (
            <div className="absolute inset-0 z-50 flex flex-col items-center justify-center death-overlay pointer-events-none">
              <div className="bg-red-600 text-white px-8 py-4 rounded-xl shadow-2xl death-text border-4 border-white flex flex-col items-center">
                <span className="text-4xl font-black mb-2 uppercase tracking-tighter">System failure</span>
                <span className="text-xl font-bold opacity-90 border-t border-red-400 pt-2 w-full text-center">
                  {deathReason === 'EXPLOSION' && "Caught in Explosion!"}
                  {deathReason === 'ENEMY' && "Captured by Enemy Piece!"}
                  {deathReason === 'TRAP' && "Triggered Hidden Mine!"}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Freeze / Hourglass Button */}
        <div className="flex flex-col items-center gap-2">
          <button
            onClick={toggleFreeze}
            disabled={status !== GameStatus.PLAYING || (!isFrozen && freezeTime <= 0)}
            className={`
              relative flex items-center justify-center rounded-xl border-4 transition-all duration-300 shadow-xl overflow-hidden
              ${isFrozen ? 'bg-blue-600 border-white scale-110' : 'bg-slate-800 border-slate-600 hover:border-blue-400'}
              disabled:opacity-30 disabled:grayscale
            `}
            style={{ 
              width: 'min(12vw, 8vh)', 
              height: 'min(12vw, 8vh)',
              fontSize: 'min(6vw, 4vh)'
            }}
          >
            {/* Fill logic for recharge/depletion */}
            <div 
              className={`absolute bottom-0 left-0 right-0 transition-all duration-500 pointer-events-none ${isFrozen ? 'bg-blue-400' : 'bg-slate-700'}`}
              style={{ height: `${(freezeTime / MAX_FREEZE_TIME) * 100}%`, opacity: 0.3 }}
            />
            
            <span className={`z-10 ${isFrozen ? 'animate-spin' : ''}`}>⏳</span>
            
            {/* Countdown Overlay */}
            <div className="absolute inset-0 flex items-center justify-center z-20 pointer-events-none">
               <span className="text-white font-black drop-shadow-md opacity-80" style={{ fontSize: '1.2rem' }}>
                  {Math.ceil(freezeTime)}
               </span>
            </div>
          </button>
          <div className="text-[10px] uppercase font-bold text-slate-500 tracking-widest">Freeze</div>
        </div>
      </div>

      {status === GameStatus.GAME_OVER && (
        <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center backdrop-blur-sm">
          <div className="bg-slate-800 p-8 rounded-2xl border-2 border-red-500 text-center max-w-sm w-full mx-4 shadow-2xl">
            <h2 className="text-5xl font-black text-red-500 mb-2">DEFEAT</h2>
            <div className="flex flex-col gap-4 mb-8">
              <div className="flex justify-between text-lg border-b border-slate-700 pb-2">
                <span>Final Level:</span>
                <span className="font-bold text-white">{level}</span>
              </div>
              <div className="flex justify-between text-lg border-b border-slate-700 pb-2">
                <span>Final Score:</span>
                <span className="font-bold text-amber-400">{score}</span>
              </div>
            </div>
            <button 
              onClick={restartGame}
              className="w-full bg-blue-600 hover:bg-blue-500 text-white font-bold py-3 px-6 rounded-lg transition-colors shadow-lg active:scale-95"
            >
              REBOOT SYSTEM
            </button>
          </div>
        </div>
      )}

      {/* Control Help */}
      <div className="mt-6 text-slate-500 text-sm flex flex-col items-center gap-1 z-10">
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-1 text-[10px] md:text-xs">
            <span className="px-1.5 py-0.5 bg-slate-800 border border-slate-700 rounded text-blue-300 font-bold">CLICK</span> 
            <span className="mx-1">Queue Move (Max 3)</span>
          </span>
          <span className="flex items-center gap-1 text-[10px] md:text-xs">
            <span className="px-1.5 py-0.5 bg-slate-800 border border-slate-700 rounded text-red-300 font-bold">DOUBLE / LONG</span> 
            <span className="mx-1">Reset Stack</span>
          </span>
          <span className="flex items-center gap-1 text-[10px] md:text-xs">
            <span className="px-1.5 py-0.5 bg-slate-800 border border-slate-700 rounded text-yellow-300 font-bold">⌛</span> 
            <span className="mx-1">Freeze Protocol</span>
          </span>
        </div>
      </div>
    </div>
  );
};

export default App;
