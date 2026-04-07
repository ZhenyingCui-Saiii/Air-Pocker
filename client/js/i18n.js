'use strict';
window.AirPoker = window.AirPoker || {};

// 国际化模块 — 支持中文（zh）和英文（en），语言偏好自动存储至 localStorage
AirPoker.I18n = (() => {
  // 从 localStorage 读取已保存的语言设置，默认中文
  let _lang = (typeof localStorage !== 'undefined' && localStorage.getItem('ap_lang')) || 'zh';

  // 牌型名称（按 HAND_RANKS 数字索引）
  const HAND_RANK_NAMES = {
    zh: { 1:'高牌', 2:'一对', 3:'两对', 4:'三条', 5:'顺子', 6:'同花', 7:'葫芦', 8:'四条', 9:'同花顺', 10:'皇家同花顺' },
    en: { 1:'High Card', 2:'One Pair', 3:'Two Pair', 4:'Three of a Kind', 5:'Straight', 6:'Flush', 7:'Full House', 8:'Four of a Kind', 9:'Straight Flush', 10:'Royal Flush' }
  };

  const STRINGS = {
    zh: {
      // ── 页头元信息 ──
      gameNumberLabel:   '第 {n} 局',
      roundLabel:        '回合 {n} / {total}',
      minBetLabel:       '起始下注: {n}',

      // ── 页头 ──
      playerScore:       '你的积分',
      aiScore:           'AI 积分',
      aiHandTitle:       'AI 对手的数字牌',
      playerHandTitle:   '你的数字牌',
      noCards:           '等待发牌…',
      aiPlayedLabel:     'AI 出牌',
      playerPlayedLabel: '你的出牌',
      potLabel:          '底池:',
      betLabel:          '当前注额:',
      timerHead:         '⏱ 你的思考时间',
      remainderTitle:    '公示余牌',
      remainderSub:      '双方可见',
      logTitle:          '游戏记录',
      exitBtn:           '✕',

      // ── 阶段提示 ──
      welcomeMsg:        '欢迎来到 Air Poker 空气扑克！发牌开始对决。',
      peekMsg:           '游戏开始前，你可以查看最多 {limit} 张牌的构成（已查看 {count}/{limit}）。',
      cardSelectMsg:     '回合 {n}：点击你的牌选择出牌。',
      cardSelectedMsg:   '你选出了 [{sum}]，等待 AI 选牌…',
      bettingMsg:        '下注阶段 — 底池: {pot} | 轮到 {whose} 行动',
      bettingWhoseYou:   '你的',
      bettingWhoseAI:    'AI的',
      roundResultMsg:    '回合 {n} 结果：{result} 底池 {pot} 分已结算。',
      roundWin:          '{name} 胜！',
      roundTie:          '平局！',
      gameResultMsg:     '第 {n} 局结束！{result} | 你: {ps}分 · AI: {as}分',
      gameWon:           '{name}获胜',
      gameTied:          '平局',

      // ── 按钮 ──
      startGame:         '开始游戏',
      startRounds:       '确认，开始出牌',
      nextRound:         '下一回合',
      viewSummary:       '查看本局总结',
      endGame:           '结束游戏',
      nextGame:          '开始下一局',
      restart:           '重新开始',
      peekBtn:           '查看构成',
      selectBtn:         '出这张牌',
      callBtn:           '跟注 {n}',
      raiseBtn:          '追注',
      showCardsBtn:      '开牌',
      surrenderBtn:      '投降',
      aiThinking:        'AI 思考中…',

      // ── 追注输入行 ──
      raiseLabel:        '追注 (≥ {n})',
      baseBetInfo:       '底注: {ante} × 2 已入池 | 当前最低追注: {min}',

      // ── 计时器 ──
      timerPenaltyMsg:   '超时！每秒扣 {n} 分',

      // ── 下注历史 ──
      histBoth:          '双方',
      histYou:           '你',
      histAI:            'AI',
      histAnte:          '底注入池 {n} × 2',
      histBet:           '追注 {n}',
      histCall:          '跟注 {n}',
      histFold:          '投降（本回合认输）',
      histCheck:         '双方开牌',
      histPenalty:       '⏱ 超时扣分 {n}',
      histAllin:         'All In — 投入全部 {n} 点',

      // ── 数字牌徽章 ──
      badgeOpen:         '明牌',
      badgeHidden:       '暗牌',

      // ── 回合结算弹窗 ──
      roundModalTitle:   '回合 {n} 结算',
      rrYou:             '你',
      rrAI:              'AI',
      rrWin:             '胜',
      rrLose:            '负',
      rrTie:             '平',
      rrPot:             '底池',
      rrRevealedAI:      '已揭示 AI 牌型',
      rrAISecret:        'AI 牌型对你保密',
      rrBothSecret:      '平局，双方牌型保密',
      rrHistTitle:       '本回合操作记录',
      rrEndFold:         '{who} 放弃，{other} 直接获胜',
      rrEndCheck:        '{who} 停止追注，双方开牌比大小',
      rrEndAllin:        '{who} All In，双方开牌比大小',
      rrEndDefault:      '回合结束',
      rrEndPrefix:       '终局：',

      // ── 局结算弹窗 ──
      gameModalTitle:    '第 {n} 局结束',
      gameWinner:        '{name} 赢得本局！',
      gameTieText:       '平局！',
      scoreYou:          '你',
      scoreAI:           'AI',
      matchOverText:     '比赛结束！某方积分耗尽。',
      nextGameInfo:      '下一局起始下注: {bet} | 先手: {first}',
      firstYou:          '你',
      firstAI:           'AI',

      // ── 开牌确认弹窗 ──
      showModalTitle:    '确认开牌',
      showDesc:          '双方牌型将立即揭示，数字大者赢得底池',
      showNormalFree:    '普通开牌 — 无需额外费用',
      showNormalCall:    '普通开牌 — 跟注 {n} 点',
      showAllin:         'All In 开牌 — 投入全部 {n} 点',
      showInsufficientWarn: '积分不足（需 {need} 点，你有 {have} 点）',

      // ── 投降确认弹窗 ──
      surrenderTitle:    '投降确认',
      surrenderDesc:     '确认本回合投降？',
      surrenderNote:     '对方将直接获得底池中的所有积分',
      confirmSurrender:  '确认投降',
      continueFight:     '继续战斗',

      // ── 退出弹窗 ──
      exitTitle:         '返回主菜单',
      exitConfirm:       '确定要返回主菜单吗？',
      exitNote:          '游戏进度将不会保存',
      exitConfirmBtn:    '确认返回',
      cancelBtn:         '取消',

      // ── 主菜单 ──
      menuTagline:       '策略 · 博弈 · 心理战',
      menuClassic:       '经典对战',
      menuCrazy:         '狂热模式',
      menuRules:         '游戏规则',
      menuComingSoon:    '即将上线',
      menuComingSoonFull:'狂热模式正在开发中，敬请期待！',
      menuComingSoonSub: '全新玩法即将登场',

      // ── 狂热模式 ──
      crazyBuildMsg:           '回合 {n}：从 {total} 张手牌中选 5 张组成本轮数字牌（{count}/5）',
      crazyLastRoundMsg:       '最终回合 — 手中 5 张牌已全部预选，确认后开始对决',
      crazyConfirmBtn:         '确认出牌',
      crazySelectedLabel:      '已选 {count}/5',
      crazyPreviewReady:       '{handName} · {sum} 点',
      crazyPreviewPicking:     '请继续选牌…',
      crazyAIBuilding:         'AI 正在组合手牌…',
      crazyHandTitle:          '你的手牌（{count} 张）',
      crazyAIHandTitle:        'AI 的手牌（{count} 张）',
      crazyNewBadge:           '新',
      crazyBuildTimerHead:     '⏱ 选牌时间',
      crazyKeptTitle:          '保留手牌（{count} 张）',
      crazyAIKeptTitle:        'AI 保留手牌（{count} 张）',
      crazyNoKeptCards:        '最终回合，无保留手牌',

      // ── 闯关模式 ──
      challengeLevelLabel:  '第 {n} 关',
      challengeWin:         '🎉 胜利！',
      challengeLevelClear:  '第 {n} 关通关',
      challengeLevelFail:   '第 {n} 关失败',
      challengeAdvanceDesc: '你的积分：{playerScore} · 下一关 AI：{aiScore} · 首回合底注：{bet}',
      challengeRetryDesc:   '积分恢复为进关时的 {score}，AI 重置至 {aiScore}',
      challengeAdvanceBtn:  '挑战第 {n} 关 ▶',
      challengeRetryBtn:    '重试本关',
      challengeAllClear:    '🏆 全部通关！',
      challengeAllClearDesc:'你完成了所有 5 关挑战！最终积分：{score}',
      challengeRestartBtn:  '重新开始',
      challengeMenuBtn:     '返回主菜单',

      // ── 游戏规则（游戏内 ? 按钮） ──
      rulesTitle:        '游戏规则',
      classicRulesTitle: '经典模式 — 规则说明',
      crazyRulesTitle:   '狂热模式 — 规则说明',

      // ── 游戏日志 ──
      logWelcome:        '欢迎来到 Air Poker 空气扑克！发牌开始对决。',
      logGameStart:      '第 {n} 局开始，起始下注额: {minBet}',
      logPeek:           '你查看了 [{sum}] 的构成：{handName}',
      logRoundStart:     '── 回合 {n} 开始 ──',
      logCardConfirm:    '出牌 → 你: {pSum} | AI: {aSum} | 底注: {ante}（底池: {pot}）',
      logBet:            '{name} 追注 {amount} | 底池: {pot}',
      logCall:           '{name} 跟注 {amount} | 底池: {pot}',
      logCheck:          '{name} 停止加注，开牌',
      logFold:           '{name} 放弃 → {winnerName} 获得底池 {pot}',
      logAllin:          '{name} All In {amount} 点开牌！',
      logShowCall:       '{name} 跟注 {amount} 选择开牌',
      logShowFree:       '{name} 直接开牌',
      logHalfReveal:     '{name} 支付 {amount} 半注开牌',
      logResolve:        '开牌: 你[{pSum}/{pHandName}] vs AI[{aSum}/{aHandName}] → {resultText}',
      logGameEnd:        '第 {n} 局结束 → {resultText} | 下局起始下注: {minBet}',
      logMatchOver:      '⚠ 一方积分归零，比赛结束！',
      logTimerPenalty:   '⏱ 超时扣分 {amount} | 你的积分: {score}',
      logCrazyNewDeal:   '庄家向双方各补发 5 张新牌',
      logCrazyRemainderReveal: '牌库已空，余牌公示',
      logCrazyNoMoreDeal:'最终回合 — 不再补牌',
      logCrazyBuild:     '你组合了：{handName}（{sum} 点）'
    },

    en: {
      // ── Header meta ──
      gameNumberLabel:   'Game {n}',
      roundLabel:        'Round {n} / {total}',
      minBetLabel:       'Min Bet: {n}',

      // ── Header ──
      playerScore:       'Your Score',
      aiScore:           'AI Score',
      aiHandTitle:       "AI's Number Cards",
      playerHandTitle:   'Your Number Cards',
      noCards:           'Waiting for deal…',
      aiPlayedLabel:     "AI's Card",
      playerPlayedLabel: 'Your Card',
      potLabel:          'Pot:',
      betLabel:          'Current Bet:',
      timerHead:         '⏱ Your Thinking Time',
      remainderTitle:    'Public Cards',
      remainderSub:      'Both see',
      logTitle:          'Game Log',
      exitBtn:           '✕',

      // ── Phase messages ──
      welcomeMsg:        'Welcome to Air Poker! Deal cards to begin.',
      peekMsg:           'Before play, you may peek at up to {limit} cards ({count}/{limit} used).',
      cardSelectMsg:     'Round {n}: Click a card to play it.',
      cardSelectedMsg:   'You played [{sum}] — waiting for AI…',
      bettingMsg:        'Betting — Pot: {pot} | {whose} turn',
      bettingWhoseYou:   'Your',
      bettingWhoseAI:    "AI's",
      roundResultMsg:    'Round {n}: {result} Pot of {pot} pts settled.',
      roundWin:          '{name} wins!',
      roundTie:          'Tie!',
      gameResultMsg:     'Game {n} over! {result} | You: {ps} · AI: {as}',
      gameWon:           '{name} wins',
      gameTied:          'Tie',

      // ── Buttons ──
      startGame:         'Start Game',
      startRounds:       'Confirm & Start Rounds',
      nextRound:         'Next Round',
      viewSummary:       'View Game Summary',
      endGame:           'End Game',
      nextGame:          'Start Next Game',
      restart:           'Restart',
      peekBtn:           'Peek',
      selectBtn:         'Play This Card',
      callBtn:           'Call {n}',
      raiseBtn:          'Raise',
      showCardsBtn:      'Show Cards',
      surrenderBtn:      'Surrender',
      aiThinking:        'AI is thinking…',

      // ── Raise input row ──
      raiseLabel:        'Raise (≥ {n})',
      baseBetInfo:       'Ante: {ante} × 2 in pot | Min raise: {min}',

      // ── Timer ──
      timerPenaltyMsg:   'Timeout! -{n} pts/sec',

      // ── Bet history ──
      histBoth:          'Both',
      histYou:           'You',
      histAI:            'AI',
      histAnte:          'Ante {n} × 2',
      histBet:           'Raise {n}',
      histCall:          'Call {n}',
      histFold:          'Surrendered',
      histCheck:         'Showdown',
      histPenalty:       '⏱ Timeout penalty {n}',
      histAllin:         'All In — {n} pts',

      // ── Number card badges ──
      badgeOpen:         'OPEN',
      badgeHidden:       'HIDDEN',

      // ── Round result modal ──
      roundModalTitle:   'Round {n} Result',
      rrYou:             'YOU',
      rrAI:              'AI',
      rrWin:             'WIN',
      rrLose:            'LOSE',
      rrTie:             'TIE',
      rrPot:             'Pot',
      rrRevealedAI:      "AI's hand revealed",
      rrAISecret:        "AI's hand is secret",
      rrBothSecret:      'Tie — hands secret',
      rrHistTitle:       'Round History',
      rrEndFold:         '{who} surrendered, {other} wins',
      rrEndCheck:        '{who} stopped raising — showdown',
      rrEndAllin:        '{who} went All In — showdown',
      rrEndDefault:      'Round ended',
      rrEndPrefix:       'Result: ',

      // ── Game result modal ──
      gameModalTitle:    'Game {n} Over',
      gameWinner:        '{name} wins the game!',
      gameTieText:       'Tie!',
      scoreYou:          'You',
      scoreAI:           'AI',
      matchOverText:     'Match over! A player ran out of chips.',
      nextGameInfo:      'Next game min bet: {bet} | First: {first}',
      firstYou:          'You',
      firstAI:           'AI',

      // ── Show cards modal ──
      showModalTitle:    'Confirm Showdown',
      showDesc:          'Cards revealed immediately — higher number wins the pot',
      showNormalFree:    'Normal Show — No extra cost',
      showNormalCall:    'Normal Show — Call {n} pts',
      showAllin:         'All In Show — Bet all {n} pts',
      showInsufficientWarn: 'Insufficient chips (need {need}, have {have})',

      // ── Surrender modal ──
      surrenderTitle:    'Surrender Confirmation',
      surrenderDesc:     'Confirm surrender this round?',
      surrenderNote:     'Opponent wins all chips in the pot',
      confirmSurrender:  'Confirm Surrender',
      continueFight:     'Keep Fighting',

      // ── Exit modal ──
      exitTitle:         'Return to Menu',
      exitConfirm:       'Return to the main menu?',
      exitNote:          'Game progress will not be saved',
      exitConfirmBtn:    'Confirm',
      cancelBtn:         'Cancel',

      // ── Main menu ──
      menuTagline:       'Strategy · Bluff · Mind Games',
      menuClassic:       'Classic Mode',
      menuCrazy:         'Crazy Mode',
      menuRules:         'Game Rules',
      menuComingSoon:    'Coming Soon',
      menuComingSoonFull:'Crazy Mode is coming — stay tuned!',
      menuComingSoonSub: 'A whole new way to play',

      // ── Crazy Mode ──
      crazyBuildMsg:           'Round {n}: Pick 5 from {total} cards ({count}/5 selected)',
      crazyLastRoundMsg:       'Final round — all 5 cards pre-selected. Confirm to play.',
      crazyConfirmBtn:         'Play Hand',
      crazySelectedLabel:      '{count}/5 selected',
      crazyPreviewReady:       '{handName} · {sum} pts',
      crazyPreviewPicking:     'Keep selecting…',
      crazyAIBuilding:         'AI is building its hand…',
      crazyHandTitle:          'Your Hand ({count} cards)',
      crazyAIHandTitle:        "AI's Hand ({count} cards)",
      crazyNewBadge:           'NEW',
      crazyBuildTimerHead:     '⏱ Build Time',
      crazyKeptTitle:          'Kept Hand ({count})',
      crazyAIKeptTitle:        "AI's Kept Hand ({count})",
      crazyNoKeptCards:        'Final round — no cards kept',

      // ── Challenge Mode ──
      challengeLevelLabel:  'Level {n}',
      challengeWin:         '🎉 Victory!',
      challengeLevelClear:  'Level {n} Cleared',
      challengeLevelFail:   'Level {n} Failed',
      challengeAdvanceDesc: 'Your score: {playerScore} · Next AI: {aiScore} · First-round bet: {bet}',
      challengeRetryDesc:   'Score restored to {score} · AI resets to {aiScore}',
      challengeAdvanceBtn:  'Challenge Level {n} ▶',
      challengeRetryBtn:    'Retry This Level',
      challengeAllClear:    '🏆 All Levels Cleared!',
      challengeAllClearDesc:'You beat all 5 levels! Final score: {score}',
      challengeRestartBtn:  'Restart',
      challengeMenuBtn:     'Main Menu',

      // ── In-game rules button ──
      rulesTitle:        'Game Rules',
      classicRulesTitle: 'Classic Mode — Rules',
      crazyRulesTitle:   'Crazy Mode — Rules',

      // ── Game log ──
      logWelcome:        'Welcome to Air Poker! Deal to begin.',
      logGameStart:      'Game {n} started. Min bet: {minBet}',
      logPeek:           'You peeked at [{sum}]: {handName}',
      logRoundStart:     '── Round {n} starts ──',
      logCardConfirm:    'Cards → You: {pSum} | AI: {aSum} | Ante: {ante} (Pot: {pot})',
      logBet:            '{name} raised {amount} | Pot: {pot}',
      logCall:           '{name} called {amount} | Pot: {pot}',
      logCheck:          '{name} stopped — showdown',
      logFold:           '{name} folded → {winnerName} wins pot {pot}',
      logAllin:          '{name} All In {amount} pts — showdown!',
      logShowCall:       '{name} called {amount} — showdown',
      logShowFree:       '{name} shows cards',
      logHalfReveal:     '{name} paid {amount} — half reveal',
      logResolve:        'Showdown: You[{pSum}/{pHandName}] vs AI[{aSum}/{aHandName}] → {resultText}',
      logGameEnd:        'Game {n} ended → {resultText} | Next min bet: {minBet}',
      logMatchOver:      '⚠ A player ran out of chips — match over!',
      logTimerPenalty:   '⏱ Timeout penalty {amount} | Your score: {score}',
      logCrazyNewDeal:   'Dealer dealt 5 new cards to each player',
      logCrazyRemainderReveal: 'Deck empty — 2 public cards revealed',
      logCrazyNoMoreDeal:'Final round — no more cards dealt',
      logCrazyBuild:     'You built: {handName} ({sum} pts)'
    }
  };

  // 翻译函数，支持 {变量名} 占位符替换
  function t(key, vars) {
    let str = (STRINGS[_lang] || STRINGS.zh)[key];
    if (str === undefined) str = (STRINGS.zh)[key] || key;
    if (vars) {
      for (const [k, v] of Object.entries(vars)) {
        str = str.replace(new RegExp(`\\{${k}\\}`, 'g'), v);
      }
    }
    return str;
  }

  // 根据牌型等级返回当前语言的牌型名称
  function handRankName(rank) {
    return (HAND_RANK_NAMES[_lang] || HAND_RANK_NAMES.zh)[rank] || '?';
  }

  function setLang(lang) {
    if (lang === 'zh' || lang === 'en') {
      _lang = lang;
      if (typeof localStorage !== 'undefined') localStorage.setItem('ap_lang', lang);
    }
  }

  function getLang() { return _lang; }

  return { t, handRankName, setLang, getLang };
})();
