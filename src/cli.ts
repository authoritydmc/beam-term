import { Command } from "commander";
import { beam } from "./beam.js";
import fs from "fs";

async function readStdin(): Promise<string> {
  return new Promise((resolve) => {
    let data = "";
    if (process.stdin.isTTY) {
      resolve("");
      return;
    }

    process.stdin.setEncoding("utf-8");
    process.stdin.on("data", (chunk) => {
      data += chunk;
    });
    process.stdin.on("end", () => {
      resolve(data.trim());
    });
    setTimeout(() => {
      if (!data) resolve("");
    }, 100);
  });
}

async function main() {
  const program = new Command();

  program
    .name("beam-term")
    .description(
      "Zero-config local Wi-Fi & QR code P2P file, text, and clipboard beam utility."
    )
    .version("1.0.0", "-v, --version", "Output current version")
    .argument("[target]", "File path or text string to beam")
    .option("-p, --port <port>", "Port to bind HTTP server", (val) => parseInt(val, 10))
    .option("--host <host>", "Custom host/IP to advertise")
    .option("--pin <pin>", "Require 4-digit PIN authentication")
    .option("--no-once", "Keep server running after first download", false)
    .option("-r, --receive", "Start in receive mode to upload files from phone", false)
    .option("-o, --output <dir>", "Output directory for received files", process.cwd())
    .action(async (targetArg, options) => {
      try {
        let input = targetArg;

        if (!input && !options.receive) {
          input = await readStdin();
        }

        if (!input && !options.receive) {
          program.help();
          process.exit(1);
        }

        await beam(input || "", {
          port: options.port,
          host: options.host,
          pin: options.pin,
          once: options.once !== false,
          receive: options.receive,
          outputDir: options.output,
        });
      } catch (err: any) {
        console.error(`\x1b[31mError: ${err.message || err}\x1b[0m`);
        process.exit(1);
      }
    });

  await program.parseAsync(process.argv);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
