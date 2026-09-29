import test from "node:test";
import assert from "node:assert";
import http from "http";
import fs from "fs";
import path from "path";
import os from "os";
import { getLocalLanIp, BeamServer } from "../index.js";

test("getLocalLanIp returns valid IPv4 address", () => {
  const ip = getLocalLanIp();
  assert.ok(typeof ip === "string");
  assert.match(ip, /^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/);
});

test("BeamServer serves text and handles clipboard confirmation", async () => {
  const server = new BeamServer({
    mode: "send-text",
    text: "Secret Auth Token 12345",
  }, { host: "127.0.0.1" });

  const instance = await server.start();
  assert.ok(instance.port > 0);

  // Fetch HTML page
  const res = await new Promise<{ status: number; body: string }>((resolve) => {
    http.get(`http://127.0.0.1:${instance.port}/`, (r) => {
      let data = "";
      r.on("data", (c) => (data += c));
      r.on("end", () => resolve({ status: r.statusCode || 0, body: data }));
    });
  });

  assert.strictEqual(res.status, 200);
  assert.ok(res.body.includes("Secret Auth Token 12345"));
  assert.ok(res.body.includes("Copy to Clipboard"));

  await instance.close();
});

test("BeamServer serves file download accurately", async () => {
  const tmpFile = path.join(os.tmpdir(), `test-beam-${Date.now()}.txt`);
  fs.writeFileSync(tmpFile, "Hello from terminal file beam!");

  const server = new BeamServer({
    mode: "send-file",
    filePath: tmpFile,
    fileName: "test.txt",
    fileSize: 31,
  }, { host: "127.0.0.1" });

  const instance = await server.start();

  const fileRes = await new Promise<{ status: number; body: string }>((resolve) => {
    http.get(`http://127.0.0.1:${instance.port}/download`, (r) => {
      let data = "";
      r.on("data", (c) => (data += c));
      r.on("end", () => resolve({ status: r.statusCode || 0, body: data }));
    });
  });

  assert.strictEqual(fileRes.status, 200);
  assert.strictEqual(fileRes.body, "Hello from terminal file beam!");

  await instance.close();
  fs.unlinkSync(tmpFile);
});

test("BeamServer rejects requests with invalid PIN", async () => {
  const server = new BeamServer({
    mode: "send-text",
    text: "Protected Secret",
  }, { host: "127.0.0.1", pin: "9988" });

  const instance = await server.start();

  const unauthRes = await new Promise<number>((resolve) => {
    http.get(`http://127.0.0.1:${instance.port}/`, (r) => {
      resolve(r.statusCode || 0);
    });
  });

  assert.strictEqual(unauthRes, 401);

  const authRes = await new Promise<number>((resolve) => {
    http.get(`http://127.0.0.1:${instance.port}/?pin=9988`, (r) => {
      resolve(r.statusCode || 0);
    });
  });

  assert.strictEqual(authRes, 200);

  await instance.close();
});
