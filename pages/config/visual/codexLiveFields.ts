import {
  validateIceServersText,
  validatePublicIpText,
  type VisualConfigValues,
} from "@features/visual-config-editor";
import type { ConfigFieldDef, FieldError } from "./configSchema";

const patchCodexLive = (
  values: VisualConfigValues,
  patch: Partial<VisualConfigValues["codexLiveMediaRelay"]>,
): Partial<VisualConfigValues> => ({
  codexLiveMediaRelay: { ...values.codexLiveMediaRelay, ...patch },
});

export const CODEX_LIVE_CONFIG_FIELDS: readonly ConfigFieldDef[] = [
  {
    id: "codex_live_enabled",
    section: "codex_live",
    kind: "switch",
    yamlKey: "codex.live-media-relay.enabled",
    get: (v) => v.codexLiveMediaRelay.enabled,
    set: (v, next) => patchCodexLive(v, { enabled: Boolean(next) }),
    width: "auto",
    warning: true,
  },
  {
    id: "codex_live_max_sessions",
    section: "codex_live",
    kind: "number",
    yamlKey: "codex.live-media-relay.max-sessions",
    get: (v) => v.codexLiveMediaRelay.maxSessions,
    set: (v, next) => patchCodexLive(v, { maxSessions: String(next) }),
    placeholder: "32",
    width: "sm",
    integer: { min: 1, max: 4096 },
  },
  {
    id: "codex_live_public_ip",
    section: "codex_live",
    kind: "text",
    yamlKey: "codex.live-media-relay.public-ip",
    get: (v) => v.codexLiveMediaRelay.publicIp,
    set: (v, next) => patchCodexLive(v, { publicIp: String(next) }),
    placeholder: "203.0.113.10",
    width: "md",
  },
  {
    id: "codex_live_udp_port_min",
    section: "codex_live",
    kind: "number",
    yamlKey: "codex.live-media-relay.udp-port-min",
    get: (v) => v.codexLiveMediaRelay.udpPortMin,
    set: (v, next) => patchCodexLive(v, { udpPortMin: String(next) }),
    placeholder: "40000",
    width: "sm",
    integer: { min: 1024, max: 65535 },
  },
  {
    id: "codex_live_udp_port_max",
    section: "codex_live",
    kind: "number",
    yamlKey: "codex.live-media-relay.udp-port-max",
    get: (v) => v.codexLiveMediaRelay.udpPortMax,
    set: (v, next) => patchCodexLive(v, { udpPortMax: String(next) }),
    placeholder: "40127",
    width: "sm",
    integer: { min: 1024, max: 65535 },
  },
  {
    id: "codex_live_disable_private_ips",
    section: "codex_live",
    kind: "switch",
    yamlKey: "codex.live-media-relay.disable-private-remote-ips",
    get: (v) => v.codexLiveMediaRelay.disablePrivateRemoteIps,
    set: (v, next) => patchCodexLive(v, { disablePrivateRemoteIps: Boolean(next) }),
    width: "auto",
    badges: ["security"],
  },
  {
    id: "codex_live_ice_servers",
    section: "codex_live",
    kind: "multiline",
    yamlKey: "codex.live-media-relay.ice-servers",
    get: (v) => v.codexLiveMediaRelay.iceServersText,
    set: (v, next) => patchCodexLive(v, { iceServersText: String(next) }),
    placeholder: "stun:stun.cloudflare.com:3478\nturns:turn.example.com:5349",
    width: "full",
  },
];

export function validateCodexLiveField(
  field: ConfigFieldDef,
  values: VisualConfigValues,
): FieldError | undefined {
  if (field.id === "codex_live_public_ip") {
    return validatePublicIpText(String(field.get(values))) ? undefined : { key: "public_ip" };
  }
  if (field.id === "codex_live_ice_servers") {
    return validateIceServersText(String(field.get(values))) ? undefined : { key: "ice_servers" };
  }
  if (field.id === "codex_live_udp_port_min" || field.id === "codex_live_udp_port_max") {
    const minStr = values.codexLiveMediaRelay.udpPortMin.trim();
    const maxStr = values.codexLiveMediaRelay.udpPortMax.trim();
    if ((minStr === "") !== (maxStr === "")) {
      return { key: "udp_port_pair" };
    }
    if (field.id === "codex_live_udp_port_max" && /^\d+$/.test(minStr) && /^\d+$/.test(maxStr)) {
      const pMin = Number(minStr);
      const pMax = Number(maxStr);
      if (pMin > pMax) return { key: "udp_port_order" };
      if (values.codexLiveMediaRelay.enabled) {
        const sessRaw = values.codexLiveMediaRelay.maxSessions.trim();
        const maxSess = /^\d+$/.test(sessRaw) && Number(sessRaw) > 0 ? Number(sessRaw) : 32;
        const required = maxSess * 2;
        if (pMax - pMin + 1 < required) {
          return { key: "udp_port_capacity", params: { required } };
        }
      }
    }
  }
  return undefined;
}
