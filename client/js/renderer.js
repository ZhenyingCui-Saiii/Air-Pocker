'use strict';
window.AirPoker = window.AirPoker || {};

AirPoker.Renderer = (() => {
  const C = AirPoker.Constants;
  const I = AirPoker.I18n;

  // ── 动画状态 ──────────────────────────────────────────────────────
  // 发牌动画和余牌动画：每局只在第一次进入 PEEK 阶段时播放一次
  let _prevPhase = null;
  let _dealAnimPlayed = false;
  let _remainderAnimPlayed = false;

  // ─── 主渲染入口 ───────────────────────────────────────────────────

  function render(state) {
    // 检测阶段切换，重置动画标志
    if (state.phase !== _prevPhase) {
      if (state.phase === C.PHASES.PEEK) {
        _dealAnimPlayed = false;
        _remainderAnimPlayed = false;
      }
      _prevPhase = state.phase;
    }

    _renderScores(state);
    _renderGameInfo(state);
    _renderPlayerHands(state);
    _renderAIHands(state);
    _renderPlayedCards(state);
    _renderBettingArea(state);
    _renderActionBar(state);
    _renderRemainderCards(state);
    _renderStaticText();
    _renderLog(state);
  }

  // ─── 页头静态文字（语言切换时更新）───────────────────────────────

  function _renderStaticText() {
    _setTextIfExists('player-score-label', I.t('playerScore'));
    _setTextIfExists('ai-score-label',     I.t('aiScore'));
    _setTextIfExists('ai-hand-title',      I.t('aiHandTitle'));
    _setTextIfExists('player-hand-title',  I.t('playerHandTitle'));
    _setTextIfExists('ai-played-label',    I.t('aiPlayedLabel'));
    _setTextIfExists('player-played-label',I.t('playerPlayedLabel'));
    _setTextIfExists('pot-label',          I.t('potLabel'));
    _setTextIfExists('bet-label',          I.t('betLabel'));
    _setTextIfExists('timer-head',         I.t('timerHead'));
    _setTextIfExists('remainder-title',    I.t('remainderTitle'));
    _setTextIfExists('remainder-subtitle', I.t('remainderSub'));
    _setTextIfExists('log-title',          I.t('logTitle'));
  }

  // ─── 积分与游戏信息 ───────────────────────────────────────────────

  function _renderScores(state) {
    _setText('player-score', state.player.score);
    _setText('ai-score', state.ai.score);
  }

  function _renderGameInfo(state) {
    _setText('game-number',    I.t('gameNumberLabel', { n: state.gameNumber || '—' }));
    _setText('round-number',   I.t('roundLabel', { n: state.roundNumber, total: C.ROUNDS_PER_GAME }));
    _setText('min-bet-display',I.t('minBetLabel', { n: state.gameMinBet }));
  }

  // ─── 手牌区域 ─────────────────────────────────────────────────────

  function _renderPlayerHands(state) {
    const container = _el('player-hands');
    container.innerHTML = '';
    if (!state.player.numberCards.length) {
      container.innerHTML = `<p class="no-cards">${I.t('noCards')}</p>`;
      return;
    }

    // 下注和结算阶段：本回合已出的牌显示在 VS 区域，手牌区只展示剩余未出的牌
    const hidePlayed = state.phase === C.PHASES.BETTING || state.phase === C.PHASES.ROUND_RESULT;

    const shouldAnimate = state.phase === C.PHASES.PEEK && !_dealAnimPlayed;
    let animated = false;
    state.player.numberCards.forEach((card, i) => {
      if (hidePlayed && card.isPlayed) return;
      const el = _buildCardEl(card, i, 'player', state);
      if (shouldAnimate) {
        el.classList.add('nc-slot--deal');
        el.style.animationDelay = `${i * 70}ms`;
        animated = true;
      }
      container.appendChild(el);
    });
    if (animated) _dealAnimPlayed = true;

    if (container.children.length === 0) {
      container.innerHTML = `<p class="no-cards">${I.t('noCards')}</p>`;
    }
  }

  function _renderAIHands(state) {
    const container = _el('ai-hands');
    container.innerHTML = '';
    if (!state.ai.numberCards.length) {
      container.innerHTML = `<p class="no-cards">${I.t('noCards')}</p>`;
      return;
    }

    const hidePlayed = state.phase === C.PHASES.BETTING || state.phase === C.PHASES.ROUND_RESULT;

    const shouldAnimate = state.phase === C.PHASES.PEEK && !_dealAnimPlayed;
    state.ai.numberCards.forEach((card, i) => {
      if (hidePlayed && card.isPlayed) return;
      const el = _buildCardEl(card, i, 'ai', state);
      if (shouldAnimate) {
        el.classList.add('nc-slot--deal');
        el.style.animationDelay = `${i * 70 + 350}ms`;
      }
      container.appendChild(el);
    });

    if (container.children.length === 0) {
      container.innerHTML = `<p class="no-cards">${I.t('noCards')}</p>`;
    }
  }

  function _buildCardEl(card, index, owner, state) {
    const wrap = document.createElement('div');
    wrap.className = 'nc-slot' + (card.isPlayed ? ' nc-slot--played' : '');

    const isPlayer = owner === 'player';
    const gameOver = state.phase === C.PHASES.GAME_RESULT;

    const canSeeNumber = isPlayer || card.isFaceUp || gameOver;
    const canSeeComp   = isPlayer
      ? (card.isPeeked || card.isRevealed)
      : (card.isRevealedToOpponent || card.isRevealed);

    const faceTag = card.isFaceUp
      ? `<span class="badge badge--open">${I.t('badgeOpen')}</span>`
      : `<span class="badge badge--hidden">${I.t('badgeHidden')}</span>`;

    const numberHtml = canSeeNumber
      ? `<div class="nc-number">${card.sum}</div>`
      : `<div class="nc-number nc-number--hidden">?</div>`;

    let compHtml = '';
    if (canSeeComp) {
      const pips = card.cards.map(c => {
        const red = C.RED_SUITS.includes(c.suit) ? ' pip--red' : '';
        return `<span class="pip${red}">${c.rank}${c.suit}</span>`;
      }).join('');
      compHtml = `
        <div class="nc-comp">
          <div class="nc-hand-name">${I.handRankName(card.handRank)}</div>
          <div class="nc-pips">${pips}</div>
        </div>`;
    }

    let actionsHtml = '';
    if (!card.isPlayed) {
      if (isPlayer && state.phase === C.PHASES.PEEK
          && !card.isPeeked && state.player.peekedCount < C.PEEK_LIMIT) {
        actionsHtml = `<button class="btn btn--peek btn--sm" data-action="peek" data-index="${index}">${I.t('peekBtn')}</button>`;
      }
      if (isPlayer && state.phase === C.PHASES.CARD_SELECT
          && state.player.selectedCardIndex === null) {
        actionsHtml = `<button class="btn btn--select btn--sm" data-action="select" data-index="${index}">${I.t('selectBtn')}</button>`;
      }
    }

    const selectedClass = (isPlayer && state.player.selectedCardIndex === index) ? ' nc--selected' : '';
    const usedClass     = card.isPlayed ? ' nc--used' : '';

    wrap.innerHTML = `
      <div class="nc${selectedClass}${usedClass}">
        <div class="nc-top">${faceTag}</div>
        ${numberHtml}
        ${compHtml}
        <div class="nc-actions">${actionsHtml}</div>
      </div>`;
    return wrap;
  }

  // ─── 中央出牌区 ───────────────────────────────────────────────────

  function _renderPlayedCards(state) {
    const { round } = state;
    const pEl = _el('player-played');
    const aEl = _el('ai-played');

    if (round.playerCard) {
      const card    = round.playerCard;
      const canSee  = card.isPeeked || card.isRevealed || state.phase === C.PHASES.GAME_RESULT;
      const winCls  = round.settled ? (round.winner === 'player' ? ' played-num--win' : ' played-num--lose') : '';
      pEl.className = `played-num played-num--rich${winCls}`;
      pEl.innerHTML = _playedCardRichHtml(card, canSee);
    } else {
      pEl.innerHTML = '—';
      pEl.className = 'played-num played-num--empty';
    }

    if (round.aiCard) {
      const card    = round.aiCard;
      const canSee  = card.isRevealedToOpponent || card.isRevealed || state.phase === C.PHASES.GAME_RESULT;
      const winCls  = round.settled ? (round.winner === 'ai' ? ' played-num--win' : ' played-num--lose') : '';
      aEl.className = `played-num played-num--rich${winCls}`;
      aEl.innerHTML = _playedCardRichHtml(card, canSee);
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

  // ─── 公示余牌侧边栏 ───────────────────────────────────────────────

  function _renderRemainderCards(state) {
    const sidebar   = _el('remainder-sidebar');
    const container = _el('remainder-cards');
    if (!state.remainderCards || state.remainderCards.length === 0) {
      sidebar.style.display = 'none';
      return;
    }
    sidebar.style.display = 'flex';

    // 每局只播放一次载入动画
    const shouldAnimate = !_remainderAnimPlayed;
    container.innerHTML = state.remainderCards.map((c, i) => {
      const isRed      = C.RED_SUITS.includes(c.suit);
      const animStyle  = shouldAnimate
        ? `style="animation: mcFadeIn .4s ease-out ${700 + i * 110}ms both"`
        : '';
      return `<div class="rc" ${animStyle}>
        <span class="rc-rank${isRed ? ' rc-rank--red' : ''}">${c.rank}</span>
        <span class="rc-suit${isRed ? ' rc-suit--red' : ''}">${c.suit}</span>
      </div>`;
    }).join('');
    if (shouldAnimate) _remainderAnimPlayed = true;
  }

  // ─── 下注区域 ─────────────────────────────────────────────────────

  function _renderBettingArea(state) {
    const area = _el('betting-area');
    if (state.phase !== C.PHASES.BETTING) {
      area.style.display = 'none';
      return;
    }
    area.style.display = 'block';

    const { round } = state;
    _setText('pot-value', round.pot);
    _setText('bet-value', round.currentBetAmount > 0 ? round.currentBetAmount : '—');
    const minNext = Math.max(round.lastRaiseAmount, round.minRaise);
    _setText('base-bet-display', I.t('baseBetInfo', { ante: round.ante, min: minNext }));

    // 下注历史
    const hist = _el('bet-history');
    hist.innerHTML = round.bettingHistory.map(h => {
      const who  = h.player === 'both' ? I.t('histBoth') : h.player === 'player' ? I.t('histYou') : I.t('histAI');
      const desc = _histDesc(h);
      return `<div class="bet-entry"><span class="bet-who">${who}</span>${desc}</div>`;
    }).join('');

    // 操作按钮（仅玩家回合显示）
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
      case 'ante':          return I.t('histAnte',   { n: h.amount });
      case 'bet':           return I.t('histBet',    { n: h.amount });
      case 'call':          return I.t('histCall',   { n: h.amount });
      case 'fold':          return I.t('histFold');
      case 'check':         return I.t('histCheck');
      case 'timer_penalty': return I.t('histPenalty',{ n: h.amount });
      case 'allin':         return I.t('histAllin',  { n: h.amount });
      default:              return h.action;
    }
  }

  function _bettingControlsHtml(state) {
    const { round } = state;
    const max      = state.player.score;
    const raiseMin = Math.max(round.lastRaiseAmount, round.minRaise);
    const hasPendingRaise = round.currentBetAmount > 0;

    const raiseBlock = `
      <div class="bet-input-row">
        <label>${I.t('raiseLabel', { n: raiseMin })}</label>
        <input id="bet-amount" type="number" min="${raiseMin}" max="${max}" value="${raiseMin}" class="bet-input">
        <button class="btn btn--bet" data-action="bet">${I.t('raiseBtn')}</button>
      </div>`;

    const showBtn      = `<button class="btn btn--show"   data-action="show_cards"  >${I.t('showCardsBtn')}</button>`;
    const surrenderBtn = `<button class="btn btn--danger" data-action="show_surrender">${I.t('surrenderBtn')}</button>`;

    return `${raiseBlock}${surrenderBtn}${showBtn}`;
  }

  // ─── 操作栏与消息栏 ───────────────────────────────────────────────

  function _renderActionBar(state) {
    const bar = _el('action-bar');
    const msg = _el('game-message');
    bar.innerHTML = '';

    switch (state.phase) {
      case C.PHASES.INIT:
        msg.textContent = I.t('welcomeMsg');
        bar.innerHTML = `<button class="btn btn--primary" data-action="new_game">${I.t('startGame')}</button>`;
        break;

      case C.PHASES.PEEK:
        msg.textContent = I.t('peekMsg', { limit: C.PEEK_LIMIT, count: state.player.peekedCount });
        bar.innerHTML = `<button class="btn btn--primary" data-action="start_rounds">${I.t('startRounds')}</button>`;
        break;

      case C.PHASES.CARD_SELECT:
        if (state.player.selectedCardIndex === null) {
          msg.textContent = I.t('cardSelectMsg', { n: state.roundNumber });
        } else {
          msg.textContent = I.t('cardSelectedMsg', { sum: state.player.numberCards[state.player.selectedCardIndex].sum });
        }
        break;

      case C.PHASES.BETTING: {
        const whose = state.round.bettorTurn === 'player' ? I.t('bettingWhoseYou') : I.t('bettingWhoseAI');
        msg.textContent = I.t('bettingMsg', { pot: state.round.pot, whose });
        break;
      }

      case C.PHASES.ROUND_RESULT: {
        const { winner } = state.round;
        const result = winner === 'tie' ? I.t('roundTie') : I.t('roundWin', { name: state[winner].name });
        msg.textContent = I.t('roundResultMsg', { n: state.roundNumber, result, pot: state.round.pot });
        const isLast   = AirPoker.GameEngine.isGameOver();
        const nextLabel = isLast ? I.t('viewSummary') : I.t('nextRound');
        bar.innerHTML = `<button class="btn btn--primary" data-action="next_round">${nextLabel}</button>`;
        break;
      }

      case C.PHASES.GAME_RESULT: {
        const ps = state.player.score, as = state.ai.score;
        const gw = ps > as ? 'player' : as > ps ? 'ai' : 'tie';
        const result = gw === 'tie' ? I.t('gameTied') : I.t('gameWon', { name: state[gw].name });
        msg.textContent = I.t('gameResultMsg', { n: state.gameNumber, result, ps, as });
        const btnLabel = AirPoker.GameEngine.isMatchOver() ? I.t('restart') : I.t('nextGame');
        bar.innerHTML = `<button class="btn btn--primary" data-action="new_game">${btnLabel}</button>`;
        break;
      }
    }
  }

  // ─── 游戏日志 ─────────────────────────────────────────────────────

  // 将结构化日志条目格式化为当前语言的字符串
  function _formatLogEntry(entry) {
    const v = { ...entry.vars };
    // playerId / winnerId → 当前语言的玩家名称
    if (v.playerId !== undefined) {
      v.name = v.playerId === 'player' ? I.t('histYou') : 'AI';
    }
    if (v.winnerId !== undefined) {
      v.winnerName = v.winnerId === 'player' ? I.t('histYou') : 'AI';
    }
    // 牌型等级 → 当前语言的牌型名称
    if (v.pRank !== undefined) v.pHandName = I.handRankName(v.pRank);
    if (v.aRank !== undefined) v.aHandName = I.handRankName(v.aRank);
    if (v.handRank !== undefined) v.handName = I.handRankName(v.handRank);
    // winner → 当前语言的结果文字（用于 logResolve / logGameEnd）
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
    // 更新折叠条预览（最新一条日志）
    const preview = _el('game-log-preview');
    if (preview && reversed.length > 0) {
      preview.textContent = _formatLogEntry(reversed[0]);
    }
    // 同步展开面板标题
    const panelTitle = _el('log-title-panel');
    const barTitle = _el('log-title');
    if (panelTitle && barTitle) panelTitle.textContent = barTitle.textContent;
  }

  function _logMiniCards(entry) {
    const v = entry.vars || {};
    const cards = v.pCards;
    if (!cards || !cards.length) return '';
    return `<div class="log-mini-pips">${
      cards.map(c => {
        const red = C.RED_SUITS.includes(c.suit) ? ' lmp--red' : '';
        return `<span class="lmp${red}">${c.rank}<small>${c.suit}</small></span>`;
      }).join('')
    }</div>`;
  }

  // ─── 通用弹窗 ────────────────────────────────────────────────────

  function showModal(title, bodyHtml, footerHtml, closeAction, extraClass) {
    const closeBtn = closeAction
      ? `<button class="modal-close" data-action="${closeAction}" title="${I.t('cancelBtn')}">✕</button>`
      : '';
    _el('modal-title').innerHTML  = `${title}${closeBtn}`;
    _el('modal-body').innerHTML   = bodyHtml;
    _el('modal-footer').innerHTML = footerHtml;
    const modal = document.querySelector('.modal');
    modal.className = 'modal' + (extraClass ? ' ' + extraClass : '');
    // click-anywhere-to-close for rules modal
    modal.dataset.closeAction = closeAction || '';
    _el('modal-overlay').style.display = 'flex';
  }

  function hideModal() {
    _el('modal-overlay').style.display = 'none';
  }

  // ─── 开牌确认弹窗 ─────────────────────────────────────────────────

  function showShowCardsConfirmModal(state, insufficientNormal) {
    const { round, player } = state;
    const needed = round.currentBetAmount;
    const canNormal = needed <= player.score;

    let warnHtml = '';
    if (insufficientNormal) {
      warnHtml = `<p class="show-modal-warn">${I.t('showInsufficientWarn', { need: needed, have: player.score })}</p>`;
    }

    let normalBtnHtml = '';
    if (canNormal && !insufficientNormal) {
      const label = needed > 0
        ? I.t('showNormalCall', { n: needed })
        : I.t('showNormalFree');
      normalBtnHtml = `<button class="btn btn--call show-btn" data-action="confirm_show_normal">${label}</button>`;
    }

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

  // ─── 回合结算弹窗 ─────────────────────────────────────────────────

  function showRoundResultModal(state) {
    const { round } = state;
    const { playerCard, aiCard, winner, pot } = round;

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
    function _renderCards(card, canSee) {
      if (!canSee) return Array(5).fill(0).map(() => _cardBack()).join('');
      return card.cards.map(c => _miniCard(c.rank, c.suit)).join('');
    }
    function _sideHtml(card, label, canSeeComp, sideClass) {
      return `
        <div class="rr-side ${sideClass}">
          <div class="rr-owner">${label}</div>
          <div class="rr-num">${card.sum}</div>
          <div class="rr-hand-name">${canSeeComp ? I.handRankName(card.handRank) : '???'}</div>
          <div class="rr-cards">${_renderCards(card, canSeeComp)}</div>
        </div>`;
    }

    const playerCanSeeOwn = playerCard.isPeeked || playerCard.isRevealed;
    const playerCanSeeAI  = aiCard.isRevealedToOpponent || aiCard.isRevealed;
    const playerSideClass = winner === 'player' ? 'rr-side--win' : winner === 'ai' ? 'rr-side--lose' : '';
    const aiSideClass     = winner === 'ai'     ? 'rr-side--win' : winner === 'player' ? 'rr-side--lose' : '';

    const badgeClass = winner === 'player' ? 'rr-winner-badge--player'
      : winner === 'ai' ? 'rr-winner-badge--ai' : 'rr-winner-badge--tie';
    const badgeText = winner === 'player' ? I.t('rrWin')
      : winner === 'ai' ? I.t('rrLose') : I.t('rrTie');
    const hint = winner === 'ai'     ? I.t('rrRevealedAI')
      : winner === 'player' ? I.t('rrAISecret') : I.t('rrBothSecret');

    const body = `
      <div class="rr-layout">
        ${_sideHtml(playerCard, I.t('rrYou'), playerCanSeeOwn, playerSideClass)}
        <div class="rr-center">
          <div class="rr-winner-badge ${badgeClass}">${badgeText}</div>
          <div class="rr-pot">${I.t('rrPot')}<br><strong>${pot}</strong></div>
          <div class="rr-hint">${hint}</div>
        </div>
        ${_sideHtml(aiCard, I.t('rrAI'), playerCanSeeAI, aiSideClass)}
      </div>
      <div class="rr-footer-scores">
        <span>${I.t('scoreYou')}: <strong>${state.player.score}</strong></span>
        <span>${I.t('scoreAI')}: <strong>${state.ai.score}</strong></span>
      </div>
      ${_buildBettingHistoryHtml(round.bettingHistory, winner)}`;

    const isLast     = AirPoker.GameEngine.isGameOver();
    const isMatchDone = AirPoker.GameEngine.isMatchOver();
    const btnLabel   = isMatchDone ? I.t('endGame') : (isLast ? I.t('viewSummary') : I.t('nextRound'));
    const footer     = `<button class="btn btn--primary" data-action="close_result_modal">${btnLabel}</button>`;

    showModal(I.t('roundModalTitle', { n: state.roundNumber }), body, footer);
  }

  // 构建回合操作记录 HTML
  function _buildBettingHistoryHtml(history, winner) {
    const rows = history.map(h => {
      const who      = h.player === 'both' ? I.t('histBoth') : h.player === 'player' ? I.t('histYou') : I.t('histAI');
      const whoClass = h.player === 'player' ? 'rr-hist-you' : h.player === 'ai' ? 'rr-hist-ai' : 'rr-hist-both';
      const desc     = _histDesc(h);
      return `<div class="rr-hist-row">
        <span class="rr-hist-who ${whoClass}">${who}</span>
        <span class="rr-hist-desc">${desc}</span>
      </div>`;
    }).join('');

    // 判断终局原因
    const endAct = [...history].reverse().find(h =>
      ['fold', 'check', 'allin'].includes(h.action)
    );
    let endText = I.t('rrEndDefault');
    if (endAct) {
      const who   = endAct.player === 'player' ? I.t('histYou') : I.t('histAI');
      const other = endAct.player === 'player' ? I.t('histAI') : I.t('histYou');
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

  // ─── 辅助函数 ─────────────────────────────────────────────────────

  function _el(id) { return document.getElementById(id); }
  function _setText(id, val) { const e = _el(id); if (e) e.textContent = val; }
  function _setTextIfExists(id, val) { const e = _el(id); if (e) e.textContent = val; }

  return {
    render,
    showModal,
    hideModal,
    showRoundResultModal,
    showShowCardsConfirmModal,
    showSurrenderConfirmModal
  };
})();
