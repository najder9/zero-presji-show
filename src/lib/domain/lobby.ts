export type HostMode = "human" | "pan-presja";

export type HostPersona =
  | "showman"
  | "sarkasta"
  | "gentleman"
  | "bez-litosci";

export type Team = {
  id: string;
  name: string;
};

export type Player = {
  id: string;
  nickname: string;
  teamId: string | null;
};

export function createTeams(count: number): Team[] {
  const requested = Number.isFinite(count) ? Math.floor(count) : 2;
  const safeCount = Math.min(4, Math.max(2, requested));

  return Array.from({ length: safeCount }, (_, index) => ({
    id: `team-${index + 1}`,
    name: `Drużyna ${index + 1}`
  }));
}

/**
 * Shuffles participants and then distributes them as evenly as possible.
 * The optional random function makes the result deterministic in tests.
 * This is a lobby utility, not a rule of any competition.
 */
export function distributePlayers(
  players: Player[],
  teams: Team[],
  random: () => number = Math.random
): Player[] {
  if (teams.length === 0) return players;

  const shuffled = [...players];

  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const sample = random();
    const safeSample = Number.isFinite(sample)
      ? Math.min(0.999999999999, Math.max(0, sample))
      : 0;
    const swapIndex = Math.floor(safeSample * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [
      shuffled[swapIndex],
      shuffled[index]
    ];
  }

  return shuffled.map((player, index) => ({
    ...player,
    teamId: teams[index % teams.length].id
  }));
}

export function countPlayersByTeam(
  players: Player[],
  teams: Team[]
): Record<string, number> {
  return Object.fromEntries(
    teams.map((team) => [
      team.id,
      players.filter((player) => player.teamId === team.id).length
    ])
  );
}
