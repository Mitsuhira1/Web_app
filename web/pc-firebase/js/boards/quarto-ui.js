// DOM controls share the projected positions of the physical pieces and pockets.
// The core still supplies every move and seat; this adapter only presents its view.
(() => {
  let match = null;
  let imported = null;
  let createScene = null;

  function leave() {
    const previous = match;
    match = null;
    previous?.scene?.dispose();
  }

  function loadScene(context) {
    if (context.loading) return;
    context.loading = true;
    if (!imported) imported = import('./quarto-scene.mjs').then(module => module.createQuartoScene);
    imported.then(factory => {
      createScene = factory;
      // A room or a game can be left while the module is downloading.
      if (match === context && S.screen === 'play' && cur?.id === 'quarto') context.api.redraw();
    }).catch(() => {
      context.failed = true;
      imported = null; // a later match can retry after an offline download failure
    });
  }

  function target(group, index) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'quarto-hit';
    if (group === 'rack') button.dataset.quartoRack = index;
    else button.dataset.quartoCell = index;
    button.disabled = true;
    return button;
  }

  function position(node, box) {
    node.style.left = box.x + '%';
    node.style.top = box.y + '%';
    node.style.width = box.w + '%';
    node.style.height = box.h + '%';
  }

  function buildControls(context) {
    const root = document.createElement('div');
    root.className = 'quarto-live';
    const surface = document.createElement('div');
    surface.className = 'quarto-surface';
    surface.setAttribute('aria-hidden', 'true');
    const controls = document.createElement('div');
    controls.className = 'quarto-controls';
    controls.setAttribute('role', 'group');
    controls.setAttribute('aria-label', 'クアルトの盤面と駒');
    const rack = Array.from({length:16}, (_, i) => target('rack', i));
    const cells = Array.from({length:16}, (_, i) => target('cell', i));
    const chosen = document.createElement('span');
    chosen.className = 'quarto-chosen';
    chosen.dataset.quartoChosen = '';
    chosen.setAttribute('role','img');
    controls.append(...cells, ...rack, chosen);
    root.append(surface, controls);
    function highlight(event) {
      const button = event.target.closest('.quarto-hit:enabled');
      if (!button) return;
      if (button.hasAttribute('data-quarto-cell')) context.scene?.setFocus('cell', Number(button.dataset.quartoCell));
      else context.scene?.setFocus('rack', Number(button.dataset.quartoRack));
    }
    function clearHighlight() { context.scene?.setFocus(null); }
    controls.addEventListener('pointerover', highlight);
    controls.addEventListener('pointerout', clearHighlight);
    controls.addEventListener('focusin', highlight);
    controls.addEventListener('focusout', clearHighlight);
    return {root,surface,rack,cells,chosen};
  }

  function layout(nodes, projection) {
    nodes.cells.forEach((node, i) => position(node, projection.cells[i]));
    nodes.rack.forEach((node, i) => position(node, projection.rack[i]));
    position(nodes.chosen, projection.chosen);
  }

  function setTarget(button, id, enabled, present, label) {
    button.hidden = !present;
    button.disabled = !enabled;
    button.classList.toggle('can', enabled);
    button.setAttribute('aria-label', label);
    if (enabled) button.dataset.m = id;
    else delete button.dataset.m;
  }

  function present(context, board, api, pieceName) {
    const {root, rack, cells, chosen} = context.nodes;
    root.dataset.phase = board.phase;
    root.dataset.ready = String(api.canPlay);
    rack.forEach((button, id) => {
      const present = !(board.usedMask & (1 << id));
      const enabled = present && board.phase === 'pick' && api.legal.has(id);
      setTarget(button,id,enabled,present,pieceName(id)+'を渡す');
    });
    cells.forEach((button, id) => {
      const piece = board.board[id];
      const enabled = piece < 0 && board.phase === 'place' && api.legal.has(id);
      const label = (Math.floor(id/4)+1)+'行'+(id%4+1)+'列';
      setTarget(button,id,enabled,true,label+(piece < 0 ? '・空きマス' : '・'+pieceName(piece)));
    });
    chosen.hidden = board.chosenPiece < 0;
    if (!chosen.hidden) chosen.setAttribute('aria-label','渡された駒・'+pieceName(board.chosenPiece));
    if (document.activeElement?.disabled || !api.canPlay) context.scene.setFocus(null);
  }

  function select(context, data, element) {
    const api = context.api;
    const move = Number(data.m);
    if (context !== match || data.m == null || element.disabled || !api.canPlay || !api.legal.has(move)) return;
    api.play(move);
  }

  function render(board, api, matchId, pieceName) {
    if (match?.id !== matchId) {
      leave();
      match = {id:matchId, moves:-1};
    }
    const context = match;
    context.api = api;
    if (context.failed) return false;
    if (!createScene) {
      loadScene(context);
      return false;
    }
    const wrap = document.getElementById('boardwrap');
    if (!context.nodes) context.nodes = buildControls(context);
    const nodes = context.nodes;
    // render() may rebuild the surrounding app on a settings or layout change.
    // Restore the *same* canvas and controls rather than create a new GPU context.
    if (nodes.root.parentNode !== wrap) {
      api.board('', (data, el) => select(context, data, el));
      wrap.append(nodes.root);
    }
    try {
      if (!context.scene) {
        context.scene = createScene(nodes.surface, {
          onLayout: projection => layout(nodes, projection),
          onPickPiece: id => {
            const button = nodes.rack[id];
            if (button && !button.hidden && !button.disabled) button.click();
          },
          onContextLost: () => {
            if (context !== match) return;
            context.failed = true;
            context.scene?.dispose();
            context.scene = null;
            if (S.screen === 'play' && cur?.id === 'quarto') context.api.redraw();
          }
        });
      }
      const next = api.view.moves;
      const reduce = api.reduce || matchMedia('(prefers-reduced-motion: reduce)').matches;
      const animate = context.moves >= 0 && next === context.moves + 1 && !document.hidden;
      const duration = context.scene.update(board, {animate, reduce, speed:api.speed});
      if (duration > 0 && animate && !reduce) {
        api.anim(duration / api.speed);
        api.land(duration / api.speed);
      }
      present(context, board, api, pieceName);
      context.moves = next;
      return true;
    } catch (error) {
      console.warn('[quarto] 3D盤を表示できないため標準盤に切り替えます', error);
      context.failed = true;
      context.scene?.dispose();
      context.scene = null;
      return false;
    }
  }

  window.QuartoBoard3D = {render, leave};
})();
