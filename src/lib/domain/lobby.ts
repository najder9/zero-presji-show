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
  const safeCount = Math.max(2, Math.floor(count));

  return Array.from({ length: safeCount }, (_, index) => ({
    id: `team-${index + 1}`,
    name: `Druzyna ${index + 1}`
  }));
}

/**
 * Balances participants across teams in their current order.
 * This is a lobby utility, not a rule of any competition.
 */
export function distributePlayers(
  players: Player[],
  teams: Team[]
): Player[] {
  if (teams.length === 0) return players;

  return players.map((player, index) => ({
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
