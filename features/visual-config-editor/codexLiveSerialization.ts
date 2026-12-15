export interface CodexLiveMediaRelayVisualConfig {
  enabled: boolean;
  maxSessions: string;
  publicIp: string;
  udpPortMin: string;
  udpPortMax: string;
  disablePrivateRemoteIps: boolean;
  iceServersText: string;
}

export const DEFAULT_CODEX_LIVE_MEDIA_RELAY: CodexLiveMediaRelayVisualConfig = {
  enabled: false,
  maxSessions: "32",
  publicIp: "",
  udpPortMin: "",
  udpPortMax: "",
  disablePrivateRemoteIps: false,
  iceServersText: "",
};

function asObj(value: unknown): Record<string, unknown> | null {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function hasKey(obj: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

export function parseIceServerLines(raw: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
  }
  return out;
}

export function validatePublicIpText(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  // IPv4
  const ipv4Parts = trimmed.split(".");
  if (ipv4Parts.length === 4 && ipv4Parts.every((p) => /^\d{1,3}$/.test(p) && Number(p) <= 255)) {
    return true;
  }
  // IPv6 (contains at least two colons and valid hex/colon/dot chars)
  if (trimmed.includes(":") && /^[0-9a-fA-F:.]+$/.test(trimmed)) {
    const doubleColons = trimmed.split("::").length - 1;
    if (doubleColons <= 1) return true;
  }
  return false;
}

export function validateIceServersText(raw: string): boolean {
  const lines = parseIceServerLines(raw);
  for (const line of lines) {
    if (!/^(stuns?|turns?):[^\s]+$/i.test(line)) {
      return false;
    }
  }
  return true;
}

export function parseCodexLiveMediaRelay(codexRaw: unknown): CodexLiveMediaRelayVisualConfig {
  const codex = asObj(codexRaw);
  const relay = asObj(codex?.["live-media-relay"]);
  if (!relay) {
    return { ...DEFAULT_CODEX_LIVE_MEDIA_RELAY };
  }

  let disablePrivate = Boolean(relay["disable-private-remote-ips"]);
  if (!hasKey(relay, "disable-private-remote-ips") && hasKey(relay, "allow-private-remote-ips")) {
    disablePrivate = !relay["allow-private-remote-ips"];
  }

  const urls: string[] = [];
  if (Array.isArray(relay["ice-servers"])) {
    for (const entry of relay["ice-servers"]) {
      const server = asObj(entry);
      if (!server || !Array.isArray(server.urls)) continue;
      for (const u of server.urls) {
        const str = String(u ?? "").trim();
        if (str && !urls.includes(str)) urls.push(str);
      }
    }
  }

  const maxSessionsRaw = relay["max-sessions"];
  const minRaw = relay["udp-port-min"];
  const maxRaw = relay["udp-port-max"];

  return {
    enabled: Boolean(relay.enabled),
    maxSessions:
      maxSessionsRaw !== undefined &&
      maxSessionsRaw !== null &&
      String(maxSessionsRaw).trim() !== ""
        ? String(maxSessionsRaw)
        : "32",
    publicIp: typeof relay["public-ip"] === "string" ? relay["public-ip"].trim() : "",
    udpPortMin: minRaw !== undefined && minRaw !== null && Number(minRaw) > 0 ? String(minRaw) : "",
    udpPortMax: maxRaw !== undefined && maxRaw !== null && Number(maxRaw) > 0 ? String(maxRaw) : "",
    disablePrivateRemoteIps: disablePrivate,
    iceServersText: urls.join("\n"),
  };
}

export function applyCodexLiveMediaRelayToYaml(
  parsed: Record<string, unknown>,
  values: CodexLiveMediaRelayVisualConfig,
): void {
  const existingCodex = asObj(parsed.codex);
  const existingRelay = asObj(existingCodex?.["live-media-relay"]);
  const iceUrls = parseIceServerLines(values.iceServersText);
  const maxSessionsTrim = values.maxSessions.trim();
  const minTrim = values.udpPortMin.trim();
  const maxTrim = values.udpPortMax.trim();
  const publicIpTrim = values.publicIp.trim();

  const meaningful =
    Boolean(existingRelay) ||
    values.enabled ||
    (maxSessionsTrim !== "" && maxSessionsTrim !== "32") ||
    publicIpTrim !== "" ||
    minTrim !== "" ||
    maxTrim !== "" ||
    values.disablePrivateRemoteIps ||
    iceUrls.length > 0;

  if (!meaningful) return;

  const codex = existingCodex ?? {};
  parsed.codex = codex;
  const relay: Record<string, unknown> = existingRelay ? { ...existingRelay } : {};
  delete relay["allow-private-remote-ips"];

  if (values.enabled) {
    relay.enabled = true;
  } else if (hasKey(relay, "enabled")) {
    relay.enabled = false;
  }

  if (maxSessionsTrim !== "") {
    const parsedMax = Number.parseInt(maxSessionsTrim, 10);
    if (
      Number.isFinite(parsedMax) &&
      (parsedMax !== 32 || hasKey(relay, "max-sessions") || values.enabled)
    ) {
      relay["max-sessions"] = parsedMax;
    } else if (!Number.isFinite(parsedMax)) {
      delete relay["max-sessions"];
    }
  } else {
    delete relay["max-sessions"];
  }

  if (publicIpTrim !== "") {
    relay["public-ip"] = publicIpTrim;
  } else {
    delete relay["public-ip"];
  }

  if (minTrim !== "") {
    const pMin = Number.parseInt(minTrim, 10);
    if (Number.isFinite(pMin) && pMin > 0) relay["udp-port-min"] = pMin;
    else delete relay["udp-port-min"];
  } else {
    delete relay["udp-port-min"];
  }

  if (maxTrim !== "") {
    const pMax = Number.parseInt(maxTrim, 10);
    if (Number.isFinite(pMax) && pMax > 0) relay["udp-port-max"] = pMax;
    else delete relay["udp-port-max"];
  } else {
    delete relay["udp-port-max"];
  }

  if (values.disablePrivateRemoteIps) {
    relay["disable-private-remote-ips"] = true;
  } else if (hasKey(relay, "disable-private-remote-ips")) {
    relay["disable-private-remote-ips"] = false;
  }

  if (iceUrls.length > 0) {
    // Preserve TURN username/credential on existing single-entry block if already configured in YAML.
    const prevServers = Array.isArray(existingRelay?.["ice-servers"])
      ? (existingRelay["ice-servers"] as unknown[])
      : [];
    const credByUrl = new Map<string, { username?: string; credential?: string }>();
    for (const item of prevServers) {
      const obj = asObj(item);
      if (!obj || !Array.isArray(obj.urls)) continue;
      const username = typeof obj.username === "string" ? obj.username : undefined;
      const credential = typeof obj.credential === "string" ? obj.credential : undefined;
      if (!username && !credential) continue;
      for (const u of obj.urls) {
        const s = String(u ?? "").trim();
        if (s) credByUrl.set(s, { username, credential });
      }
    }
    relay["ice-servers"] = iceUrls.map((url) => {
      const cred = credByUrl.get(url);
      const entry: Record<string, unknown> = { urls: [url] };
      if (cred?.username) entry.username = cred.username;
      if (cred?.credential) entry.credential = cred.credential;
      return entry;
    });
  } else {
    delete relay["ice-servers"];
  }

  if (Object.keys(relay).length > 0) {
    codex["live-media-relay"] = relay;
  } else {
    delete codex["live-media-relay"];
  }
  if (Object.keys(codex).length === 0) {
    delete parsed.codex;
  }
}
