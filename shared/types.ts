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
  'dev:quickstart': (data: { playerName: string; phase?: 'words' | 'play' }) => void;
}

// Server -> Client events
export interface ServerEvents {
  'game:state': (state: GameState) => void;
  'game:error': (data: { message: string }) => void;
  'game:session': (data: { sessionToken: string }) => void;
  'turn:word': (data: { word: string }) => void;
  'turn:tick': (data: { timeRemaining: number }) => void;
}
