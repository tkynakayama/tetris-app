"use client";

import { useEffect, useState, useCallback } from "react";

const ROWS = 20;
const COLS = 10;
const DROP_INTERVAL_BASE = 800; // レベル1の落下速度(ms)
const SOFT_DROP_INTERVAL = 60; // ↓押しっぱなし時

// -1: 空, 0〜6: テトリミノの種類
type Cell = -1 | 0 | 1 | 2 | 3 | 4 | 5 | 6;
type Board = Cell[][];

type ShapeMatrix = number[][];

type PieceType = 0 | 1 | 2 | 3 | 4 | 5 | 6;

interface Piece {
  type: PieceType;
  rotation: number;
  x: number;
  y: number;
}

type LastAction = "none" | "move" | "rotate" | "drop";

// テトリミノ定義（4x4 行列）
const TETROMINOS: ShapeMatrix[] = [
  // 0: I
  [
    [0, 0, 0, 0],
    [1, 1, 1, 1],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ],
  // 1: O
  [
    [0, 1, 1, 0],
    [0, 1, 1, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ],
  // 2: T
  [
    [0, 1, 0, 0],
    [1, 1, 1, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ],
  // 3: L
  [
    [0, 0, 1, 0],
    [1, 1, 1, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ],
  // 4: J
  [
    [1, 0, 0, 0],
    [1, 1, 1, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ],
  // 5: S
  [
    [0, 1, 1, 0],
    [1, 1, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ],
  // 6: Z
  [
    [1, 1, 0, 0],
    [0, 1, 1, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ],
];

const COLORS = [
  "#00ffff", // I
  "#ffff33", // O
  "#b266ff", // T
  "#ff9900", // L
  "#3366ff", // J
  "#33cc33", // S
  "#ff3366", // Z
];

function createEmptyBoard(): Board {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(-1) as Cell[]);
}

function rotateMatrix(matrix: ShapeMatrix): ShapeMatrix {
  const size = matrix.length;
  const result: ShapeMatrix = Array.from({ length: size }, () =>
    Array(size).fill(0),
  );
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      result[x][size - 1 - y] = matrix[y][x];
    }
  }
  return result;
}

function getRotatedShape(type: PieceType, rotation: number): ShapeMatrix {
  let shape = TETROMINOS[type];
  for (let i = 0; i < rotation; i++) {
    shape = rotateMatrix(shape);
  }
  return shape;
}

function randomPiece(): Piece {
  const type = Math.floor(Math.random() * 7) as PieceType;
  return {
    type,
    rotation: 0,
    x: 3,
    y: 0,
  };
}

function checkCollision(board: Board, piece: Piece): boolean {
  const shape = getRotatedShape(piece.type, piece.rotation);
  const size = shape.length;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (shape[y][x]) {
        const boardX = piece.x + x;
        const boardY = piece.y + y;

        if (
          boardX < 0 ||
          boardX >= COLS ||
          boardY >= ROWS ||
          (boardY >= 0 && board[boardY][boardX] !== -1)
        ) {
          return true;
        }
      }
    }
  }
  return false;
}

function mergePiece(board: Board, piece: Piece): Board {
  const newBoard = board.map((row) => [...row]) as Board;
  const shape = getRotatedShape(piece.type, piece.rotation);
  const size = shape.length;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (shape[y][x]) {
        const boardX = piece.x + x;
        const boardY = piece.y + y;
        if (
          boardY >= 0 &&
          boardY < ROWS &&
          boardX >= 0 &&
          boardX < COLS
        ) {
          newBoard[boardY][boardX] = piece.type;
        }
      }
    }
  }
  return newBoard;
}

function clearLines(board: Board): { board: Board; cleared: number } {
  const newBoard: Board = [];
  let cleared = 0;

  for (let y = 0; y < ROWS; y++) {
    if (board[y].every((cell) => cell !== -1)) {
      cleared++;
    } else {
      newBoard.push(board[y]);
    }
  }

  while (newBoard.length < ROWS) {
    newBoard.unshift(Array(COLS).fill(-1) as Cell[]);
  }

  return { board: newBoard, cleared };
}

// 簡易Tスピン判定
function detectTSpin(
  board: Board,
  piece: Piece,
  lastAction: LastAction,
): boolean {
  if (piece.type !== 2 || lastAction !== "rotate") return false; // Tミノかつ直前が回転

  const shape = getRotatedShape(piece.type, piece.rotation);
  const centerX = piece.x + 1; // Tの中心は(1,1)想定
  const centerY = piece.y + 1;

  const isFilled = (x: number, y: number): boolean => {
    // 盤面外は埋まっている扱い
    if (x < 0 || x >= COLS || y >= ROWS) return true;
    if (y < 0) return false;

    // 既存ブロック
    if (board[y][x] !== -1) return true;

    // 現在のピース自身
    const localX = x - piece.x;
    const localY = y - piece.y;
    if (
      localX >= 0 &&
      localX < shape.length &&
      localY >= 0 &&
      localY < shape.length &&
      shape[localY][localX]
    ) {
      return true;
    }

    return false;
  };

  const corners = [
    [centerX - 1, centerY - 1],
    [centerX + 1, centerY - 1],
    [centerX - 1, centerY + 1],
    [centerX + 1, centerY + 1],
  ] as const;

  let filledCount = 0;
  for (const [x, y] of corners) {
    if (isFilled(x, y)) filledCount++;
  }

  // 3つ以上角が埋まっていたらTスピンとみなす簡易判定
  return filledCount >= 3;
}

export default function Home() {
  const [board, setBoard] = useState<Board>(() => createEmptyBoard());
  const [current, setCurrent] = useState<Piece>(() => randomPiece());
  const [nextPiece, setNextPiece] = useState<Piece>(() => randomPiece());
  const [score, setScore] = useState(0);
  const [lines, setLines] = useState(0);
  const [level, setLevel] = useState(1);
  const [combo, setCombo] = useState(-1); // -1: コンボなし
  const [gameOver, setGameOver] = useState(false);
  const [isSoftDropping, setIsSoftDropping] = useState(false);
  const [lastAction, setLastAction] = useState<LastAction>("none");

  const currentInterval = isSoftDropping
    ? SOFT_DROP_INTERVAL
    : Math.max(120, DROP_INTERVAL_BASE - (level - 1) * 70);

  const resetGame = useCallback(() => {
    setBoard(createEmptyBoard());
    setCurrent(randomPiece());
    setNextPiece(randomPiece());
    setScore(0);
    setLines(0);
    setLevel(1);
    setCombo(-1);
    setGameOver(false);
    setLastAction("none");
    setIsSoftDropping(false);
  }, []);

  // ピースを固定してスコア処理など
  const handleLock = useCallback(
    (piece: Piece, boardState: Board): Piece | null => {
      const merged = mergePiece(boardState, piece);
      const { board: clearedBoard, cleared } = clearLines(merged);
      const isTSpin = detectTSpin(boardState, piece, lastAction);

      setBoard(clearedBoard);

      if (cleared > 0) {
        // コンボ更新
        setCombo((prev) => {
          const nextCombo = prev < 0 ? 0 : prev + 1;

          const baseScore = cleared * 100;
          let bonus = nextCombo * 50;

          if (isTSpin) {
            bonus += cleared >= 1 ? 400 : 100;
          }

          setScore((s) => s + baseScore + bonus);

          setLines((prevLines) => {
            const total = prevLines + cleared;
            const newLevel = 1 + Math.floor(total / 10);
            setLevel(newLevel);
            return total;
          });

          return nextCombo;
        });
      } else {
        // 行消しなし
        setCombo(-1);
        if (isTSpin) {
          setScore((s) => s + 100); // ミニボーナス
        }
      }

      setLastAction("none");

      const incoming = nextPiece;
      const newNext = randomPiece();
      setNextPiece(newNext);

      if (checkCollision(clearedBoard, incoming)) {
        setGameOver(true);
        return null;
      }

      return incoming;
    },
    [lastAction, nextPiece],
  );

  // ▼ ここから：スマホボタンでも使う共通操作関数

  const moveHorizontal = useCallback(
    (dir: -1 | 1) => {
      if (gameOver) return;
      setCurrent((prev) => {
        const moved: Piece = { ...prev, x: prev.x + dir };
        if (!checkCollision(board, moved)) {
          setLastAction("move");
          return moved;
        }
        return prev;
      });
    },
    [board, gameOver],
  );

  const softDropStep = useCallback(() => {
    if (gameOver) return;
    setCurrent((prev) => {
      const moved: Piece = { ...prev, y: prev.y + 1 };
      if (!checkCollision(board, moved)) {
        setLastAction("move");
        return moved;
      }
      return prev;
    });
  }, [board, gameOver]);

  const rotateWithKick = useCallback(() => {
    if (gameOver) return;
    setCurrent((prev) => {
      const rotated: Piece = {
        ...prev,
        rotation: (prev.rotation + 1) % 4,
      };

      const tests: Piece[] = [
        rotated,
        { ...rotated, x: rotated.x + 1 },
        { ...rotated, x: rotated.x - 1 },
        { ...rotated, x: rotated.x + 2 },
        { ...rotated, x: rotated.x - 2 },
      ];

      const valid = tests.find((p) => !checkCollision(board, p));
      if (valid) {
        setLastAction("rotate");
        return valid;
      }
      return prev;
    });
  }, [board, gameOver]);

  const hardDrop = useCallback(() => {
    if (gameOver) return;
    setCurrent((prev) => {
      let dropPiece: Piece = { ...prev };
      while (
        !checkCollision(board, { ...dropPiece, y: dropPiece.y + 1 })
      ) {
        dropPiece = { ...dropPiece, y: dropPiece.y + 1 };
      }
      setLastAction("drop");
      const next = handleLock(dropPiece, board);
      return next ?? prev;
    });
  }, [board, gameOver, handleLock]);

  // 自動落下
  useEffect(() => {
    if (gameOver) return;

    const timer = setInterval(() => {
      setCurrent((prev) => {
        const moved: Piece = { ...prev, y: prev.y + 1 };

        if (!checkCollision(board, moved)) {
          return moved;
        }

        const next = handleLock(prev, board);
        return next ?? prev;
      });
    }, currentInterval);

    return () => clearInterval(timer);
  }, [board, gameOver, currentInterval, handleLock]);

  // キー操作（PC向け）
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "r" || e.key === "R") {
        resetGame();
        return;
      }

      if (gameOver) return;

      if (e.key === "ArrowDown") {
        setIsSoftDropping(true);
      }

      if (e.key === "ArrowLeft") {
        moveHorizontal(-1);
      } else if (e.key === "ArrowRight") {
        moveHorizontal(1);
      } else if (e.key === "ArrowDown") {
        softDropStep();
      } else if (e.key === "ArrowUp") {
        rotateWithKick();
      } else if (e.key === " ") {
        e.preventDefault();
        hardDrop();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === "ArrowDown") {
        setIsSoftDropping(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, [
    gameOver,
    resetGame,
    moveHorizontal,
    softDropStep,
    rotateWithKick,
    hardDrop,
  ]);

  // 描画用の盤面（固定ブロック＋現在のピース）
  const renderBoard: Board = (() => {
    const temp = board.map((row) => [...row]) as Board;
    const shape = getRotatedShape(current.type, current.rotation);
    const size = shape.length;

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (shape[y][x]) {
          const boardX = current.x + x;
          const boardY = current.y + y;
          if (
            boardY >= 0 &&
            boardY < ROWS &&
            boardX >= 0 &&
            boardX < COLS
          ) {
            temp[boardY][boardX] = current.type;
          }
        }
      }
    }
    return temp;
  })();

  const nextShape = getRotatedShape(nextPiece.type, nextPiece.rotation);

  return (
    <main className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-800 flex items-center justify-center text-white">
      <div className="flex flex-col gap-4 md:gap-6 w-full max-w-4xl px-3 py-4 md:px-0 md:py-0">
        <div className="flex flex-col md:flex-row gap-6 md:gap-8 bg-white/5 backdrop-blur-lg rounded-3xl p-4 md:p-7 shadow-2xl border border-white/10">
          {/* メインボード */}
          <div className="flex flex-col items-center">
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-wide mb-1">
              TETRIS<span className="text-sky-400">風</span>ゲーム
            </h1>
            <p className="text-[10px] md:text-xs text-slate-300 mb-3 text-center hidden md:block">
              ← →：左右 ／ ↓：ソフトドロップ ／ ↑：回転＋壁キック ／
              Space：ハードドロップ ／ R：リスタート
            </p>

            <div
              className="rounded-2xl p-2 md:p-3 shadow-inner bg-slate-900/80 border border-slate-700/80"
              style={{
                display: "grid",
                gridTemplateColumns: `repeat(${COLS}, 24px)`,
                gap: "2px",
              }}
            >
              {renderBoard.map((row, y) =>
                row.map((cell, x) => (
                  <div
                    key={`${y}-${x}`}
                    className="rounded-lg"
                    style={{
                      width: 24,
                      height: 24,
                      background:
                        cell === -1
                          ? "radial-gradient(circle at 30% 30%, #1f2933, #020617)"
                          : COLORS[cell],
                      boxShadow:
                        cell === -1
                          ? "inset 0 0 4px rgba(15,23,42,0.8)"
                          : "0 0 8px rgba(255,255,255,0.45)",
                      border:
                        cell === -1
                          ? "1px solid #020617"
                          : "1px solid rgba(15,23,42,0.6)",
                    }}
                  />
                )),
              )}
            </div>

            {gameOver && (
              <div className="mt-4 text-center space-y-2">
                <p className="text-2xl font-black text-red-400 drop-shadow">
                  GAME OVER
                </p>
                <p className="text-[11px] text-slate-300">
                  Rキー または リセットボタンで もう一度！
                </p>
              </div>
            )}
          </div>

          {/* サイドパネル */}
          <div className="flex flex-col gap-4 md:gap-5 min-w-[170px]">
            <div className="bg-slate-900/80 rounded-2xl p-3 md:p-4 border border-slate-700/80 shadow-lg">
              <p className="text-xs font-semibold text-slate-300 mb-1">
                SCORE
              </p>
              <p className="text-3xl md:text-4xl font-extrabold tracking-widest">
                {score}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="bg-slate-900/80 rounded-2xl p-3 border border-slate-700/80 shadow-lg">
                <p className="text-xs font-semibold text-slate-300 mb-1">
                  LEVEL
                </p>
                <p className="text-2xl font-bold text-sky-400">{level}</p>
              </div>
              <div className="bg-slate-900/80 rounded-2xl p-3 border border-slate-700/80 shadow-lg">
                <p className="text-xs font-semibold text-slate-300 mb-1">
                  LINES
                </p>
                <p className="text-2xl font-bold text-emerald-400">
                  {lines}
                </p>
              </div>
            </div>

            <div className="bg-slate-900/80 rounded-2xl p-4 border border-slate-700/80 shadow-lg">
              <p className="text-xs font-semibold text-slate-300 mb-2">
                NEXT
              </p>
              <div
                className="rounded-xl bg-slate-950/80 border border-slate-700/80 p-2 mx-auto"
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(4, 18px)",
                  gap: "2px",
                }}
              >
                {nextShape.map((row, y) =>
                  row.map((v, x) => (
                    <div
                      key={`${y}-${x}`}
                      style={{
                        width: 18,
                        height: 18,
                        background: v ? COLORS[nextPiece.type] : "#020617",
                        borderRadius: 6,
                        boxShadow: v
                          ? "0 0 6px rgba(148,163,253,0.6)"
                          : "inset 0 0 4px rgba(15,23,42,0.9)",
                      }}
                    />
                  )),
                )}
              </div>
            </div>

            <div className="bg-slate-900/80 rounded-2xl p-4 border border-slate-700/80 shadow-lg flex flex-col gap-2">
              <button
                className="w-full px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:bg-emerald-500 text-sm font-semibold text-slate-900 transition-colors"
                onClick={resetGame}
              >
                ゲームをリセット（R）
              </button>
              <p className="text-[10px] text-slate-400 leading-relaxed">
                レベルは{" "}
                <span className="font-semibold text-emerald-300">
                  10ラインごと
                </span>{" "}
                に上がります。Tスピンや連続ライン消しで
                <span className="font-semibold text-sky-300">
                  ボーナススコア
                </span>
                も入ります。
              </p>
            </div>
          </div>
        </div>

        {/* ▼ スマホ用 操作ボタン */}
        <div className="md:hidden flex flex-col items-center gap-2">
          <p className="text-[10px] text-slate-300">
            スマホ操作：タップで移動・回転・ドロップ
          </p>
          <div className="flex flex-col gap-2">
            <div className="flex justify-center gap-3">
              <button
                className="w-14 h-14 rounded-full bg-sky-500 active:bg-sky-400 shadow-md text-xs font-semibold"
                onClick={rotateWithKick}
              >
                回転
              </button>
              <button
                className="w-14 h-14 rounded-full bg-fuchsia-500 active:bg-fuchsia-400 shadow-md text-[11px] font-semibold"
                onClick={hardDrop}
              >
                落下
              </button>
            </div>
            <div className="flex justify-center gap-3">
              <button
                className="w-14 h-14 rounded-full bg-slate-700 active:bg-slate-600 shadow-md text-xl"
                onClick={() => moveHorizontal(-1)}
              >
                ←
              </button>
              <button
                className="w-14 h-14 rounded-full bg-slate-700 active:bg-slate-600 shadow-md text-xl"
                onClick={softDropStep}
              >
                ↓
              </button>
              <button
                className="w-14 h-14 rounded-full bg-slate-700 active:bg-slate-600 shadow-md text-xl"
                onClick={() => moveHorizontal(1)}
              >
                →
              </button>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
