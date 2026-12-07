'use strict';

(() => {
  const $ = id => document.getElementById(id);
  const board = $('board');
  const chooser = $('chooser');
  const notice = $('notice');
  const storagePrefix = 'pocket-2048.v1.';
  const format = new Intl.NumberFormat('ru-RU');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const themes = {
    paper: { name: 'Газетный', page: '#faf4e9', colors: ['#f0d7b4','#d68150','#a73d28'] },
    night: { name: 'Ночной', page: '#14242a', colors: ['#446c7b','#9ad5b6','#edae50'] },
    table: { name: 'Настольный', page: '#edf3e6', colors: ['#e8e7a9','#accf94','#366341'] }
  };
  function read(key) {
    try { return JSON.parse(localStorage.getItem(storagePrefix + key)); }
    catch { return null; }
  }
  function write(key, value) {
    try { localStorage.setItem(storagePrefix + key, JSON.stringify(value)); }
    catch { /* The current session remains playable without persistent storage. */ }
  }

  const saved = read('game');
  let game = Puzzle2048.isSavedGame(saved) ? saved : null;
  const savedBest = () => {
    const value = read('best');
    return Number.isSafeInteger(value) && value >= 0 ? value : 0;
  };
  let best = Math.max(savedBest(), game?.score || 0);
  let active = false;
  let forcedNotice = false;
  let pointer = null;
  let demoValue = 16;
  let demoTimer;

  function save() {
    write('game', game);
    best = Math.max(best, game.score, savedBest());
    write('best', best);
  }
  function updateScores() {
    $('score').textContent = format.format(game?.score || 0);
    $('best').textContent = format.format(best);
    $('cover-record').hidden = !best;
    $('cover-record').textContent = 'Ваш рекорд — ' + format.format(best);
  }
  window.addEventListener('storage', event => {
    if (event.key === storagePrefix + 'best') {
      best = Math.max(best, savedBest());
      updateScores();
    }
  });

  for (const [key, theme] of Object.entries(themes)) {
    const button = document.createElement('button');
    const sample = document.createElement('span');
    sample.className = 'sample';
    sample.setAttribute('aria-hidden', 'true');
    theme.colors.forEach(color => {
      const chip = document.createElement('i');
      chip.style.background = color;
      sample.append(chip);
    });
    button.className = 'theme-option';
    button.dataset.key = key;
    button.setAttribute('aria-label', theme.name);
    button.append(sample, theme.name);
    button.addEventListener('click', () => {
      applyTheme(key);
      write('theme', key);
      chooser.close();
    });
    $('theme-list').append(button);
  }
  function applyTheme(key) {
    if (!Object.hasOwn(themes, key)) key = 'paper';
    document.documentElement.dataset.theme = key;
    document.querySelector('meta[name="theme-color"]').content = themes[key].page;
    for (const button of $('theme-list').children) {
      button.setAttribute('aria-pressed', String(button.dataset.key === key));
    }
  }
  applyTheme(read('theme'));
  $('theme-button').onclick = () => {
    chooser.showModal();
    chooser.querySelector('[aria-pressed="true"]').focus();
  };
  chooser.querySelector('[data-close]').onclick = () => chooser.close();
  chooser.onclick = event => {
    if (event.target !== chooser) return;
    const rect = chooser.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) chooser.close();
  };

  function drawDemo() {
    for (const id of ['demo-a', 'demo-b', 'demo-result']) {
      const number = id === 'demo-result' ? demoValue * 2 : demoValue;
      $(id).textContent = number;
      $(id).dataset.value = number;
    }
    $('demo').setAttribute('aria-label', 'Попробовать сложение. ' + demoValue + ' плюс ' + demoValue + ' равно ' + demoValue * 2);
  }
  drawDemo();
  $('demo').onclick = () => {
    if (demoTimer) return;
    const duration = reduceMotion.matches ? 0 : 210;
    if (duration) {
      ['demo-a','demo-b'].forEach((id, i) => {
        $(id).animate([{opacity:1}, {transform:'translate(' + (i ? '-65%' : '65%') + ', 115%)', opacity:0}], {duration, easing:'ease-in', fill:'forwards'});
      });
    }
    demoTimer = setTimeout(() => {
      demoTimer = null;
      demoValue = demoValue >= 128 ? 2 : demoValue * 2;
      drawDemo();
      $('demo').getAnimations({subtree:true}).forEach(animation => animation.cancel());
      if (duration) $('demo-result').animate([{scale:1.10},{scale:1}], {duration:180});
      $('live').textContent = $('demo').getAttribute('aria-label');
    }, duration);
  };

  function place(element, index) {
    element.style.gridArea = (Math.floor(index / 4) + 1) + ' / ' + (index % 4 + 1);
  }
  const wells = Array.from({length:16}, (_, index) => {
    const well = document.createElement('div');
    well.className = 'well';
    well.setAttribute('aria-hidden','true');
    place(well, index);
    board.append(well);
    return well;
  });
  function tile(value, index, ghost = false) {
    const element = document.createElement('span');
    element.className = 'tile';
    element.dataset.value = value;
    const digits = String(value).length;
    element.dataset.digits = digits > 4 ? 'long' : digits;
    element.textContent = value;
    if (ghost) element.setAttribute('aria-hidden','true');
    else element.setAttribute('aria-label', 'Ряд ' + (Math.floor(index / 4) + 1) + ', столбец ' + (index % 4 + 1) + ', ' + value);
    place(element, index);
    board.append(element);
    return element;
  }
  function render(movement, spawned) {
    board.querySelectorAll('.tile').forEach(element => element.remove());
    const animate = movement && !reduceMotion.matches;
    const merged = new Set(movement?.merges);
    const stride = animate ? wells[1].offsetLeft - wells[0].offsetLeft : 0;
    function travel(element, from, to) {
      const x = (from % 4 - to % 4) * stride;
      const y = (Math.floor(from / 4) - Math.floor(to / 4)) * stride;
      return element.animate([{transform:'translate(' + x + 'px,' + y + 'px)'},{transform:'none'}], {duration:100, easing:'ease-out'});
    }
    game.board.forEach((value, index) => {
      if (!value) return;
      const element = tile(value, index);
      if (!animate) return;
      if (merged.has(index) || index === spawned) {
        const frames = merged.has(index) ? [{opacity:0},{opacity:1,transform:'scale(1.09)',offset:.4},{transform:'none'}] :
          [{opacity:0,transform:'scale(.7)'},{opacity:1,transform:'none'}];
        element.animate(frames, {duration:130, delay:90, fill:'backwards', easing:'ease-out'});
      } else {
        const shift = movement.moves.find(move => move.to === index);
        if (shift && shift.from !== index) travel(element, shift.from, index);
      }
    });
    if (animate) {
      movement.moves.filter(move => merged.has(move.to)).forEach(move => {
        const ghost = tile(move.value, move.to, true);
        const animation = travel(ghost, move.from, move.to);
        animation.onfinish = () => ghost.remove();
      });
    }
    updateScores();
  }

  function showNotice(title, message, actions, forced = false) {
    forcedNotice = forced;
    $('notice-title').textContent = title;
    $('notice-text').textContent = message;
    $('notice-actions').replaceChildren();
    actions.forEach(([label, run], index) => {
      const button = document.createElement('button');
      button.className = index ? 'secondary' : 'primary';
      button.textContent = label;
      button.onclick = () => {
        notice.close();
        forcedNotice = false;
        if (run) run();
      };
      $('notice-actions').append(button);
    });
    notice.showModal();
  }
  notice.addEventListener('cancel', event => { if (forcedNotice) event.preventDefault(); });
  function newGame() {
    game = Puzzle2048.newGame();
    save();
    render();
    board.focus({preventScroll:true});
  }
  function checkOutcome() {
    if (!game.continued && game.board.some(value => value >= 2048)) {
      showNotice('Вы собрали 2048!', 'Можно продолжить эту партию и собрать 4096.', [
        ['Продолжить', () => { game.continued = true; save(); checkOutcome(); }],
        ['Новая игра', newGame]
      ], true);
    } else if (Puzzle2048.isOver(game.board)) {
      showNotice('Ходы закончились', 'Ваш счёт — ' + format.format(game.score) + '. Рекорд — ' + format.format(best) + '.', [
        ['Сыграть ещё', newGame], ['На главную', goHome]
      ], true);
    }
  }
  function route() {
    if (notice.open) notice.close();
    if (chooser.open) chooser.close();
    forcedNotice = false;
    pointer = null;
    active = location.hash === '#play';
    $('cover').hidden = active;
    $('game').hidden = !active;
    $('home-button').disabled = !active;
    $('start').textContent = game && !Puzzle2048.isOver(game.board) ? 'Продолжить игру' : 'Начать игру';
    updateScores();
    if (active) {
      if (!game) newGame();
      else render();
      board.focus({preventScroll:true});
      checkOutcome();
    }
    window.scrollTo(0,0);
  }
  function goHome() { location.hash = 'home'; }
  $('home-button').onclick = goHome;
  $('start').onclick = () => {
    if (game && Puzzle2048.isOver(game.board)) game = null;
    location.hash = 'play';
  };
  $('restart').onclick = () => showNotice('Начать заново?', 'Текущая партия закончится. Ваш рекорд сохранится.', [
    ['Вернуться к игре'], ['Начать заново', newGame]
  ]);
  $('help').onclick = () => showNotice('Как играть', 'Проведите по полю или нажмите стрелку на клавиатуре. Все плитки сдвинутся в выбранную сторону. Две одинаковые соединятся, а их сумма добавится к счёту. Соберите 2048!', [['Понятно']]);
  function move(direction) {
    if (!active || notice.open || chooser.open) return;
    const result = Puzzle2048.slide(game.board, direction);
    if (!result.changed) return;
    game.board = result.board;
    game.score += result.points;
    const spawned = Puzzle2048.spawn(game.board);
    save();
    render(result, spawned);
    $('live').textContent = 'Счёт ' + format.format(game.score) + '. Новая плитка ' + game.board[spawned] + ', ряд ' + (Math.floor(spawned / 4) + 1) + ', столбец ' + (spawned % 4 + 1) + '.';
    checkOutcome();
  }
  const keys = {ArrowLeft:'left', ArrowRight:'right', ArrowUp:'up', ArrowDown:'down'};
  document.addEventListener('keydown', event => {
    if (!active || notice.open || chooser.open || event.altKey || event.ctrlKey || event.metaKey || !Object.hasOwn(keys,event.key)) return;
    event.preventDefault();
    move(keys[event.key]);
  });
  board.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    pointer = {id:event.pointerId, x:event.clientX, y:event.clientY};
    board.setPointerCapture(event.pointerId);
  });
  board.addEventListener('pointerup', event => {
    if (pointer?.id !== event.pointerId) return;
    const dx = event.clientX - pointer.x;
    const dy = event.clientY - pointer.y;
    pointer = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) return;
    move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
  });
  board.addEventListener('lostpointercapture', event => { if (pointer?.id === event.pointerId) pointer = null; });
  window.addEventListener('hashchange', route);
  route();
})();
