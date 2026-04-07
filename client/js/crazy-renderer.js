'use strict';
window.AirPoker = window.AirPoker || {};

AirPoker.CrazyRenderer = (() => {
  const C  = AirPoker.Constants;
  const I  = AirPoker.I18n;
  const { evaluate } = AirPoker.HandEvaluator;

  let _remainderAnimPlayed = false;
  let _prevPhase = null;
  let _newCardsToAnimate = false;   // 只在第一次渲染新发的牌时播放动画

  // ─── 主渲染入口 ───────────────────────────────────────────────────
  function render(state) {
    if (state.phase !== _prevPhase) {
      _remainderAnimPlayed = false;
      // 仅在刚切换到 card_build 阶段时，为新牌播放一次入场动画
      if (state.phase === 'card_build') _newCardsToAnimate = true;
      _prevPhase = state.phase;
    }
    _renderScores(state);
    _renderGameInfo(state);
    _renderAIArea(state);
    _renderPlayerArea(state);
    _newCardsToAnimate = false;  // 动画标志在本次渲染后清除
    _renderPlayedCards(state);
    _renderBettingArea(state);
    _renderActionBar(state);
    _renderRemainderCards(state);
    _renderStaticText(state);
    _renderLog(state);
  }

  // ─── 静态标签文字 ─────────────────────────────────────────────────
  function _renderStaticText(state) {
    _setTextIfExists('player-score-label', I.t('playerScore'));
    _setTextIfExists('ai-score-label',     I.t('aiScore'));
    _setTextIfExists('ai-played-label',    I.t('aiPlayedLabel'));
    _setTextIfExists('player-played-label',I.t('playerPlayedLabel'));
    _setTextIfExists('pot-label',          I.t('potLabel'));
    _setTextIfExists('bet-label',          I.t('betLabel'));
    _setTextIfExists('timer-head',         I.t('timerHead'));
    _setTextIfExists('build-timer-head',   I.t('crazyBuildTimerHead'));
    _setTextIfExists('remainder-title',    I.t('remainderTitle'));
    _setTextIfExists('remainder-subtitle', I.t('remainderSub'));
    _setTextIfExists('log-title',          I.t('logTitle'));

    const showKept = state && (
      (state.phase === 'card_build' && state.player.selectionDone) ||
      state.phase === C.PHASES.BETTING ||
      state.phase === C.PHASES.ROUND_RESULT
    );
    if (state && state.phase === 'card_build' && !state.player.selectionDone) {
      _setTextIfExists('player-hand-title', I.t('crazyHandTitle',   { count: state.player.hand.length }));
      _setTextIfExists('ai-hand-title',     I.t('crazyAIHandTitle', { count: state.ai.hand.length }));
    } else if (showKept) {
      _setTextIfExists('player-hand-title', I.t('crazyKeptTitle',   { count: state.player.hand.length }));
      _setTextIfExists('ai-hand-title',     I.t('crazyAIKeptTitle', { count: state.ai.hand.length }));
    } else {
      _setTextIfExists('player-hand-title', I.t('playerHandTitle'));
      _setTextIfExists('ai-hand-title',     I.t('aiHandTitle'));
    }
  }

  // ─── 积分 ─────────────────────────────────────────────────────────
  function _renderScores(state) {
    _setText('player-score', state.player.score);
    _setText('ai-score',     state.ai.score);
  }

  // ─── 游戏元信息 ───────────────────────────────────────────────────
  function _renderGameInfo(state) {
    _setText('game-number',    I.t('gameNumberLabel', { n: state.gameNumber || '—' }));
    _setText('round-number',   I.t('roundLabel', { n: state.roundNumber, total: C.ROUNDS_PER_GAME }));
    _setText('min-bet-display',I.t('minBetLabel', { n: state.gameMinBet }));
  }

  // ─── 玩家手牌区 ───────────────────────────────────────────────────
  function _renderPlayerArea(state) {
    const container = _el('player-hands');
    container.innerHTML = '';

    if (state.phase === 'card_build') {
      if (state.player.selectionDone) {
        // 已确认，等待 AI：显示保留手牌（而非已组好的数字牌）
        if (state.player.hand.length > 0) {
          container.appendChild(_keptHandDisplay(state.player.hand));
        } else {
          container.innerHTML = `<p class="no-cards">${I.t('crazyNoKeptCards')}</p>`;
        }
      } else {
        container.appendChild(_buildHandBuilder(state));
      }
    } else if (state.phase === C.PHASES.BETTING || state.phase === C.PHASES.ROUND_RESULT) {
      // 数字牌已在 VS 区展示；此处显示保留的扑克手牌（下一回合使用）
      if (state.player.hand.length > 0) {
        container.appendChild(_keptHandDisplay(state.player.hand));
      } else {
        container.innerHTML = `<p class="no-cards">${I.t('crazyNoKeptCards')}</p>`;
      }
    } else {
      container.innerHTML = `<p class="no-cards">${I.t('noCards')}</p>`;
    }
  }

  // ─── AI 手牌区 ────────────────────────────────────────────────────
  function _renderAIArea(state) {
    const container = _el('ai-hands');
    container.innerHTML = '';

    if (state.phase === 'card_build') {
      if (state.ai.selectionDone) {
        // AI 已确认，显示背面（等待玩家确认或展示）
        container.innerHTML = _builtCardInfoHtml(state.ai.builtCard, false);
      } else {
        // 显示 AI 的牌背 + 等待提示
        const count = state.ai.hand.length;
        const backsHtml = Array.from({ length: count }, (_, i) => {
          const anim = _newCardsToAnimate ? ` style="animation-delay:${i * 40}ms"` : ' style="animation:none"';
          return `<div class="hc-back"${anim}>🂠</div>`;
        }).join('');
        container.innerHTML = `
          <div class="ai-backs">${backsHtml}</div>
          <div class="ai-building-msg">${I.t('crazyAIBuilding')}</div>`;
      }
    } else if (state.phase === C.PHASES.BETTING || state.phase === C.PHASES.ROUND_RESULT) {
      // AI 数字牌已在 VS 区展示（保密）；此处显示 AI 保留的手牌背面
      if (state.ai.hand.length > 0) {
        const backsHtml = state.ai.hand.map(() =>
          `<div class="hc-back" style="animation:none">🂠</div>`
        ).join('');
        container.innerHTML = `<div class="ai-backs">${backsHtml}</div>`;
      } else {
        container.innerHTML = `<p class="no-cards">${I.t('crazyNoKeptCards')}</p>`;
      }
    } else {
      container.innerHTML = `<p class="no-cards">${I.t('noCards')}</p>`;
    }
  }

  // ─── 已出牌信息面板（小版）────────────────────────────────────────
  function _builtCardInfoHtml(card, showComp) {
    if (!card) return '';
    if (showComp) {
      const pips = card.cards.map(c => {
        const red = C.RED_SUITS.includes(c.suit) ? ' pip--red' : '';
        return `<span class="pip${red}">${c.rank}${c.suit}</span>`;
      }).join('');
      return `
        <div class="built-card-info">
          <div class="nc-number">${card.sum}</div>
          <div class="nc-comp">
            <div class="nc-hand-name">${I.handRankName(card.handRank)}</div>
            <div class="nc-pips">${pips}</div>
          </div>
        </div>`;
    }
    return `
      <div class="built-card-info">
        <div class="nc-number">${card.sum}</div>
        <div class="nc-comp">
          <div class="nc-hand-name" style="opacity:.3">???</div>
        </div>
      </div>`;
  }

  // ─── 保留手牌展示（下注/结算阶段，只读）────────────────────────────
  function _keptHandDisplay(hand) {
    const wrapper = document.createElement('div');
    wrapper.className = 'hand-builder';

    const cardsRow = document.createElement('div');
    cardsRow.className = 'hb-cards';

    hand.forEach(card => {
      const isRed = C.RED_SUITS.includes(card.suit);
      const slot = document.createElement('div');
      slot.className = 'hc-slot hc-slot--view';
      slot.innerHTML = `
        <div class="hc${isRed ? ' hc--red' : ''}">
          <span class="hc-rank">${card.rank}</span>
          <span class="hc-suit">${card.suit}</span>
        </div>`;
      cardsRow.appendChild(slot);
    });
    wrapper.appendChild(cardsRow);
    return wrapper;
  }

  // ─── 手牌选择器（card_build 阶段）────────────────────────────────
  function _buildHandBuilder(state) {
    const { hand, selectedIndices } = state.player;
    const selCount  = selectedIndices.length;
    const isFull    = selCount >= 5;
    const isLastRound = hand.length === 5;

    const wrapper = document.createElement('div');
    wrapper.className = 'hand-builder';

    // 计数行
    const labelRow = document.createElement('div');
    labelRow.className = 'hb-label-row';
    labelRow.innerHTML = `<span class="hb-counter">${I.t('crazySelectedLabel', { count: selCount })}</span>`;
    wrapper.appendChild(labelRow);

    // 牌格
    const cardsRow = document.createElement('div');
    cardsRow.className = 'hb-cards';

    hand.forEach((card, i) => {
      const isSelected = selectedIndices.includes(i);
      const isLocked   = isFull && !isSelected;
      const isRed      = C.RED_SUITS.includes(card.suit);
      const isNew      = card._isNew;

      // 只在本轮首次渲染时播放新牌入场动画，选牌切换不重复播放
      const shouldAnimate = _newCardsToAnimate && isNew;
      let cls = 'hc-slot';
      if (isSelected)    cls += ' hc-slot--selected';
      if (isLocked)      cls += ' hc-slot--locked';
      if (shouldAnimate) cls += ' hc-slot--deal';

      const slot = document.createElement('div');
      slot.className = cls;
      slot.dataset.action = 'toggle_card';
      slot.dataset.index  = i;
      if (shouldAnimate) slot.style.animationDelay = `${i * 40}ms`;

      const newBadge = isNew
        ? `<span class="hc-new-badge">${I.t('crazyNewBadge')}</span>`
        : '';

      slot.innerHTML = `
        <div class="hc${isRed ? ' hc--red' : ''}">
          <span class="hc-rank">${card.rank}</span>
          <span class="hc-suit">${card.suit}</span>
          ${newBadge}
        </div>`;
      cardsRow.appendChild(slot);
    });
    wrapper.appendChild(cardsRow);

    // 实时预览
    const preview = document.createElement('div');
    if (selCount === 5) {
      const selectedCards = selectedIndices.map(i => hand[i]);
      const ev  = evaluate(selectedCards);
      const sum = selectedCards.reduce((s, c) => s + C.CARD_VALUES[c.rank], 0);
      preview.className   = 'hb-preview hb-preview--ready';
      preview.textContent = I.t('crazyPreviewReady', { handName: I.handRankName(ev.rank), sum });
    } else {
      preview.className   = 'hb-preview';
      preview.textContent = I.t('crazyPreviewPicking');
    }
    wrapper.appendChild(preview);

    // 确认按钮行
    const confirmRow = document.createElement('div');
    confirmRow.className = 'hb-confirm-row';
    const confirmBtn = document.createElement('button');
    confirmBtn.className   = 'btn btn--primary';
    confirmBtn.dataset.action = 'confirm_build';
    confirmBtn.textContent = I.t('crazyConfirmBtn');
    if (selCount < 5) confirmBtn.disabled = true;
    confirmRow.appendChild(confirmBtn);
    wrapper.appendChild(confirmRow);

    return wrapper;
  }

  // ─── VS 出牌区 ────────────────────────────────────────────────────
  function _renderPlayedCards(state) {
    const { round } = state;
    const pEl = _el('player-played');
    const aEl = _el('ai-played');

    if (round.playerCard) {
      const winCls = round.settled ? (round.winner === 'player' ? ' played-num--win' : ' played-num--lose') : '';
      pEl.className = `played-num played-num--rich${winCls}`;
      pEl.innerHTML = _playedCardRichHtml(round.playerCard, true);
    } else {
      pEl.innerHTML = '—';
      pEl.className = 'played-num played-num--empty';
    }

    if (round.aiCard) {
      const winCls = round.settled ? (round.winner === 'ai' ? ' played-num--win' : ' played-num--lose') : '';
      aEl.className = `played-num played-num--rich${winCls}`;
      // 狂热模式：AI 牌型永远不向玩家展示构成
      aEl.innerHTML = _playedCardRichHtml(round.aiCard, false);
    } else {
      aEl.innerHTML = '—';
      aEl.className = 'played-num played-num--empty';
    }
  }

  function _playedCardRichHtml(card, canSeeComp) {
    const pips = canSeeComp ? card.cards.map(c => {
      const red = C.RED_SUITS.includes(c.suit) ? ' lmp--red' : '';
      return `<span class="lmp${red}">${c.rank}<small>${c.suit}</small></span>`;
    }).join('') : '';
    return `
      <div class="played-rich-inner">
        <div class="played-rich-sum">${card.sum}</div>
        ${canSeeComp ? `<div class="played-rich-hand">${I.handRankName(card.handRank)}</div>
        <div class="played-rich-pips">${pips}</div>` : ''}
      </div>`;
  }

  // ─── 下注区域 ─────────────────────────────────────────────────────
  function _renderBettingArea(state) {
    const area = _el('betting-area');
    if (state.phase !== C.PHASES.BETTING) { area.style.display = 'none'; return; }
    area.style.display = 'block';

    const { round } = state;
    _setText('pot-value',  round.pot);
    _setText('bet-value',  round.currentBetAmount > 0 ? round.currentBetAmount : '—');
    const minNext = Math.max(round.lastRaiseAmount, round.minRaise);
    _setText('base-bet-display', I.t('baseBetInfo', { ante: round.ante, min: minNext }));

    const hist = _el('bet-history');
    hist.innerHTML = round.bettingHistory.map(h => {
      const who  = h.player === 'both' ? I.t('histBoth') : h.player === 'player' ? I.t('histYou') : I.t('histAI');
      return `<div class="bet-entry"><span class="bet-who">${who}</span>${_histDesc(h)}</div>`;
    }).join('');

    const ctrl = _el('betting-controls');
    if (!round.settled && round.bettorTurn === 'player') {
      ctrl.innerHTML = _bettingControlsHtml(state);
    } else if (!round.settled) {
      ctrl.innerHTML = `<p class="waiting-text">${I.t('aiThinking')}</p>`;
    } else {
      ctrl.innerHTML = '';
    }
  }

  function _histDesc(h) {
    switch (h.action) {
      case 'ante':          return I.t('histAnte',    { n: h.amount });
      case 'bet':           return I.t('histBet',     { n: h.amount });
      case 'call':          return I.t('histCall',    { n: h.amount });
      case 'fold':          return I.t('histFold');
      case 'check':         return I.t('histCheck');
      case 'timer_penalty': return I.t('histPenalty', { n: h.amount });
      case 'allin':         return I.t('histAllin',   { n: h.amount });
      default:              return h.action;
    }
  }

  function _bettingControlsHtml(state) {
    const { round } = state;
    const max           = state.player.score;
    const raiseMin      = Math.max(round.lastRaiseAmount, round.minRaise);
    const hasPending    = round.currentBetAmount > 0;

    const raiseBlock = `
      <div class="bet-input-row">
        <label>${I.t('raiseLabel', { n: raiseMin })}</label>
        <input id="bet-amount" type="number" min="${raiseMin}" max="${max}" value="${raiseMin}" class="bet-input">
        <button class="btn btn--bet" data-action="bet">${I.t('raiseBtn')}</button>
      </div>`;
    const showBtn      = `<button class="btn btn--show"   data-action="show_cards">${I.t('showCardsBtn')}</button>`;
    const surrenderBtn = `<button class="btn btn--danger" data-action="show_surrender">${I.t('surrenderBtn')}</button>`;

    return `${raiseBlock}${surrenderBtn}${showBtn}`;
  }

  // ─── 操作栏 ───────────────────────────────────────────────────────
  function _renderActionBar(state) {
    const bar = _el('action-bar');
    const msg = _el('game-message');
    bar.innerHTML = '';

    switch (state.phase) {
      case C.PHASES.INIT:
        msg.textContent = I.t('welcomeMsg');
        bar.innerHTML = `<button class="btn btn--primary" data-action="new_game">${I.t('startGame')}</button>`;
        break;

      case 'card_build': {
        const total = state.player.hand.length;
        const count = state.player.selectedIndices.length;
        msg.textContent = total === 5
          ? I.t('crazyLastRoundMsg')
          : I.t('crazyBuildMsg', { n: state.roundNumber, total, count });
        // 确认按钮在手牌选择器内，此处不额外添加
        break;
      }

      case C.PHASES.BETTING: {
        const whose = state.round.bettorTurn === 'player' ? I.t('bettingWhoseYou') : I.t('bettingWhoseAI');
        msg.textContent = I.t('bettingMsg', { pot: state.round.pot, whose });
        break;
      }

      case C.PHASES.ROUND_RESULT: {
        const { winner } = state.round;
        const result = winner === 'tie'
          ? I.t('roundTie')
          : I.t('roundWin', { name: state[winner].name });
        msg.textContent = I.t('roundResultMsg', { n: state.roundNumber, result, pot: state.round.pot });
        const E = AirPoker.CrazyEngine;
        const isLast  = E.isGameOver();
        const nextLabel = isLast ? I.t('viewSummary') : I.t('nextRound');
        bar.innerHTML = `<button class="btn btn--primary" data-action="next_round">${nextLabel}</button>`;
        break;
      }

      case C.PHASES.GAME_RESULT: {
        const ps = state.player.score, as = state.ai.score;
        const gw = ps > as ? 'player' : as > ps ? 'ai' : 'tie';
        const result = gw === 'tie' ? I.t('gameTied') : I.t('gameWon', { name: state[gw].name });
        msg.textContent = I.t('gameResultMsg', { n: state.gameNumber, result, ps, as });
        const isOver = AirPoker.CrazyEngine.isMatchOver();
        bar.innerHTML = `<button class="btn btn--primary" data-action="new_game">${isOver ? I.t('restart') : I.t('nextGame')}</button>`;
        break;
      }
    }
  }

  // ─── 余牌侧栏 ─────────────────────────────────────────────────────
  function _renderRemainderCards(state) {
    const sidebar   = _el('remainder-sidebar');
    const container = _el('remainder-cards');
    if (!state.remainderCards || state.remainderCards.length === 0) {
      sidebar.style.display = 'none'; return;
    }
    sidebar.style.display = 'flex';

    const shouldAnimate = !_remainderAnimPlayed;
    container.innerHTML = state.remainderCards.map((c, i) => {
      const isRed = C.RED_SUITS.includes(c.suit);
      const anim  = shouldAnimate
        ? `style="animation: mcFadeIn .4s ease-out ${700 + i * 110}ms both"`
        : '';
      return `<div class="rc" ${anim}>
        <span class="rc-rank${isRed ? ' rc-rank--red' : ''}">${c.rank}</span>
        <span class="rc-suit${isRed ? ' rc-suit--red' : ''}">${c.suit}</span>
      </div>`;
    }).join('');
    if (shouldAnimate) _remainderAnimPlayed = true;
  }

  // ─── 游戏日志 ─────────────────────────────────────────────────────
  function _formatLogEntry(entry) {
    const v = { ...entry.vars };
    if (v.playerId  !== undefined) v.name       = v.playerId  === 'player' ? I.t('histYou') : 'AI';
    if (v.winnerId  !== undefined) v.winnerName = v.winnerId  === 'player' ? I.t('histYou') : 'AI';
    if (v.pRank     !== undefined) v.pHandName  = I.handRankName(v.pRank);
    if (v.aRank     !== undefined) v.aHandName  = I.handRankName(v.aRank);
    if (v.handRank  !== undefined) v.handName   = I.handRankName(v.handRank);
    if (v.winner !== undefined) {
      v.resultText = v.winner === 'tie'
        ? I.t('roundTie')
        : I.t('roundWin', { name: v.winner === 'player' ? I.t('histYou') : 'AI' });
    }
    return I.t(entry.key, v);
  }

  function _renderLog(state) {
    const reversed = [...state.gameLog].reverse();
    const el = _el('game-log');
    el.innerHTML = reversed.slice(0, 60).map(e => {
      const mini = _logMiniCards(e);
      return `<div class="log-entry${mini ? ' log-entry--has-cards' : ''}">
        <span class="log-time">${e.time}</span>
        <span class="log-text">${_formatLogEntry(e)}</span>
        ${mini}
      </div>`;
    }).join('');
    const preview = _el('game-log-preview');
    if (preview && reversed.length > 0) {
      preview.textContent = _formatLogEntry(reversed[0]);
    }
    const panelTitle = _el('log-title-panel');
    const barTitle = _el('log-title');
    if (panelTitle && barTitle) panelTitle.textContent = barTitle.textContent;
  }

  // 为含牌型信息的日志条目生成迷你花色展示 HTML
  function _logMiniCards(entry) {
    const v = entry.vars || {};
    // logCrazyBuild / logResolve 含 cards 数组
    const cards = v.pCards || v.cards;
    if (!cards || !cards.length) return '';
    return `<div class="log-mini-pips">${
      cards.map(c => {
        const red = C.RED_SUITS.includes(c.suit) ? ' lmp--red' : '';
        return `<span class="lmp${red}">${c.rank}<small>${c.suit}</small></span>`;
      }).join('')
    }</div>`;
  }

  // ─── 通用弹窗 ─────────────────────────────────────────────────────
  function showModal(title, bodyHtml, footerHtml, closeAction, extraClass) {
    const closeBtn = closeAction
      ? `<button class="modal-close" data-action="${closeAction}" title="${I.t('cancelBtn')}">✕</button>`
      : '';
    _el('modal-title').innerHTML  = `${title}${closeBtn}`;
    _el('modal-body').innerHTML   = bodyHtml;
    _el('modal-footer').innerHTML = footerHtml;
    const modal = document.querySelector('.modal');
    modal.className = 'modal' + (extraClass ? ' ' + extraClass : '');
    modal.dataset.closeAction = closeAction || '';
    _el('modal-overlay').style.display = 'flex';
  }

  function hideModal() {
    _el('modal-overlay').style.display = 'none';
  }

  // ─── 开牌确认弹窗 ─────────────────────────────────────────────────
  function showShowCardsConfirmModal(state, insufficientNormal) {
    const { round, player } = state;
    const needed    = round.currentBetAmount;
    const canNormal = needed <= player.score;

    const warnHtml = insufficientNormal
      ? `<p class="show-modal-warn">${I.t('showInsufficientWarn', { need: needed, have: player.score })}</p>`
      : '';

    const normalBtnHtml = (canNormal && !insufficientNormal)
      ? `<button class="btn btn--call show-btn" data-action="confirm_show_normal">
           ${needed > 0 ? I.t('showNormalCall', { n: needed }) : I.t('showNormalFree')}
         </button>`
      : '';

    const body = `
      <div class="show-confirm-body">
        ${warnHtml}
        <p class="show-confirm-desc">${I.t('showDesc')}</p>
        <div class="show-confirm-btns">
          ${normalBtnHtml}
          <button class="btn btn--allin show-btn" data-action="confirm_show_allin">
            ${I.t('showAllin', { n: player.score })}
          </button>
        </div>
      </div>`;
    showModal(I.t('showModalTitle'), body, '', 'cancel_show');
  }

  // ─── 投降确认弹窗 ─────────────────────────────────────────────────
  function showSurrenderConfirmModal() {
    const body = `
      <div class="surrender-confirm-body">
        <p class="surrender-desc">${I.t('surrenderDesc')}</p>
        <p class="surrender-note">${I.t('surrenderNote')}</p>
        <div class="surrender-btns">
          <button class="btn btn--danger surrender-btn" data-action="confirm_surrender">${I.t('confirmSurrender')}</button>
          <button class="btn btn--ghost  surrender-btn" data-action="cancel_surrender">${I.t('continueFight')}</button>
        </div>
      </div>`;
    showModal(I.t('surrenderTitle'), body, '', 'cancel_surrender');
  }

  // ─── 回合结算弹窗（狂热模式：AI 牌型永远保密）─────────────────────
  function showRoundResultModal(state) {
    const { round } = state;
    const { playerCard, aiCard, winner, pot } = round;
    const E = AirPoker.CrazyEngine;

    function _miniCard(rank, suit) {
      const isRed = C.RED_SUITS.includes(suit);
      return `<div class="mc">
        <span class="mc-rank${isRed ? ' mc-rank--red' : ''}">${rank}</span>
        <span class="mc-suit${isRed ? ' mc-suit--red' : ''}">${suit}</span>
      </div>`;
    }
    function _cardBack() {
      return `<div class="mc mc--back"><div class="mc-back-pattern"></div></div>`;
    }

    const playerMiniCards = playerCard.cards.map(c => _miniCard(c.rank, c.suit)).join('');
    const aiMiniCards     = Array(5).fill(0).map(() => _cardBack()).join('');

    const playerSideClass = winner === 'player' ? 'crr-side--win' : winner === 'ai' ? 'crr-side--lose' : '';
    const aiSideClass     = winner === 'ai'     ? 'crr-side--win' : winner === 'player' ? 'crr-side--lose' : '';

    const badgeClass = winner === 'player' ? 'rr-winner-badge--player'
      : winner === 'ai' ? 'rr-winner-badge--ai' : 'rr-winner-badge--tie';
    const badgeText  = winner === 'player' ? I.t('rrWin')
      : winner === 'ai' ? I.t('rrLose') : I.t('rrTie');

    const body = `
      <div class="crr-layout">
        <div class="crr-side ${playerSideClass}">
          <div class="crr-who">${I.t('rrYou')}</div>
          <div class="crr-sum">${playerCard.sum}</div>
          <div class="crr-hand">${I.handRankName(playerCard.handRank)}</div>
          <div class="rr-cards">${playerMiniCards}</div>
        </div>
        <div class="crr-center">
          <div class="rr-winner-badge ${badgeClass}">${badgeText}</div>
          <div class="crr-pot">${I.t('rrPot')}<br><strong>${pot}</strong></div>
        </div>
        <div class="crr-side ${aiSideClass}">
          <div class="crr-who">${I.t('rrAI')}</div>
          <div class="crr-sum">${aiCard.sum}</div>
          <div class="crr-hand" style="opacity:.3">???</div>
          <div class="rr-cards">${aiMiniCards}</div>
        </div>
      </div>
      <div class="rr-footer-scores">
        <span>${I.t('scoreYou')}: <strong>${state.player.score}</strong></span>
        <span>${I.t('scoreAI')}: <strong>${state.ai.score}</strong></span>
      </div>
      ${_buildBettingHistoryHtml(round.bettingHistory)}`;

    const isMatchDone = E.isMatchOver();
    const isLast      = E.isGameOver();
    const btnLabel    = isMatchDone ? I.t('endGame') : (isLast ? I.t('viewSummary') : I.t('nextRound'));
    const footer      = `<button class="btn btn--primary" data-action="close_result_modal">${btnLabel}</button>`;

    showModal(I.t('roundModalTitle', { n: state.roundNumber }), body, footer);
  }

  function _buildBettingHistoryHtml(history) {
    const rows = history.map(h => {
      const who      = h.player === 'both' ? I.t('histBoth') : h.player === 'player' ? I.t('histYou') : I.t('histAI');
      const whoClass = h.player === 'player' ? 'rr-hist-you' : h.player === 'ai' ? 'rr-hist-ai' : 'rr-hist-both';
      return `<div class="rr-hist-row">
        <span class="rr-hist-who ${whoClass}">${who}</span>
        <span class="rr-hist-desc">${_histDesc(h)}</span>
      </div>`;
    }).join('');

    const endAct = [...history].reverse().find(h => ['fold', 'check', 'allin'].includes(h.action));
    let endText = I.t('rrEndDefault');
    if (endAct) {
      const who   = endAct.player === 'player' ? I.t('histYou') : I.t('histAI');
      const other = endAct.player === 'player' ? I.t('histAI')  : I.t('histYou');
      switch (endAct.action) {
        case 'fold':  endText = I.t('rrEndFold',  { who, other }); break;
        case 'check': endText = I.t('rrEndCheck', { who });        break;
        case 'allin': endText = I.t('rrEndAllin', { who });        break;
      }
    }

    return `
      <div class="rr-history">
        <div class="rr-hist-title">${I.t('rrHistTitle')}</div>
        <div class="rr-hist-rows">${rows}</div>
        <div class="rr-hist-end">${I.t('rrEndPrefix')}${endText}</div>
      </div>`;
  }

  // ─── 辅助 ─────────────────────────────────────────────────────────
  function _el(id)            { return document.getElementById(id); }
  function _setText(id, val)  { const e = _el(id); if (e) e.textContent = val; }
  function _setTextIfExists(id, val) { const e = _el(id); if (e) e.textContent = val; }

  return {
    render,
    showModal, hideModal,
    showRoundResultModal,
    showShowCardsConfirmModal,
    showSurrenderConfirmModal,
  };
})();
