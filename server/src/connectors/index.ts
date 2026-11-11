import type { Connection, Connector } from "./types.js";
import { createSubsonicConnector } from "./subsonic.js";
import { createJellyfinConnector } from "./jellyfin.js";
import { createPlexConnector } from "./plex.js";

export function createConnector(conn: Connection): Connector {
  switch (conn.type) {
    case "subsonic":
      return createSubsonicConnector(conn);
    case "jellyfin":
      return createJellyfinConnector(conn);
    case "plex":
      return createPlexConnector(conn);
    case "emby":
      throw new Error("emby connector lands in M7 (see docs/plan.md)");
    default:
      throw new Error(`unknown connection type: ${conn.type}`);
  }
}
