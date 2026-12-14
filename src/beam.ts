import path from "path";
import fs from "fs";
import { renderQR } from "./utils/qr.js";
import { BeamPayload, BeamOptions, BeamServerInstance } from "./types.js";
import { BeamServer } from "./server.js";
import {
  ANSI_BOLD,
  ANSI_RESET,
  ANSI_CYAN,
  ANSI_GREEN,
  ANSI_DIM,
  ANSI_YELLOW,
  formatBytes,
} from "./utils/color.js";

/**
 * Start beam server and print inline terminal QR code and URL.
 */
export async function beam(
  input: string,
  options: BeamOptions = {}
): Promise<BeamServerInstance> {
  let payload: BeamPayload;

  if (options.receive) {
    payload = {
      mode: "receive",
    };
  } else if (fs.existsSync(input)) {
    const stat = fs.statSync(input);
    payload = {
      mode: "send-file",
      filePath: path.resolve(input),
      fileName: path.basename(input),
      fileSize: stat.size,
    };
  } else {
    payload = {
      mode: "send-text",
      text: input,
    };
  }

  const beamServer = new BeamServer(payload, options);
  const instance = await beamServer.start();

  if (!options.quiet) {
    console.log(`\n${ANSI_BOLD}📡 Beam Terminal Sharing${ANSI_RESET}`);

    if (payload.mode === "send-file") {
      console.log(`  ${ANSI_CYAN}File:${ANSI_RESET} ${ANSI_BOLD}${payload.fileName}${ANSI_RESET} (${formatBytes(payload.fileSize || 0)})`);
    } else if (payload.mode === "send-text") {
      const preview = (payload.text || "").replace(/\n/g, " ");
      const shortPreview = preview.length > 40 ? preview.slice(0, 40) + "..." : preview;
      console.log(`  ${ANSI_CYAN}Text:${ANSI_RESET} ${ANSI_BOLD}"${shortPreview}"${ANSI_RESET}`);
    } else {
      console.log(`  ${ANSI_YELLOW}Mode:${ANSI_RESET} ${ANSI_BOLD}Receive File from Phone/Browser${ANSI_RESET}`);
    }

    console.log(`  ${ANSI_GREEN}Scan QR Code with mobile camera to connect:${ANSI_RESET}\n`);

    // Render inline QR code via qr-term!
    await renderQR(instance.url, {
      small: true,
      protocol: "halfblock",
    });

    console.log(`\n  ${ANSI_BOLD}URL:${ANSI_RESET}   ${ANSI_CYAN}${instance.url}${ANSI_RESET}`);
    if (options.pin) {
      console.log(`  ${ANSI_YELLOW}PIN:${ANSI_RESET}   ${ANSI_BOLD}${options.pin}${ANSI_RESET}`);
    }
    console.log(`  ${ANSI_DIM}Listening on local Wi-Fi. Press Ctrl+C to stop.${ANSI_RESET}\n`);
  }

  if (options.once) {
    beamServer.once("complete", async (event) => {
      console.log(`\n${ANSI_GREEN}${ANSI_BOLD}✔ Transfer completed! (${event.type})${ANSI_RESET}`);
      await instance.close();
      process.exit(0);
    });
  }

  return instance;
}
