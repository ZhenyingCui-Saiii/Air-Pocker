'use strict';
window.AirPoker = window.AirPoker || {};

AirPoker.Deck = {
  create() {
    const { SUITS, RANKS, CARD_VALUES } = AirPoker.Constants;
    const deck = [];
    for (const suit of SUITS) {
      for (const rank of RANKS) {
        deck.push({ rank, suit, value: CARD_VALUES[rank] });
      }
    }
    return deck;
  },

  shuffle(deck) {
    const arr = [...deck];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  },

  // 从 deck[offset] 开始发 count 手牌，每手 5 张
  dealHands(deck, count, offset = 0) {
    const hands = [];
    for (let i = 0; i < count; i++) {
      const start = offset + i * 5;
      hands.push(deck.slice(start, start + 5));
    }
    return hands;
  }
};
