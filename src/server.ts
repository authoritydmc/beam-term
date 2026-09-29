import http from "http";
import fs from "fs";
import path from "path";
import { EventEmitter } from "events";
import { BeamPayload, BeamOptions, BeamServerInstance } from "./types.js";
import { getLocalLanIp } from "./utils/network.js";

export class BeamServer extends EventEmitter {
  private server: http.Server | null = null;
  private payload: BeamPayload;
  private options: BeamOptions;
  public lanIp: string;
  public port: number = 0;
  public url: string = "";

  constructor(payload: BeamPayload, options: BeamOptions = {}) {
    super();
    this.payload = payload;
    this.options = options;
    this.lanIp = options.host || getLocalLanIp();
  }

  private generateHtml(): string {
    const isText = this.payload.mode === "send-text";
    const isFile = this.payload.mode === "send-file";
    const isReceive = this.payload.mode === "receive";

    let contentHtml = "";

    if (isText) {
      const escapedText = (this.payload.text || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");

      contentHtml = `
        <div class="card">
          <div class="label">Beamed Text Content</div>
          <textarea id="textContent" readonly rows="8">${escapedText}</textarea>
          <button id="copyBtn" class="btn btn-primary" onclick="copyText()">📋 Copy to Clipboard</button>
        </div>
      `;
    } else if (isFile) {
      contentHtml = `
        <div class="card">
          <div class="label">Beamed File</div>
          <div class="filename">📄 ${this.payload.fileName || "download"}</div>
          <div class="filesize">${this.payload.fileSize ? (this.payload.fileSize / 1024).toFixed(1) + " KB" : ""}</div>
          <a href="/download" class="btn btn-primary" style="text-decoration:none; display:inline-block;">⬇️ Download File</a>
        </div>
      `;
    } else if (isReceive) {
      contentHtml = `
        <div class="card">
          <div class="label">Send File to Terminal</div>
          <form action="/upload" method="POST" enctype="multipart/form-data">
            <input type="file" name="file" id="fileInput" required style="margin-bottom: 16px; color:#fff;" />
            <button type="submit" class="btn btn-primary">📤 Upload to Computer</button>
          </form>
        </div>
      `;
    }

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Beam Terminal Sharing</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
    body { background: #0f172a; color: #f8fafc; min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 20px; }
    .container { width: 100%; max-width: 480px; text-align: center; }
    .header { margin-bottom: 24px; }
    .header h1 { font-size: 24px; font-weight: 700; color: #38bdf8; display: flex; align-items: center; justify-content: center; gap: 8px; }
    .header p { color: #94a3b8; font-size: 14px; margin-top: 4px; }
    .card { background: #1e293b; border: 1px solid #334155; border-radius: 16px; padding: 24px; box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.4); text-align: left; }
    .label { font-size: 12px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.05em; color: #38bdf8; margin-bottom: 12px; }
    textarea { width: 100%; background: #0f172a; border: 1px solid #334155; border-radius: 8px; color: #e2e8f0; font-family: monospace; font-size: 14px; padding: 12px; resize: vertical; margin-bottom: 16px; }
    .filename { font-size: 18px; font-weight: 600; color: #f8fafc; word-break: break-all; }
    .filesize { font-size: 13px; color: #94a3b8; margin: 6px 0 18px 0; }
    .btn { display: block; width: 100%; padding: 14px; border-radius: 10px; font-size: 16px; font-weight: 600; border: none; cursor: pointer; text-align: center; transition: all 0.2s; }
    .btn-primary { background: #0284c7; color: white; }
    .btn-primary:hover { background: #0369a1; }
    .btn-success { background: #16a34a; }
    .footer { margin-top: 24px; color: #64748b; font-size: 12px; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>📡 beam-term</h1>
      <p>Local Wi-Fi P2P Terminal Beam</p>
    </div>
    ${contentHtml}
    <div class="footer">Transferred securely over your local Wi-Fi</div>
  </div>
  <script>
    function copyText() {
      const textarea = document.getElementById('textContent');
      textarea.select();
      navigator.clipboard.writeText(textarea.value).then(() => {
        const btn = document.getElementById('copyBtn');
        btn.innerText = '✔ Copied to Clipboard!';
        btn.classList.add('btn-success');
        fetch('/done', { method: 'POST' }).catch(() => {});
        setTimeout(() => {
          btn.innerText = '📋 Copy to Clipboard';
          btn.classList.remove('btn-success');
        }, 2500);
      });
    }
  </script>
</body>
</html>`;
  }

  public async start(): Promise<BeamServerInstance> {
    return new Promise((resolve, reject) => {
      this.server = http.createServer((req, res) => {
        const parsedUrl = new URL(req.url || "/", `http://${req.headers.host}`);
        const pathname = parsedUrl.pathname;

        // Security check for PIN if configured
        if (this.options.pin) {
          const providedPin = parsedUrl.searchParams.get("pin");
          if (providedPin !== this.options.pin) {
            res.writeHead(401, { "Content-Type": "text/plain" });
            res.end("Unauthorized: Invalid or missing PIN.");
            return;
          }
        }

        if (pathname === "/") {
          res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
          res.end(this.generateHtml());
          return;
        }

        if (pathname === "/done" && req.method === "POST") {
          res.writeHead(200, { "Content-Type": "text/plain" });
          res.end("OK");
          this.emit("complete", { type: "text-copied" });
          return;
        }

        if (pathname === "/download" && this.payload.filePath) {
          if (!fs.existsSync(this.payload.filePath)) {
            res.writeHead(404, { "Content-Type": "text/plain" });
            res.end("File not found");
            return;
          }

          const stat = fs.statSync(this.payload.filePath);
          const fileName = encodeURIComponent(this.payload.fileName || path.basename(this.payload.filePath));

          res.writeHead(200, {
            "Content-Type": "application/octet-stream",
            "Content-Length": stat.size,
            "Content-Disposition": `attachment; filename="${fileName}"`,
          });

          const stream = fs.createReadStream(this.payload.filePath);
          stream.pipe(res);
          stream.on("end", () => {
            this.emit("complete", { type: "file-downloaded", fileName });
          });
          return;
        }

        if (pathname === "/upload" && req.method === "POST") {
          const destDir = this.options.outputDir || process.cwd();
          const targetFile = path.join(destDir, `beamed-upload-${Date.now()}.bin`);
          const fileStream = fs.createWriteStream(targetFile);

          req.pipe(fileStream);
          fileStream.on("finish", () => {
            res.writeHead(200, { "Content-Type": "text/html" });
            res.end("<h1>✔ File uploaded to terminal successfully!</h1>");
            this.emit("complete", { type: "file-received", targetFile });
          });
          return;
        }

        res.writeHead(404, { "Content-Type": "text/plain" });
        res.end("Not Found");
      });

      this.server.listen(this.options.port || 0, "0.0.0.0", () => {
        const addr = this.server?.address() as any;
        this.port = addr.port;
        const pinQuery = this.options.pin ? `?pin=${this.options.pin}` : "";
        this.url = `http://${this.lanIp}:${this.port}${pinQuery}`;

        resolve({
          server: this.server!,
          url: this.url,
          lanIp: this.lanIp,
          port: this.port,
          pin: this.options.pin,
          close: this.close.bind(this),
        });
      });

      this.server.on("error", (err) => {
        reject(err);
      });
    });
  }

  public async close(): Promise<void> {
    return new Promise((resolve) => {
      if (this.server) {
        this.server.close(() => resolve());
      } else {
        resolve();
      }
    });
  }
}
