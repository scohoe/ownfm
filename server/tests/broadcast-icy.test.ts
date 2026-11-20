import { describe, it, expect } from "vitest";
import { findTrackByIcyTitle } from "../src/broadcast/service.js";
import type { Track } from "../src/connectors/types.js";

function track(artist: string, title: string): Track {
  return {
    connId: "c1", id: artist + title, key: `c1:${artist}${title}`,
    artist, album: "Album", title, genre: "", year: null, durationSec: 180,
    coverUrl: null, playUrl: "http://x/stream", playCount: 0, rating: null, weight: 1,
  };
}

describe("ICY now-playing title matching", () => {
  const tracks = [
    track("KPop Demon Hunters Cast", "How It’s Done"),
    track("LISA", "Thunder"),
  ];

  it("matches an artist - title StreamTitle", () => {
    expect(findTrackByIcyTitle(tracks, "LISA - Thunder")).toBe(1);
  });

  it("decodes HTML entities emitted by Liquidsoap ICY metadata", () => {
    expect(findTrackByIcyTitle(tracks, "KPop Demon Hunters Cast - How It&#8217;s Done")).toBe(0);
  });

  it("matches on title alone", () => {
    expect(findTrackByIcyTitle(tracks, "Thunder")).toBe(1);
  });

  it("returns -1 for an unknown title", () => {
    expect(findTrackByIcyTitle(tracks, "Someone Else - Unknown")).toBe(-1);
  });
});
