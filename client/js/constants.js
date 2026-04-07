'use strict';
window.AirPoker = window.AirPoker || {};

AirPoker.Constants = {
  SUITS: ['♠', '♥', '♦', '♣'],
  RANKS: ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'],

  // 数字牌点数（用于计算手牌总和，A=1）
  CARD_VALUES: {
    'A': 1, '2': 2, '3': 3, '4': 4, '5': 5,
    '6': 6, '7': 7, '8': 8, '9': 9, '10': 10,
    'J': 11, 'Q': 12, 'K': 13
  },

  // 牌型评估用点数（A=14，顺子低端 A=1 在 isStraight 中单独处理）
  RANK_VALUES: {
    'A': 14, '2': 2, '3': 3, '4': 4, '5': 5,
    '6': 6, '7': 7, '8': 8, '9': 9, '10': 10,
    'J': 11, 'Q': 12, 'K': 13
  },

  HAND_RANKS: {
    HIGH_CARD: 1,
    ONE_PAIR: 2,
    TWO_PAIR: 3,
    THREE_OF_A_KIND: 4,
    STRAIGHT: 5,
    FLUSH: 6,
    FULL_HOUSE: 7,
    FOUR_OF_A_KIND: 8,
    STRAIGHT_FLUSH: 9,
    ROYAL_FLUSH: 10
  },

  HAND_NAMES: {
    1: '高牌', 2: '一对', 3: '两对', 4: '三条',
    5: '顺子', 6: '同花', 7: '葫芦', 8: '四条',
    9: '同花顺', 10: '皇家同花顺'
  },

  INITIAL_SCORE:         5000,
  INITIAL_MIN_BET:       50,
  INITIAL_MIN_RAISE_FACTOR: 5,  // 每关第一回合：最低追注 = 底注 / 5
  BET_TIMER_SECONDS:     20,
  ROUNDS_PER_GAME:       5,
  FACE_UP_COUNT:         3,
  PEEK_LIMIT:            2,

  // ── 闯关模式：5 关配置 ────────────────────────────────────────────
  // firstRoundBet / firstRoundRaise 仅适用于每关第一回合
  CHALLENGE_LEVELS: [
    { aiScore: 5000,  firstRoundBet:  50,  firstRoundRaise:  10 },
    { aiScore: 10000, firstRoundBet: 100,  firstRoundRaise:  20 },
    { aiScore: 20000, firstRoundBet: 200,  firstRoundRaise:  40 },
    { aiScore: 50000, firstRoundBet: 400,  firstRoundRaise:  80 },
    { aiScore: 50000, firstRoundBet: 800,  firstRoundRaise: 160 },
  ],

  PHASES: {
    INIT:         'init',
    PEEK:         'peek',
    CARD_SELECT:  'card_select',
    BETTING:      'betting',
    ROUND_RESULT: 'round_result',
    GAME_RESULT:  'game_result'
  },

  RED_SUITS: ['♥', '♦']
};
