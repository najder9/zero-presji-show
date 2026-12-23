import type { HostMode, HostPersona, Team } from "./lobby";

export type RoomStatus = "lobby" | "in_progress" | "paused" | "finished";

export type RoomConfiguration = {
  maxPlayers: number;
  teamCount: number;
  hostMode: HostMode;
  hostPersona: HostPersona;
};

export type RoomPublicState = {
  room_id: string;
  status: RoomStatus;
  max_players: number;
  team_count: number;
  host_mode: HostMode;
  host_persona: HostPersona;
  enabled_competitions: string[];
  created_at: string;
  expires_at: string;
};

export type RoomPlayer = {
  id: string;
  room_id: string;
  nickname: string;
  team_id: string | null;
  joined_at: string;
};

export type CreateRoomResult =
  | { ok: true; room_id: string; pin: string; studio_key: string; expires_at: string }
  | { ok: false; code: string };

export type JoinRoomResult =
  | {
      ok: true;
      room_id: string;
      player_id: string;
      nickname: string;
      reconnected: boolean;
    }
  | { ok: false; code: string };

export type RoomRoster = {
  players: RoomPlayer[];
  teams: Team[];
};
