import { describe, expect, test } from "vitest";
import {
  applyCodexLiveMediaRelayToYaml,
  DEFAULT_CODEX_LIVE_MEDIA_RELAY,
  parseCodexLiveMediaRelay,
  validateIceServersText,
  validatePublicIpText,
} from "./codexLiveSerialization";

describe("codexLiveSerialization", () => {
  test("parses codex.live-media-relay including legacy allow-private-remote-ips", () => {
    const parsed = parseCodexLiveMediaRelay({
      "live-media-relay": {
        enabled: true,
        "max-sessions": 64,
        "public-ip": "203.0.113.10",
        "udp-port-min": 40000,
        "udp-port-max": 40199,
        "allow-private-remote-ips": false,
        "ice-servers": [{ urls: ["stun:stun.cloudflare.com:3478", "turns:turn.example.com:5349"] }],
      },
    });
    expect(parsed).toEqual({
      enabled: true,
      maxSessions: "64",
      publicIp: "203.0.113.10",
      udpPortMin: "40000",
      udpPortMax: "40199",
      disablePrivateRemoteIps: true,
      iceServersText: "stun:stun.cloudflare.com:3478\nturns:turn.example.com:5349",
    });
  });

  test("serializes changes and preserves existing TURN credentials", () => {
    const doc: Record<string, unknown> = {
      codex: {
        "capacity-same-account-retries": 2,
        "live-media-relay": {
          "ice-servers": [
            {
              urls: ["turns:turn.example.com:5349"],
              username: "turn-user",
              credential: "turn-pass",
            },
          ],
        },
      },
    };
    applyCodexLiveMediaRelayToYaml(doc, {
      ...DEFAULT_CODEX_LIVE_MEDIA_RELAY,
      enabled: true,
      maxSessions: "48",
      publicIp: "198.51.100.7",
      udpPortMin: "40000",
      udpPortMax: "40127",
      disablePrivateRemoteIps: true,
      iceServersText: "stun:stun.cloudflare.com:3478\nturns:turn.example.com:5349",
    });
    expect(doc.codex).toEqual({
      "capacity-same-account-retries": 2,
      "live-media-relay": {
        enabled: true,
        "max-sessions": 48,
        "public-ip": "198.51.100.7",
        "udp-port-min": 40000,
        "udp-port-max": 40127,
        "disable-private-remote-ips": true,
        "ice-servers": [
          { urls: ["stun:stun.cloudflare.com:3478"] },
          {
            urls: ["turns:turn.example.com:5349"],
            username: "turn-user",
            credential: "turn-pass",
          },
        ],
      },
    });
  });

  test("validates public IP and STUN/TURN schemes", () => {
    expect(validatePublicIpText("")).toBe(true);
    expect(validatePublicIpText("203.0.113.10")).toBe(true);
    expect(validatePublicIpText("2001:db8::1")).toBe(true);
    expect(validatePublicIpText("999.1.2.3")).toBe(false);
    expect(validatePublicIpText("example.com")).toBe(false);

    expect(
      validateIceServersText("stun:stun.cloudflare.com:3478\nturns:turn.example.com:5349"),
    ).toBe(true);
    expect(validateIceServersText("https://example.com")).toBe(false);
  });
});
