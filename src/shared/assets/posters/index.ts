// src/shared/assets/posters/index.ts
// Each game's poster, in three shapes (sticker style, drawn from the
// avatars; source in posters-v2/source.html):
//   POSTER_BY_GAME       2:3 portrait: Party Group strip, poster wall
//   WIDE_POSTER_BY_GAME  wide banner: the game info card
//   NOW_PLAYING_BY_GAME  phone-tall riso print: the "Now playing" screen
import type { GameType } from '../../types';

export const POSTER_BY_GAME: Partial<Record<GameType, number>> = {
    imposter: require('./imposter.jpg'),
    'roof-race': require('./roof-race.jpg'),
    'match-the-following': require('./match-the-following.jpg'),
    'court-of-thieves': require('./court-of-thieves.jpg'),
    'pass-the-bomb': require('./bomb-story.jpg'),
    'quiz-board': require('./quiz-board.jpg'),
    'money-laundromat': require('./money-laundromat.jpg'),
    'card-clash': require('./card-stats.jpg'),
    'clash-holdem': require('./holdem-deck.jpg'),
    'stop-the-timer': require('./stop-the-timer.jpg'),
};

export const WIDE_POSTER_BY_GAME: Partial<Record<GameType, number>> = {
    imposter: require('./wide/imposter.jpg'),
    'roof-race': require('./wide/roof-race.jpg'),
    'match-the-following': require('./wide/match-the-following.jpg'),
    'court-of-thieves': require('./wide/court-of-thieves.jpg'),
    'pass-the-bomb': require('./wide/bomb-story.jpg'),
    'quiz-board': require('./wide/quiz-board.jpg'),
    'money-laundromat': require('./wide/money-laundromat.jpg'),
    'card-clash': require('./wide/card-stats.jpg'),
    'clash-holdem': require('./wide/holdem-deck.jpg'),
    'stop-the-timer': require('./wide/stop-the-timer.jpg'),
};
/** Width ÷ height of the wide posters. */
export const WIDE_POSTER_RATIO = 1440 / 840;

// The title is part of these, so the Now playing screen doesn't add its own.
export const NOW_PLAYING_BY_GAME: Partial<Record<GameType, number>> = {
    imposter: require('./now-playing/imposter.jpg'),
    'roof-race': require('./now-playing/roof-race.jpg'),
    'match-the-following': require('./now-playing/match-the-following.jpg'),
    'court-of-thieves': require('./now-playing/court-of-thieves.jpg'),
    'pass-the-bomb': require('./now-playing/bomb-story.jpg'),
    'quiz-board': require('./now-playing/quiz-board.jpg'),
    'money-laundromat': require('./now-playing/money-laundromat.jpg'),
    'card-clash': require('./now-playing/card-stats.jpg'),
    'clash-holdem': require('./now-playing/holdem-deck.jpg'),
    'stop-the-timer': require('./now-playing/stop-the-timer.jpg'),
};
