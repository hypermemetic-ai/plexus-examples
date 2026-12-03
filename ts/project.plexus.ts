// Generated from the IR of `project` (interface af904f6986213e2b). Not edited by hand.

import { Connection, Server, each } from "./plexus-rt.ts";



/// The IR this file was generated from: what `_ir` answers.
export const projectIr = {"ir": "plexus/0", "activation": "project", "hash": "af904f6986213e2b", "doc": "A project selected by its owner and name.", "types": [], "methods": [{"name": "read", "params": [], "returns": "string"}]};

/// The caller's side of `project`: every method, typed, sent as frames.
export class ProjectClient {
  /// The interface this client was generated from.
  static readonly interface = "af904f6986213e2b";
  private conn: Connection;
  private at: string;
  /// `at` is where the activation is mounted: its own name unless a parent holds it.
  constructor(conn: Connection, at: string = "project") {
    this.conn = conn;
    this.at = at;
  }
  /// Ask what is served at `at`, once, and refuse if it is not this interface.
  async bind(): Promise<this> {
    const served = await this.conn.call(this.at + "._hash", {});
    if (served !== ProjectClient.interface) throw new Error(`${this.at} serves interface ${served}; this client was generated from ${ProjectClient.interface}`);
    return this;
  }
  async read(): Promise<string> {
    const j = await this.conn.call(this.at + ".read", {  });
    return j;
  }
}

/// What `project` must offer to be served: a transpiled component does.
export interface ProjectActivation {
  read(): string | Promise<string>;
}

/// The activation's side: each `open` frame becomes a call into `activation`.
/// `at` is where it is mounted: its own name unless a parent holds it.
export function serveProject(activation: ProjectActivation, server: Server, at: string = "project"): void {
  server.method(at + ".read", (p: any) => activation.read());
  server.describe(at, projectIr);
}
