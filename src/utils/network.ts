import os from "os";

/**
 * Find the primary LAN IPv4 address of this machine (e.g. 192.168.1.50 or 10.0.0.15).
 */
export function getLocalLanIp(): string {
  const interfaces = os.networkInterfaces();

  // Prefer standard LAN addresses
  const candidates: string[] = [];

  for (const name of Object.keys(interfaces)) {
    const ifaceList = interfaces[name];
    if (!ifaceList) continue;

    for (const iface of ifaceList) {
      if (iface.family === "IPv4" && !iface.internal) {
        // Priority to common private subnets
        if (
          iface.address.startsWith("192.168.") ||
          iface.address.startsWith("10.") ||
          iface.address.startsWith("172.")
        ) {
          return iface.address;
        }
        candidates.push(iface.address);
      }
    }
  }

  if (candidates.length > 0) {
    return candidates[0];
  }

  return "127.0.0.1";
}
