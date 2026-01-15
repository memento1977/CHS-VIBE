
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Position, PieceType, Entity, GameStatus } from './types';
import { 
  BASE_GRID_SIZE, 
  INITIAL_LIVES, 
  TICK_RATE_MS, 
  TRAP_CYCLE_MS, 
  TRAP_VISIBLE_MS,
  PIECE_SPEEDS,
  PIECE_SYMBOLS,
  COLORS,
  RESET_DELAY_MS
} from './constants';
import { 
  getManhattanDistance, 
  getRandomBorderPosition, 
  isSamePos, 
  getInBounds, 
  generateID 
} from './utils';
import { ChessAI } from './gameLogic';

const App: React.FC = () => {
  // Game State
  const [level, setLevel] = useState(1);
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(INITIAL_LIVES);
  const [status, setStatus] = useState<GameStatus>(GameStatus.PLAYING);
  const [gridSize, setGridSize] = useState(BASE_GRID_SIZE);
  const [tick, setTick] = useState(0);
  const [isTrapsVisible, setIsTrapsVisible] = useState(false);
  const [isBlinking, setIsBlinking] = useState(false);

  // Entities
  const [playerPos, setPlayerPos] = useState<Position>({ x: 0, y: 0 });
  const [startPos, setStartPos] = useState<Position>({ x: 0, y: 0 });
  const [exitPos, setExitPos] = useState<Position>({ x: 0, y: 0 });
  const [enemies, setEnemies] = useState<Entity[]>([]);
  const [traps, setTraps] = useState<Entity[]>([]);
  const [coins, setCoins] = useState<Entity[]>([]);
  const [extraLives, setExtraLives] = useState<Entity[]>([]);

  // Refs for logic to avoid stale closures in intervals
  const stateRef = useRef({ playerPos, enemies, traps, coins, extraLives, status, tick, level, gridSize, exitPos, startPos });
  stateRef.current = { playerPos, enemies, traps, coins, extraLives, status, tick, level, gridSize, exitPos, startPos };

  // Initialize Level
  const initLevel = useCallback((lvl: number) => {
    const size = BASE_GRID_SIZE + Math.floor((lvl - 1) / 5) * 2;
    setGridSize(size);
    
    // Start & Exit
    let sPos = getRandomBorderPosition(size);
    let ePos = getRandomBorderPosition(size);
    while (getManhattanDistance(sPos, ePos) < 8) {
      ePos = getRandomBorderPosition(size);
    }
    
    setStartPos(sPos);
    setPlayerPos(sPos);
    setExitPos(ePos);

    // Traps
    const trapCount = 2 + lvl * 1;
    const newTraps: Entity[] = [];
    while (newTraps.length < trapCount) {
      const p = { x: Math.floor(Math.random() * size), y: Math.floor(Math.random() * size) };
      if (!isSamePos(p, sPos) && !isSamePos(p, ePos)) {
        newTraps.push({ id: generateID(), type: 'TRAP', pos: p });
      }
    }
    setTraps(newTraps);

    // Coins
    const coinCount = 3 + Math.floor(lvl / 2);
    const newCoins: Entity[] = [];
    while (newCoins.length < coinCount) {
      const p = { x: Math.floor(Math.random() * size), y: Math.floor(Math.random() * size) };
      if (!isSamePos(p, sPos) && !isSamePos(p, ePos) && !newTraps.some(t => isSamePos(t.pos, p))) {
        newCoins.push({ id: generateID(), type: 'COIN', pos: p });
      }
    }
    setCoins(newCoins);

    // Enemies
    const enemyCount = Math.min(Math.floor(lvl / 2) + 1, 8);
    const newEnemies: Entity[] = [];
    const availableTypes = [PieceType.PAWN];
    if (lvl >= 2) availableTypes.push(PieceType.ROOK);
    if (lvl >= 4) availableTypes.push(PieceType.BISHOP, PieceType.KNIGHT);
    if (lvl >= 6) availableTypes.push(PieceType.KING);
    if (lvl >= 8) availableTypes.push(PieceType.QUEEN);

    while (newEnemies.length < enemyCount) {
      const p = { x: Math.floor(Math.random() * size), y: Math.floor(Math.random() * size) };
      if (getManhattanDistance(p, sPos) > 4 && !isSamePos(p, ePos)) {
        const type = availableTypes[Math.floor(Math.random() * availableTypes.length)];
        newEnemies.push({ 
          id: generateID(), 
          type: 'ENEMY', 
          subType: type, 
          pos: p, 
          speed: PIECE_SPEEDS[type],
          lastMoveTick: 0 
        });
      }
    }
    setEnemies(newEnemies);
    setStatus(GameStatus.PLAYING);
  }, []);

  useEffect(() => {
    initLevel(1);
  }, [initLevel]);

  // Damage handling
  const handleDamage = useCallback(() => {
    setIsBlinking(true);
    setLives(prev => {
      const next = prev - 1;
      if (next <= 0) {
        setStatus(GameStatus.GAME_OVER);
        return 0;
      }
      return next;
    });
    
    // Reset player after delay
    setTimeout(() => {
      setIsBlinking(false);
      setPlayerPos(stateRef.current.startPos);
    }, RESET_DELAY_MS);
  }, []);

  // Main Tick Loop
  useEffect(() => {
    const timer = setInterval(() => {
      if (stateRef.current.status !== GameStatus.PLAYING) return;

      setTick(t => {
        const newTick = t + 1;
        
        const msElapsed = newTick * TICK_RATE_MS;
        const cyclePosition = msElapsed % TRAP_CYCLE_MS;
        setIsTrapsVisible(cyclePosition < TRAP_VISIBLE_MS);

        setEnemies(prevEnemies => {
          return prevEnemies.map(enemy => {
            if (newTick % (enemy.speed || 10) === 0) {
              const inSight = ChessAI.checkVision(
                enemy.subType!, 
                enemy.pos, 
                stateRef.current.playerPos, 
                stateRef.current.gridSize
              );
              const nextPos = ChessAI.getNextMove(
                enemy.subType!, 
                enemy.pos, 
                stateRef.current.playerPos, 
                stateRef.current.gridSize, 
                inSight,
                [stateRef.current.exitPos]
              );
              
              if (isSamePos(nextPos, stateRef.current.playerPos)) {
                handleDamage();
              }
              
              return { ...enemy, pos: nextPos, lastMoveTick: newTick };
            }
            return enemy;
          });
        });

        return newTick;
      });
    }, TICK_RATE_MS);

    return () => clearInterval(timer);
  }, [handleDamage]);

  // Collision Checking for objects
  useEffect(() => {
    const { playerPos, traps, coins, extraLives, enemies, status, exitPos } = stateRef.current;
    if (status !== GameStatus.PLAYING) return;

    if (isSamePos(playerPos, exitPos)) {
      setLevel(l => {
        const next = l + 1;
        initLevel(next);
        return next;
      });
      return;
    }

    if (traps.some(t => isSamePos(t.pos, playerPos))) {
      handleDamage();
      return;
    }

    if (enemies.some(e => isSamePos(e.pos, playerPos))) {
      handleDamage();
      return;
    }

    const coinAt = coins.find(c => isSamePos(c.pos, playerPos));
    if (coinAt) {
      setScore(s => s + 1);
      setCoins(prev => prev.filter(c => c.id !== coinAt.id));
    }

    const elAt = extraLives.find(l => isSamePos(l.pos, playerPos));
    if (elAt) {
      setLives(l => l + 1);
      setExtraLives(prev => prev.filter(l => l.id !== elAt.id));
    }

  }, [playerPos, initLevel, handleDamage]);

  // Input Handling
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (status !== GameStatus.PLAYING || isBlinking) return;
      
      let nextPos = { ...playerPos };
      switch (e.key) {
        case 'ArrowUp': case 'w': nextPos.y -= 1; break;
        case 'ArrowDown': case 's': nextPos.y += 1; break;
        case 'ArrowLeft': case 'a': nextPos.x -= 1; break;
        case 'ArrowRight': case 'd': nextPos.x += 1; break;
        default: return;
      }
      
      const bounded = getInBounds(nextPos, gridSize);
      setPlayerPos(bounded);
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [playerPos, status, gridSize, isBlinking]);

  const restartGame = () => {
    setScore(0);
    setLives(INITIAL_LIVES);
    setLevel(1);
    initLevel(1);
  };

  return (
    <div className={`relative h-screen w-screen flex flex-col items-center justify-center transition-colors duration-500 ${isBlinking ? 'bg-red-900' : 'bg-slate-950'}`}>
      <style>{`
        @keyframes idleFloat {
          0%, 100% { transform: scale(1.1) translateY(0); }
          50% { transform: scale(1.3) translateY(-10%); }
        }
        .player-anim {
          animation: idleFloat 1.5s ease-in-out infinite;
        }
        .grid-cell {
          /* Prevent layout recalculation by using min-width: 0 and aspect-square */
          min-width: 0;
          min-height: 0;
        }
      `}</style>

      {/* HUD */}
      <div className="absolute top-0 left-0 right-0 p-4 flex justify-between items-start z-30 pointer-events-none">
        <div className="flex flex-col gap-1">
          <div className="text-2xl font-bold text-white drop-shadow-md">Level {level}</div>
          <div className="text-lg text-amber-400 font-semibold drop-shadow-md">Score: {score}</div>
        </div>
        <div className="flex flex-col items-end gap-1">
          <div className="flex gap-1">
            {Array.from({ length: lives }).map((_, i) => (
              <span key={i} className="text-red-500 text-2xl drop-shadow-sm">❤️</span>
            ))}
          </div>
          <div className="text-xs text-slate-400 mt-2">
            Traps: {isTrapsVisible ? <span className="text-red-500 font-bold uppercase animate-pulse">Visible</span> : 'Hidden'}
          </div>
        </div>
      </div>

      {/* Main Square Container */}
      <div 
        className="relative border-8 border-amber-900 shadow-2xl bg-amber-200 aspect-square"
        style={{ 
          width: 'min(90vw, 80vh)',
        }}
      >
        <div 
          className="grid w-full h-full"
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
            const isExit = isSamePos(pos, exitPos);
            const isStart = isSamePos(pos, startPos);
            const enemy = enemies.find(e => isSamePos(e.pos, pos));
            const trap = traps.find(t => isSamePos(t.pos, pos));
            const coin = coins.find(c => isSamePos(c.pos, pos));

            return (
              <div 
                key={`${x}-${y}`}
                className={`relative grid-cell flex items-center justify-center aspect-square overflow-hidden ${isDark ? COLORS.BOARD_DARK : COLORS.BOARD_LIGHT}`}
              >
                {/* Background Indicators */}
                {isStart && <div className="absolute inset-0 bg-slate-400/20" />}
                
                {/* Exit Gate */}
                {isExit && (
                  <div className="absolute inset-0 flex items-center justify-center bg-green-500/20">
                    <span className="text-[min(8vw,5vh)] leading-none drop-shadow-lg opacity-80" style={{ fontSize: `${40/gridSize}vh` }}>⛩️</span>
                  </div>
                )}

                {/* Trap Indicator */}
                {trap && isTrapsVisible && (
                  <div className="absolute inset-0 flex items-center justify-center animate-pulse">
                    <span className="text-[min(6vw,4vh)] opacity-60" style={{ fontSize: `${30/gridSize}vh` }}>⚠️</span>
                  </div>
                )}

                {/* Coin */}
                {coin && (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className="text-yellow-500 animate-bounce" style={{ fontSize: `${25/gridSize}vh` }}>●</span>
                  </div>
                )}

                {/* Enemies */}
                {enemy && (
                  <div className="absolute inset-0 flex items-center justify-center z-10 text-purple-600 drop-shadow-md transition-all duration-300">
                    <span style={{ fontSize: `${45/gridSize}vh` }}>{PIECE_SYMBOLS[enemy.subType!]}</span>
                  </div>
                )}

                {/* Player Character */}
                {isPlayer && (
                  <div className="absolute inset-0 flex items-center justify-center z-20 text-blue-600 drop-shadow-lg font-bold player-anim">
                    <span style={{ fontSize: `${50/gridSize}vh` }}>웃</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Game Over Screen */}
      {status === GameStatus.GAME_OVER && (
        <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center backdrop-blur-sm">
          <div className="bg-slate-800 p-8 rounded-2xl border-2 border-red-500 text-center max-w-sm w-full mx-4 shadow-2xl">
            <h2 className="text-5xl font-black text-red-500 mb-2">DEFEAT</h2>
            <p className="text-slate-300 mb-6">The checkmate was inevitable.</p>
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
              TRY AGAIN
            </button>
          </div>
        </div>
      )}

      {/* Control Help */}
      <div className="mt-6 text-slate-500 text-sm flex gap-4 z-10">
        <span className="flex items-center gap-1">
          <kbd className="px-2 py-0.5 bg-slate-800 border border-slate-700 rounded text-slate-300">WASD</kbd> 
          <span className="mx-1">or</span>
          <kbd className="px-2 py-0.5 bg-slate-800 border border-slate-700 rounded text-slate-300">ARROWS</kbd>
        </span>
      </div>
    </div>
  );
};

export default App;
