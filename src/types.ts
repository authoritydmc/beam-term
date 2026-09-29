import http from "http";

export type BeamMode = "send-file" | "send-text" | "receive";

export interface BeamOptions {
  port?: number;
  host?: string;
  pin?: string;
  once?: boolean;
  quiet?: boolean;
  receive?: boolean;
  outputDir?: string;
  title?: string;
}

export interface BeamPayload {
  mode: BeamMode;
  text?: string;
  filePath?: string;
  fileName?: string;
  fileSize?: number;
}

export interface BeamServerInstance {
  server: http.Server;
  url: string;
  lanIp: string;
  port: number;
  pin?: string;
  close: () => Promise<void>;
}
