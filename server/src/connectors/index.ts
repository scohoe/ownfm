import type { Connection, Connector } from "./types.js";
import { createSubsonicConnector } from "./subsonic.js";

export function createConnector(conn: Connection): Connector {
  switch (conn.type) {
    case "subsonic":
      return createSubsonicConnector(conn);
    case "jellyfin":
    case "plex":
    case "emby":
      throw new Error(`${conn.type} connector lands in a later milestone (see docs/plan.md)`);
    default:
      throw new Error(`unknown connection type: ${conn.type}`);
  }
}
