import { nanoid } from 'nanoid';
import type {
  GamePhase,
  GameState,
  Player,
  RoomSettings,
  Word,
  CurrentTurn,
} from '../../../shared/types.js';

const DEFAULT_SETTINGS: RoomSettings = {
  wordsPerPlayer: 3,
  turnDuration: 60,
  rounds: ['describe', 'charades', 'one-word'],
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
  clueGiverRotation: [number, number] = [0, 0];

  // Session tokens for reconnection: token -> playerId (original)
  sessionTokens = new Map<string, string>();
  // Reverse lookup: playerId -> token
  playerTokens = new Map<string, string>();

  constructor(code: string) {
    this.code = code;
  }

  addPlayer(id: string, name: string, isHost: boolean): { player: Player; sessionToken: string } {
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

  updateSettings(settings: Partial<RoomSettings>): void {
    // Only allow settings changes in lobby phase
    if (this.phase !== 'lobby') return;
    this.settings = { ...this.settings, ...settings };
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

  submitWords(playerId: string, wordTexts: string[]): void {
    const player = this.getPlayer(playerId);
    if (!player) return;

    // Remove any previously submitted words by this player
    this.words = this.words.filter((w) => w.submittedBy !== playerId);

    const newWords: Word[] = wordTexts.map((text) => ({
      id: nanoid(8),
      text: text.trim(),
      submittedBy: playerId,
    }));

    this.words.push(...newWords);
    player.wordsSubmitted = true;
  }

  allWordsSubmitted(): boolean {
    return this.players.every((p) => p.wordsSubmitted);
  }

  startGame(): void {
    this.phase = 'playing';
    this.currentRound = 0;
    this.scores = [0, 0];
    this.roundScores = [];
    this.clueGiverRotation = [0, 0];
    this.fillBowl();
    this.setupNextTurn();
  }

  fillBowl(): void {
    this.bowl = [...this.words].sort(() => Math.random() - 0.5);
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

  private setupTurnForTeam(teamIndex: number): void {
    const teamPlayers = this.getConnectedTeamPlayers(teamIndex);
    if (teamPlayers.length === 0) return;

    const rotationIndex = this.clueGiverRotation[teamIndex] % teamPlayers.length;
    const clueGiver = teamPlayers[rotationIndex];
    this.clueGiverRotation[teamIndex]++;

    this.currentTurn = {
      teamIndex,
      clueGiverId: clueGiver.id,
      timeRemaining: this.settings.turnDuration,
      isActive: false,
      isPaused: false,
    };
    this.currentWord = null;
  }

  startTurn(): void {
    if (!this.currentTurn) return;
    this.currentTurn.isActive = true;
    this.currentTurn.isPaused = false;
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
    if (!this.currentTurn || !this.currentWord) return null;

    // Remove word from bowl
    this.bowl = this.bowl.filter((w) => w.id !== this.currentWord!.id);

    // Add score
    this.scores[this.currentTurn.teamIndex]++;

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
    if (!this.currentTurn || !this.currentWord || this.bowl.length <= 1) return;

    // -1 penalty for skipping
    this.scores[this.currentTurn.teamIndex] = Math.max(
      0,
      this.scores[this.currentTurn.teamIndex] - 1
    );

    // Move current word to back of bowl
    this.bowl = this.bowl.filter((w) => w.id !== this.currentWord!.id);
    this.bowl.push(this.currentWord);

    this.drawNextWord();
  }

  adjustScore(teamIndex: number, delta: number): void {
    if (teamIndex !== 0 && teamIndex !== 1) return;
    this.scores[teamIndex] = Math.max(0, this.scores[teamIndex] + delta);
  }

  endTurn(): void {
    if (this.turnTimer) {
      clearInterval(this.turnTimer);
      this.turnTimer = null;
    }
    this.currentWord = null;

    if (this.currentTurn) {
      this.currentTurn.isActive = false;
      this.currentTurn.isPaused = false;
    }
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
      return false;
    }

    this.phase = 'playing';
    this.fillBowl();
    this.clueGiverRotation = [0, 0];
    this.setupNextTurn();
    return true;
  }

  resetForNewGame(): void {
    this.phase = 'lobby';
    this.words = [];
    this.bowl = [];
    this.currentRound = 0;
    this.scores = [0, 0];
    this.roundScores = [];
    this.currentTurn = null;
    this.currentWord = null;
    this.clueGiverRotation = [0, 0];
    this.players.forEach((p) => {
      p.wordsSubmitted = false;
    });
    if (this.turnTimer) {
      clearInterval(this.turnTimer);
      this.turnTimer = null;
    }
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
    };
  }
}
