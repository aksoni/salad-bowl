import { nanoid } from 'nanoid';
import type {
  GamePhase,
  GameState,
  GameStats,
  PlayerStats,
  Player,
  RoomSettings,
  RoundType,
  Word,
  CurrentTurn,
  TurnEndReason,
} from '../../../shared/types.js';
import { MAX_WORDS_PER_SLIP, countWords } from '../../../shared/slips.js';

const ROUND_TYPES: readonly RoundType[] = ['describe', 'one-word', 'charades'];

// Everything needed to carry a room over a server restart (see persist.ts). Maps are stored as
// lists of entries, and the turn order by player id
export interface RoomSnapshot {
  version: 1;
  code: string;
  phase: GamePhase;
  players: Player[];
  settings: RoomSettings;
  teams: [string, string];
  words: Word[];
  bowl: Word[];
  setAside: Word[];
  currentRound: number;
  scores: [number, number];
  roundScores: Array<[number, number]>;
  currentTurn: CurrentTurn | null;
  currentWordId: string | null;
  lastTurnEnd: TurnEndReason | null;
  turnsStarted: number;
  lastTurnStarted: Array<[string, number]>;
  startingLetterWasRandom: boolean;
  sessionTokens: Array<[string, string]>;
  playerCorrectCounts: Array<[string, number]>;
  playerSkipCounts: Array<[string, number]>;
  playerBestTurns: Array<[string, number]>;
  wordSkipCounts: Array<[string, number]>;
  wordGuessedCounts: Array<[string, number]>;
  currentTurnCorrectCount: number;
  stats: GameStats | null;
  lastActivity: number;
}

const DEFAULT_SETTINGS: RoomSettings = {
  wordsPerPlayer: 3,
  turnDuration: 60,
  // Matches the client's DEFAULT_ROUNDS (client/src/lib/rounds.ts)
  rounds: ['describe', 'one-word', 'charades'],
  startingLetter: null,
};

export class Room {
  code: string;
  phase: GamePhase = 'lobby';
  players: Player[] = [];
  settings: RoomSettings = { ...DEFAULT_SETTINGS };
  teams: [string, string] = ['Team Avocado', 'Team Tomato'];
  words: Word[] = [];
  bowl: Word[] = [];
  currentRound = 0;
  scores: [number, number] = [0, 0];
  roundScores: Array<[number, number]> = [];
  currentTurn: CurrentTurn | null = null;
  turnTimer: ReturnType<typeof setInterval> | null = null;
  currentWord: Word | null = null;
  // Words skipped this turn: out of the bowl until the turn ends, then back in for the next player
  private setAside: Word[] = [];
  lastTurnEnd: TurnEndReason | null = null;
  // Set while the clue giver is away; see GameState
  turnPassesAt: number | null = null;
  // Turn order within each team: the next clue giver is whoever on the team, of those here, has
  // waited longest since they last started a turn (not yet counts as longest), ties in seat order.
  // So a player who's away when their turn comes keeps their place and goes next once they're
  // back, and nobody else's place shifts. Keyed by the player, which survives reconnects
  private turnsStarted = 0;
  private lastTurnStarted = new Map<Player, number>();
  // True when the host left the letter on "Random" and this game's letter was picked for them
  private startingLetterWasRandom = false;

  // Session tokens for reconnection: token -> playerId (original)
  sessionTokens = new Map<string, string>();
  // Reverse lookup: playerId -> token
  playerTokens = new Map<string, string>();

  // Stats tracking
  private playerCorrectCounts = new Map<string, number>();
  private playerSkipCounts = new Map<string, number>();
  private playerBestTurns = new Map<string, number>();
  private wordSkipCounts = new Map<string, number>();
  private wordGuessedCounts = new Map<string, number>();
  private currentTurnCorrectCount = 0;
  stats: GameStats | null = null;
  lastActivity: number = Date.now();

  constructor(code: string) {
    this.code = code;
  }

  touch(): void {
    this.lastActivity = Date.now();
  }

  addPlayer(id: string, name: string, isHost: boolean): { player: Player; sessionToken: string } {
    this.touch();
    const avatarSeed = nanoid(10);
    const player: Player = {
      id,
      name,
      teamIndex: 0,
      isHost,
      wordsSubmitted: false,
      avatarSeed,
      connected: true,
    };
    this.players.push(player);

    // Generate session token
    const sessionToken = nanoid(24);
    this.sessionTokens.set(sessionToken, id);
    this.playerTokens.set(id, sessionToken);

    return { player, sessionToken };
  }

  // Mark player as disconnected instead of removing (for reconnection)
  disconnectPlayer(id: string): void {
    const player = this.getPlayer(id);
    if (player) {
      player.connected = false;
    }
  }

  // Fully remove a disconnected player (cleanup)
  removePlayer(id: string): void {
    const leaving = this.getPlayer(id);
    if (leaving) this.lastTurnStarted.delete(leaving);
    const token = this.playerTokens.get(id);
    if (token) {
      this.sessionTokens.delete(token);
      this.playerTokens.delete(id);
    }
    this.players = this.players.filter((p) => p.id !== id);
    // If host left, assign new host
    if (this.players.length > 0 && !this.players.some((p) => p.isHost)) {
      const connected = this.players.find((p) => p.connected);
      if (connected) connected.isHost = true;
      else this.players[0].isHost = true;
    }
  }

  // Reconnect a player using session token, returns the player or null
  reconnectPlayer(sessionToken: string, newSocketId: string): Player | null {
    const oldId = this.sessionTokens.get(sessionToken);
    if (!oldId) return null;

    const player = this.players.find((p) => p.id === oldId);
    if (!player) return null;

    // Update mappings
    this.sessionTokens.delete(sessionToken);
    this.playerTokens.delete(oldId);

    const newToken = nanoid(24);
    this.sessionTokens.set(newToken, newSocketId);
    this.playerTokens.set(newSocketId, newToken);

    // Update player
    player.id = newSocketId;
    player.connected = true;

    // Their stats, slips and results are filed under their id, which changes with each connection
    for (const counts of [this.playerCorrectCounts, this.playerSkipCounts, this.playerBestTurns]) {
      const n = counts.get(oldId);
      if (n !== undefined) {
        counts.delete(oldId);
        counts.set(newSocketId, n);
      }
    }
    for (const word of this.words) {
      if (word.submittedBy === oldId) word.submittedBy = newSocketId;
    }
    for (const ps of this.stats?.playerStats ?? []) {
      if (ps.playerId === oldId) ps.playerId = newSocketId;
    }

    // If this player was the clue giver, update the turn reference
    if (this.currentTurn && this.currentTurn.clueGiverId === oldId) {
      this.currentTurn.clueGiverId = newSocketId;
    }

    return player;
  }

  getNewSessionToken(playerId: string): string | null {
    return this.playerTokens.get(playerId) ?? null;
  }

  getPlayer(id: string): Player | undefined {
    return this.players.find((p) => p.id === id);
  }

  getHost(): Player | undefined {
    return this.players.find((p) => p.isHost);
  }

  hasConnectedPlayers(): boolean {
    return this.players.some((p) => p.connected);
  }

  // From the first turn until Play Again. Players who step away keep their place all this time
  get gameUnderWay(): boolean {
    return this.phase === 'playing' || this.phase === 'round-summary' || this.phase === 'game-over';
  }

  // The host has been away a while during a game: a player who's here takes over, so the game
  // isn't stuck on host-only buttons (Start Next Round, Play Again). Returns whether it moved
  handHostOver(fromId: string): boolean {
    const from = this.getPlayer(fromId);
    const to = this.players.find((p) => p.connected);
    if (!from?.isHost || from.connected || !to) return false;
    from.isHost = false;
    to.isHost = true;
    return true;
  }

  // If the starting letter is on "Random" (null), pick one for this game
  pickStartingLetterIfRandom(): void {
    if (this.settings.startingLetter !== null) return;
    const letters = 'ABCDEFGHIJKLMNOPRSTW';
    this.settings.startingLetter = letters[Math.floor(Math.random() * letters.length)];
    this.startingLetterWasRandom = true;
  }

  updateSettings(settings: Partial<RoomSettings>): void {
    // Only allow settings changes in lobby phase
    if (this.phase !== 'lobby') return;
    const next = { ...settings };
    if (next.rounds !== undefined) {
      // Any order the host likes, but each kind of round at most once and at least one round
      const rounds = Array.isArray(next.rounds)
        ? [...new Set(next.rounds.filter((r) => ROUND_TYPES.includes(r)))]
        : [];
      if (rounds.length > 0) next.rounds = rounds;
      else delete next.rounds;
    }
    this.settings = { ...this.settings, ...next };
  }

  autoBalanceTeams(): void {
    const shuffled = [...this.players].sort(() => Math.random() - 0.5);
    shuffled.forEach((player, i) => {
      player.teamIndex = i % 2;
    });
  }

  swapPlayerTeam(playerId: string, teamIndex: number): void {
    const player = this.getPlayer(playerId);
    if (player) {
      player.teamIndex = teamIndex;
    }
  }

  getTeamPlayers(teamIndex: number): Player[] {
    return this.players.filter((p) => p.teamIndex === teamIndex);
  }

  getConnectedTeamPlayers(teamIndex: number): Player[] {
    return this.players.filter((p) => p.teamIndex === teamIndex && p.connected);
  }

  submitWords(playerId: string, wordTexts: string[]): { success: boolean; error?: string } {
    this.touch();
    const player = this.getPlayer(playerId);
    if (!player) return { success: false, error: 'Player not found' };

    // The same checks as the entry screen, for a client that skips them
    if (!Array.isArray(wordTexts) || wordTexts.length !== this.settings.wordsPerPlayer) {
      return { success: false, error: `Fill in all ${this.settings.wordsPerPlayer} slips` };
    }
    for (const w of wordTexts) {
      if (typeof w !== 'string' || !w.trim()) {
        return { success: false, error: `Fill in all ${this.settings.wordsPerPlayer} slips` };
      }
      if (countWords(w) > MAX_WORDS_PER_SLIP) {
        return { success: false, error: `Each slip can have up to ${MAX_WORDS_PER_SLIP} words` };
      }
    }
    if (this.settings.startingLetter) {
      const letter = this.settings.startingLetter.toUpperCase();
      for (const w of wordTexts) {
        if (!w.trim().toUpperCase().startsWith(letter)) {
          return { success: false, error: `Every slip must start with the letter "${letter}"` };
        }
      }
    }

    // Remove any previously submitted words by this player
    this.words = this.words.filter((w) => w.submittedBy !== playerId);

    const newWords: Word[] = wordTexts.map((text) => ({
      id: nanoid(8),
      text: text.trim(),
      submittedBy: playerId,
    }));

    this.words.push(...newWords);
    player.wordsSubmitted = true;
    return { success: true };
  }

  allWordsSubmitted(): boolean {
    return this.players.every((p) => p.wordsSubmitted);
  }

  renameTeam(teamIndex: number, name: string): void {
    if (this.phase !== 'teams') return;
    if (teamIndex !== 0 && teamIndex !== 1) return;
    const trimmed = name.trim().slice(0, 24);
    if (!trimmed) return;
    this.touch();
    this.teams[teamIndex] = trimmed;
  }

  startGame(): void {
    this.touch();
    this.phase = 'playing';
    this.currentRound = 0;
    this.scores = [0, 0];
    this.roundScores = [];
    this.lastTurnStarted.clear();
    this.turnsStarted = 0;
    this.fillBowl();
    this.setupNextTurn();
  }

  fillBowl(): void {
    this.bowl = [...this.words].sort(() => Math.random() - 0.5);
    this.setAside = [];
  }

  // Every word left in the bowl was guessed, but the clue giver skipped some this turn: those
  // can't come back until the next player, so the turn ends rather than the round
  get onlySkippedWordsLeft(): boolean {
    return this.bowl.length === 0 && this.setAside.length > 0;
  }

  setupNextTurn(): void {
    // Alternate between teams
    const teamIndex = this.currentTurn
      ? (this.currentTurn.teamIndex + 1) % 2
      : 0;

    const teamPlayers = this.getConnectedTeamPlayers(teamIndex);
    if (teamPlayers.length === 0) {
      // If no connected players on this team, try the other team
      const otherTeam = this.getConnectedTeamPlayers((teamIndex + 1) % 2);
      if (otherTeam.length === 0) return;
      // Skip to other team
      return this.setupTurnForTeam((teamIndex + 1) % 2);
    }

    this.setupTurnForTeam(teamIndex);
  }

  // To the team's player who's waited longest, of those here (or of all of them, evenIfAway)
  private setupTurnForTeam(teamIndex: number, { evenIfAway = false } = {}): void {
    const teamPlayers = evenIfAway
      ? this.players.filter((p) => p.teamIndex === teamIndex)
      : this.getConnectedTeamPlayers(teamIndex);
    if (teamPlayers.length === 0) return;

    // See lastTurnStarted. reduce keeps the earlier player on a tie, so seat order breaks ties
    const waited = (p: Player) => this.lastTurnStarted.get(p) ?? -1;
    const clueGiver = teamPlayers.reduce((next, p) => (waited(p) < waited(next) ? p : next));

    this.currentTurn = {
      teamIndex,
      clueGiverId: clueGiver.id,
      timeRemaining: this.settings.turnDuration,
      isActive: false,
      isPaused: false,
    };
    this.currentWord = null;
  }

  // The clue giver has been away too long. If their turn was under way (it paused when they
  // left), it ends as if time ran out. If it hadn't started, their team keeps the turn and it goes
  // to the team's next player who's here, so the team doesn't lose a turn
  passTurnFromAwayClueGiver(): void {
    if (!this.currentTurn) return;
    const { teamIndex, isPaused: turnWasUnderWay } = this.currentTurn;
    this.turnPassesAt = null;
    this.endTurn();

    if (!this.hasConnectedPlayers()) {
      // Nobody's here to take it (everyone's phone is away for a break, say). The next team is still
      // up after a turn that was under way, so it goes to whoever's next in line there, away or
      // not; a turn that hadn't started stays put. Either way, if they're still away once others
      // are back, they get the usual wait before it moves on (see rejoinRoom in handlers.ts)
      if (turnWasUnderWay) this.setupTurnForTeam((teamIndex + 1) % 2, { evenIfAway: true });
      return;
    }
    if (turnWasUnderWay || this.getConnectedTeamPlayers(teamIndex).length === 0) {
      this.setupNextTurn();
      return;
    }
    // The away player never started, so they keep their place at the front for when they're back
    this.setupTurnForTeam(teamIndex);
  }

  startTurn(): void {
    this.touch();
    if (!this.currentTurn) return;
    this.currentTurn.isActive = true;
    this.currentTurn.isPaused = false;
    this.currentTurnCorrectCount = 0;
    // Their place in the team's turn order goes to the back (see lastTurnStarted)
    const giver = this.getPlayer(this.currentTurn.clueGiverId);
    if (giver) this.lastTurnStarted.set(giver, ++this.turnsStarted);
    this.drawNextWord();
  }

  pauseTurn(): void {
    if (!this.currentTurn) return;
    this.currentTurn.isPaused = true;
    if (this.turnTimer) {
      clearInterval(this.turnTimer);
      this.turnTimer = null;
    }
  }

  resumeTurn(): void {
    if (!this.currentTurn) return;
    this.currentTurn.isPaused = false;
  }

  drawNextWord(): Word | null {
    if (this.bowl.length === 0) return null;
    this.currentWord = this.bowl[0];
    return this.currentWord;
  }

  markCorrect(): Word | null {
    this.touch();
    if (!this.currentTurn || !this.currentWord) return null;

    const clueGiverId = this.currentTurn.clueGiverId;
    const wordText = this.currentWord.text;

    // Remove word from bowl
    this.bowl = this.bowl.filter((w) => w.id !== this.currentWord!.id);

    // Add score
    this.scores[this.currentTurn.teamIndex]++;

    // Track stats
    this.playerCorrectCounts.set(
      clueGiverId,
      (this.playerCorrectCounts.get(clueGiverId) ?? 0) + 1
    );
    this.wordGuessedCounts.set(
      wordText,
      (this.wordGuessedCounts.get(wordText) ?? 0) + 1
    );
    this.currentTurnCorrectCount++;

    const guessedWord = this.currentWord;
    this.currentWord = null;

    // Check if bowl is empty (round over)
    if (this.bowl.length === 0) {
      return guessedWord;
    }

    // Draw next word
    this.drawNextWord();
    return guessedWord;
  }

  skipWord(): void {
    this.touch();
    if (!this.currentTurn || !this.currentWord || this.bowl.length <= 1) return;

    const clueGiverId = this.currentTurn.clueGiverId;
    const wordText = this.currentWord.text;

    // -1 penalty for skipping
    this.scores[this.currentTurn.teamIndex] = Math.max(
      0,
      this.scores[this.currentTurn.teamIndex] - 1
    );

    // Track stats
    this.playerSkipCounts.set(
      clueGiverId,
      (this.playerSkipCounts.get(clueGiverId) ?? 0) + 1
    );
    this.wordSkipCounts.set(
      wordText,
      (this.wordSkipCounts.get(wordText) ?? 0) + 1
    );

    // A skipped word is out for the rest of this turn; endTurn puts it back in the bowl for the
    // next player. Skipping the bowl's last word isn't allowed (checked above)
    this.bowl = this.bowl.filter((w) => w.id !== this.currentWord!.id);
    this.setAside.push(this.currentWord);

    this.drawNextWord();
  }

  adjustScore(teamIndex: number, delta: number): void {
    if (teamIndex !== 0 && teamIndex !== 1) return;
    this.scores[teamIndex] = Math.max(0, this.scores[teamIndex] + delta);
  }

  endTurn(reason: TurnEndReason | null = null): void {
    if (this.turnTimer) {
      clearInterval(this.turnTimer);
      this.turnTimer = null;
    }
    this.currentWord = null;
    this.lastTurnEnd = reason;

    // Mix this turn's skipped words back into the bowl for the next player
    for (const word of this.setAside) {
      this.bowl.splice(Math.floor(Math.random() * (this.bowl.length + 1)), 0, word);
    }
    this.setAside = [];

    if (this.currentTurn) {
      // Record best turn for this clue giver
      const clueGiverId = this.currentTurn.clueGiverId;
      const prevBest = this.playerBestTurns.get(clueGiverId) ?? 0;
      if (this.currentTurnCorrectCount > prevBest) {
        this.playerBestTurns.set(clueGiverId, this.currentTurnCorrectCount);
      }

      this.currentTurn.isActive = false;
      this.currentTurn.isPaused = false;
    }
    // Counted afresh next turn (startTurn does too), so a turn that passes before it starts
    // isn't credited with the last one's
    this.currentTurnCorrectCount = 0;
  }

  endRound(): void {
    this.endTurn();
    this.roundScores.push([...this.scores]);
    this.phase = 'round-summary';
  }

  advanceToNextRound(): boolean {
    this.currentRound++;
    if (this.currentRound >= this.settings.rounds.length) {
      this.phase = 'game-over';
      this.stats = this.computeStats();
      return false;
    }

    this.phase = 'playing';
    this.fillBowl();
    // Each team's turn order (lastTurnStarted) carries on into the new round
    if (!this.carryTurnIntoNewRound()) this.setupNextTurn();
    return true;
  }

  // Whoever emptied the bowl starts the new round with the time they had left. The finished turn
  // is still current (its clue giver kept up to date if they reconnected), so it's reused as is.
  // Falls back to the usual next turn if they ran out the clock or are no longer here
  private carryTurnIntoNewRound(): boolean {
    const turn = this.currentTurn;
    if (!turn || turn.timeRemaining <= 0) return false;
    const stillHere = this.getConnectedTeamPlayers(turn.teamIndex).some((p) => p.id === turn.clueGiverId);
    if (!stillHere) return false;
    turn.isActive = false;
    turn.isPaused = false;
    this.currentWord = null;
    return true;
  }

  private computeStats(): GameStats {
    // Build player stats
    const playerStats: PlayerStats[] = this.players.map((p) => ({
      playerId: p.id,
      playerName: p.name,
      teamIndex: p.teamIndex,
      pointsScored: this.playerCorrectCounts.get(p.id) ?? 0,
      wordsSkipped: this.playerSkipCounts.get(p.id) ?? 0,
      bestTurn: this.playerBestTurns.get(p.id) ?? 0,
    }));

    // MVP per team: highest pointsScored on each team
    const team0 = playerStats.filter((s) => s.teamIndex === 0);
    const team1 = playerStats.filter((s) => s.teamIndex === 1);
    const mvp0 = team0.sort((a, b) => b.pointsScored - a.pointsScored)[0];
    const mvp1 = team1.sort((a, b) => b.pointsScored - a.pointsScored)[0];

    // Toughest word: most skipped
    let toughestWord: string | null = null;
    let maxSkips = 0;
    for (const [word, skips] of this.wordSkipCounts) {
      if (skips > maxSkips) {
        maxSkips = skips;
        toughestWord = word;
      }
    }

    // Easiest word: never skipped, most guessed
    let easiestWord: string | null = null;
    let maxGuesses = 0;
    for (const [word, guesses] of this.wordGuessedCounts) {
      const skips = this.wordSkipCounts.get(word) ?? 0;
      if (skips === 0 && guesses > maxGuesses) {
        maxGuesses = guesses;
        easiestWord = word;
      }
    }

    // Speed demon: player with highest bestTurn
    let speedDemon: { playerName: string; count: number } | null = null;
    for (const s of playerStats) {
      if (s.bestTurn > 0 && (!speedDemon || s.bestTurn > speedDemon.count)) {
        speedDemon = { playerName: s.playerName, count: s.bestTurn };
      }
    }

    return {
      playerStats,
      mvp: [mvp0?.playerName ?? '', mvp1?.playerName ?? ''],
      toughestWord,
      easiestWord,
      speedDemon,
    };
  }

  resetForNewGame(): void {
    this.touch();
    this.phase = 'lobby';
    this.words = [];
    this.bowl = [];
    this.setAside = [];
    this.lastTurnEnd = null;
    this.turnPassesAt = null;
    this.currentRound = 0;
    this.scores = [0, 0];
    this.roundScores = [];
    this.currentTurn = null;
    this.currentWord = null;
    this.lastTurnStarted.clear();
    this.turnsStarted = 0;
    // Put the letter back on "Random" so the next game gets a fresh one
    if (this.startingLetterWasRandom) {
      this.settings.startingLetter = null;
      this.startingLetterWasRandom = false;
    }
    this.stats = null;
    this.playerCorrectCounts.clear();
    this.playerSkipCounts.clear();
    this.playerBestTurns.clear();
    this.wordSkipCounts.clear();
    this.wordGuessedCounts.clear();
    this.currentTurnCorrectCount = 0;
    this.players.forEach((p) => {
      p.wordsSubmitted = false;
    });
    if (this.turnTimer) {
      clearInterval(this.turnTimer);
      this.turnTimer = null;
    }
  }

  snapshot(): RoomSnapshot {
    return {
      version: 1,
      code: this.code,
      phase: this.phase,
      players: this.players,
      settings: this.settings,
      teams: this.teams,
      words: this.words,
      bowl: this.bowl,
      setAside: this.setAside,
      currentRound: this.currentRound,
      scores: this.scores,
      roundScores: this.roundScores,
      currentTurn: this.currentTurn,
      currentWordId: this.currentWord?.id ?? null,
      lastTurnEnd: this.lastTurnEnd,
      turnsStarted: this.turnsStarted,
      lastTurnStarted: [...this.lastTurnStarted].map(([player, n]) => [player.id, n]),
      startingLetterWasRandom: this.startingLetterWasRandom,
      sessionTokens: [...this.sessionTokens],
      playerCorrectCounts: [...this.playerCorrectCounts],
      playerSkipCounts: [...this.playerSkipCounts],
      playerBestTurns: [...this.playerBestTurns],
      wordSkipCounts: [...this.wordSkipCounts],
      wordGuessedCounts: [...this.wordGuessedCounts],
      currentTurnCorrectCount: this.currentTurnCorrectCount,
      stats: this.stats,
      lastActivity: this.lastActivity,
    };
  }

  // A room saved by a server that has since stopped. Nobody is connected to this one yet: each
  // player is away until they rejoin, and a turn that was running waits for its clue giver
  static restore(saved: RoomSnapshot): Room {
    const room = new Room(saved.code);
    room.phase = saved.phase;
    room.players = saved.players.map((p) => ({ ...p, connected: false }));
    room.settings = saved.settings;
    room.teams = saved.teams;
    // The bowl, set-aside slips and current slip are the same objects as in words, as before
    room.words = saved.words;
    const byId = new Map(room.words.map((w) => [w.id, w]));
    const same = (w: Word) => byId.get(w.id) ?? w;
    room.bowl = saved.bowl.map(same);
    room.setAside = saved.setAside.map(same);
    room.currentWord = saved.currentWordId ? (byId.get(saved.currentWordId) ?? null) : null;
    room.currentRound = saved.currentRound;
    room.scores = saved.scores;
    room.roundScores = saved.roundScores;
    room.currentTurn = saved.currentTurn;
    if (room.currentTurn?.isActive) room.currentTurn.isPaused = true;
    room.lastTurnEnd = saved.lastTurnEnd;
    room.turnsStarted = saved.turnsStarted;
    for (const [id, n] of saved.lastTurnStarted) {
      const player = room.getPlayer(id);
      if (player) room.lastTurnStarted.set(player, n);
    }
    room.startingLetterWasRandom = saved.startingLetterWasRandom;
    room.sessionTokens = new Map(saved.sessionTokens);
    room.playerTokens = new Map(saved.sessionTokens.map(([token, id]) => [id, token]));
    room.playerCorrectCounts = new Map(saved.playerCorrectCounts);
    room.playerSkipCounts = new Map(saved.playerSkipCounts);
    room.playerBestTurns = new Map(saved.playerBestTurns);
    room.wordSkipCounts = new Map(saved.wordSkipCounts);
    room.wordGuessedCounts = new Map(saved.wordGuessedCounts);
    room.currentTurnCorrectCount = saved.currentTurnCorrectCount;
    room.stats = saved.stats;
    // Fresh from now, so it isn't cleaned up before its players are back
    room.touch();
    return room;
  }

  getPublicState(): GameState {
    return {
      roomCode: this.code,
      phase: this.phase,
      players: this.players,
      settings: this.settings,
      teams: this.teams,
      currentRound: this.currentRound,
      bowlCount: this.bowl.length,
      scores: this.scores,
      currentTurn: this.currentTurn,
      roundScores: this.roundScores,
      stats: this.stats,
      lastTurnEnd: this.lastTurnEnd,
      // Only while the current clue giver really is away
      turnPassesAt:
        this.currentTurn && this.getPlayer(this.currentTurn.clueGiverId)?.connected === false
          ? this.turnPassesAt
          : null,
    };
  }
}
