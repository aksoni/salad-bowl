export type GamePhase =
  | 'lobby'
  | 'teams'
  | 'word-submission'
  | 'playing'
  | 'round-summary'
  | 'game-over';

export type RoundType = 'describe' | 'charades' | 'one-word';

export interface Player {
  id: string;
  name: string;
  teamIndex: number;
  isHost: boolean;
  wordsSubmitted: boolean;
  avatarSeed: string;
  connected: boolean;
}

export interface Word {
  id: string;
  text: string;
  submittedBy: string;
}

export interface RoomSettings {
  wordsPerPlayer: number;
  turnDuration: number;
  rounds: RoundType[];
  startingLetter: string | null;
}

export interface CurrentTurn {
  teamIndex: number;
  clueGiverId: string;
  timeRemaining: number;
  isActive: boolean;
  isPaused: boolean;
}

export interface PlayerStats {
  playerId: string;
  playerName: string;
  teamIndex: number;
  pointsScored: number;  // words guessed as clue giver
  wordsSkipped: number;
  bestTurn: number;       // most words in a single turn
}

export interface WordStats {
  wordText: string;
  timesSkipped: number;
  timesGuessed: number;   // across all rounds
}

export interface GameStats {
  playerStats: PlayerStats[];
  mvp: [string, string];           // [team0 mvp name, team1 mvp name]
  toughestWord: string | null;     // most skipped
  easiestWord: string | null;      // never skipped, most guessed
  speedDemon: { playerName: string; count: number } | null; // most words in one turn
}

// Why the last turn ended early, so screens can say so: the timer ran out, or the clue giver got
// every word left except the ones they skipped (those go back in for the next player)
export type TurnEndReason = 'time-up' | 'out-of-words';

export interface GameState {
  roomCode: string;
  phase: GamePhase;
  players: Player[];
  settings: RoomSettings;
  teams: [string, string];
  currentRound: number;
  bowlCount: number;
  scores: [number, number];
  currentTurn: CurrentTurn | null;
  roundScores: Array<[number, number]>;
  stats: GameStats | null;
  lastTurnEnd: TurnEndReason | null;
  // The clue giver is away: when (ms since 1970) their turn moves on if they're not back
  turnPassesAt: number | null;
}

// Client -> Server events
export interface ClientEvents {
  'room:create': (data: { playerName: string }) => void;
  'room:join': (data: { roomCode: string; playerName: string }) => void;
  'room:rejoin': (data: { sessionToken: string }) => void;
  'room:settings': (data: { settings: Partial<RoomSettings> }) => void;
  'teams:setup': () => void;
  'teams:swap': (data: { playerId: string; teamIndex: number }) => void;
  'teams:randomize': () => void;
  'teams:confirm': () => void;
  'words:submit': (data: { words: string[] }) => void;
  'game:start': () => void;
  'turn:start': () => void;
  'turn:correct': () => void;
  'turn:skip': () => void;
  'turn:end': () => void;
  'round:next': () => void;
  'game:playAgain': () => void;
  'score:adjust': (data: { teamIndex: number; delta: number }) => void;
  'teams:rename': (data: { teamIndex: number; name: string }) => void;
  'reaction:send': (data: { emoji: string }) => void;
  // Answers at once; lets a phone coming back to the page check its connection is really alive
  'connection:check': (ack: () => void) => void;
  'dev:quickstart': (data: { playerName: string; phase?: 'words' | 'play' }) => void;
}

// Server -> Client events
export interface ServerEvents {
  'game:state': (state: GameState) => void;
  'game:error': (data: { message: string }) => void;
  'game:session': (data: { sessionToken: string }) => void;
  'turn:word': (data: { word: string }) => void;
  'turn:tick': (data: { timeRemaining: number }) => void;
  'reaction:broadcast': (data: { emoji: string; playerName: string }) => void;
}
