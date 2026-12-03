// Generated from the IR of `commits` (interface dae1e551a99f4b76). Not edited by hand.

import { Connection, Server, each } from "./plexus-rt.ts";



/// The IR this file was generated from: what `_ir` answers.
export const commitsIr = {"ir": "plexus/0", "activation": "commits", "hash": "dae1e551a99f4b76", "doc": "The unkeyed child of the tickets example.", "types": [], "methods": [{"name": "latest", "params": [], "returns": "string"}]};

/// The caller's side of `commits`: every method, typed, sent as frames.
export class CommitsClient {
  /// The interface this client was generated from.
  static readonly interface = "dae1e551a99f4b76";
  private conn: Connection;
  private at: string;
  /// `at` is where the activation is mounted: its own name unless a parent holds it.
  constructor(conn: Connection, at: string = "commits") {
    this.conn = conn;
    this.at = at;
  }
  /// Ask what is served at `at`, once, and refuse if it is not this interface.
  async bind(): Promise<this> {
    const served = await this.conn.call(this.at + "._hash", {});
    if (served !== CommitsClient.interface) throw new Error(`${this.at} serves interface ${served}; this client was generated from ${CommitsClient.interface}`);
    return this;
  }
  async latest(): Promise<string> {
    const j = await this.conn.call(this.at + ".latest", {  });
    return j;
  }
}

/// What `commits` must offer to be served: a transpiled component does.
export interface CommitsActivation {
  latest(): string | Promise<string>;
}

/// The activation's side: each `open` frame becomes a call into `activation`.
/// `at` is where it is mounted: its own name unless a parent holds it.
export function serveCommits(activation: CommitsActivation, server: Server, at: string = "commits"): void {
  server.method(at + ".latest", (p: any) => activation.latest());
  server.describe(at, commitsIr);
}
