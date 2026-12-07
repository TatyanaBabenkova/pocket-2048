'use strict';

const Puzzle2048 = (() => {
  const directions = ['left', 'right', 'up', 'down'];

  function lineIndex(direction, line, step) {
    if (direction === 'right') return line * 4 + 3 - step;
    if (direction === 'up') return step * 4 + line;
    if (direction === 'down') return (3 - step) * 4 + line;
    return line * 4 + step;
  }

  function slide(board, direction) {
    const next = Array(16).fill(0);
    const moves = [];
    const merges = [];
    let points = 0;
    for (let line = 0; line < 4; line++) {
      const occupied = [];
      for (let step = 0; step < 4; step++) {
        const index = lineIndex(direction, line, step);
        if (board[index]) occupied.push(index);
      }
      let output = 0;
      for (let i = 0; i < occupied.length; i++) {
        const from = occupied[i];
        const to = lineIndex(direction, line, output++);
        const value = board[from];
        moves.push({ from, to, value });
        if (i + 1 < occupied.length && board[occupied[i + 1]] === value) {
          moves.push({ from: occupied[++i], to, value });
          next[to] = value * 2;
          points += next[to];
          merges.push(to);
        } else {
          next[to] = value;
        }
      }
    }
    return { board: next, changed: next.some((v, i) => v !== board[i]), points, moves, merges };
  }

  function spawn(board, random = Math.random) {
    const empty = [];
    board.forEach((value, i) => { if (!value) empty.push(i); });
    if (!empty.length) return -1;
    const index = empty[Math.floor(random() * empty.length)];
    board[index] = random() < 0.9 ? 2 : 4;
    return index;
  }

  function newGame() {
    const board = Array(16).fill(0);
    spawn(board);
    spawn(board);
    return { board, score: 0, continued: false };
  }

  function isOver(board) {
    return !board.includes(0) && !directions.some(direction => slide(board, direction).changed);
  }

  function isSavedGame(value) {
    return value && Array.isArray(value.board) && value.board.length === 16 &&
      value.board.every(n => Number.isSafeInteger(n) && (n === 0 || (n >= 2 && Number.isInteger(Math.log2(n))))) &&
      value.board.some(Boolean) && Number.isSafeInteger(value.score) && value.score >= 0 &&
      typeof value.continued === 'boolean';
  }

  return { slide, spawn, newGame, isOver, isSavedGame };
})();
