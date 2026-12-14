import { parseArgs } from "node:util";
import { beam } from "./beam.js";
import fs from "fs";
import path from "path";

function pkgVersion(): string {
  try {
    return JSON.parse(fs.readFileSync(path.join(path.dirname(fs.realpathSync(process.argv[1])), "..", "package.json"), "utf-8")).version;
  } catch {
    return "0.0.0";
  }
}

const HELP = `Usage: beam-term [options] [target]

Zero-config local Wi-Fi & QR code P2P file, text, and clipboard beam utility.

Arguments:
  target                 File path or text string to beam

Options:
  -v, --version          Output current version
  -h, --help             display help for command
  -p, --port <port>      Port to bind HTTP server
  --host <host>          Custom host/IP to advertise
  --pin <pin>            Require 4-digit PIN authentication
  --no-once              Keep server running after first download
  -r, --receive          Start in receive mode to upload files from phone
  -o, --output <dir>     Output directory for received files`;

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
  let parsed: ReturnType<typeof parseArgs>;
  try {
    parsed = parseArgs({
      args: process.argv.slice(2),
      allowPositionals: true,
      options: {
        version: { type: "boolean", short: "v" },
        help: { type: "boolean", short: "h" },
        port: { type: "string", short: "p" },
        host: { type: "string" },
        pin: { type: "string" },
        once: { type: "boolean" },
        "no-once": { type: "boolean" },
        receive: { type: "boolean", short: "r", default: false },
        output: { type: "string", short: "o", default: process.cwd() },
      },
    });
  } catch (err: any) {
    console.error(`error: ${err.message}`);
    console.error(`\n${HELP}`);
    process.exit(1);
  }
  const values: any = parsed!.values;
  const targetArg = parsed!.positionals[0] as string | undefined;

  if (values.version) {
    console.log(pkgVersion());
    return;
  }
  if (values.help) {
    console.log(HELP);
    return;
  }

  const options = {
    port: values.port !== undefined ? parseInt(values.port, 10) : undefined,
    host: values.host,
    pin: values.pin,
    once: values["no-once"] ? false : values.once !== false,
    receive: values.receive,
    output: values.output,
  };

  try {
    let input = targetArg;

    if (!input && !options.receive) {
      input = await readStdin();
    }

    if (!input && !options.receive) {
      console.log(HELP);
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
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
