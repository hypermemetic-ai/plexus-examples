// Generated from the IR of `glazes` (interface 1612c7d8a505b648). Not edited by hand.

import { Connection, Server, each } from "./plexus-rt.ts";



/// The IR this file was generated from: what `_ir` answers.
export const glazesIr = {"ir": "plexus/0", "activation": "glazes", "hash": "1612c7d8a505b648", "doc": "The supplier interface used in the four ways to hold a child.", "types": [], "methods": [{"name": "recipes", "params": [], "returns": {"list": "string"}}]};

/// The caller's side of `glazes`: every method, typed, sent as frames.
export class GlazesClient {
  /// The interface this client was generated from.
  static readonly interface = "1612c7d8a505b648";
  private conn: Connection;
  private at: string;
  /// `at` is where the activation is mounted: its own name unless a parent holds it.
  constructor(conn: Connection, at: string = "glazes") {
    this.conn = conn;
    this.at = at;
  }
  /// Ask what is served at `at`, once, and refuse if it is not this interface.
  async bind(): Promise<this> {
    const served = await this.conn.call(this.at + "._hash", {});
    if (served !== GlazesClient.interface) throw new Error(`${this.at} serves interface ${served}; this client was generated from ${GlazesClient.interface}`);
    return this;
  }
  async recipes(): Promise<Array<string>> {
    const j = await this.conn.call(this.at + ".recipes", {  });
    return j;
  }
}

/// What `glazes` must offer to be served: a transpiled component does.
export interface GlazesActivation {
  recipes(): Array<string> | Promise<Array<string>>;
}

/// The activation's side: each `open` frame becomes a call into `activation`.
/// `at` is where it is mounted: its own name unless a parent holds it.
export function serveGlazes(activation: GlazesActivation, server: Server, at: string = "glazes"): void {
  server.method(at + ".recipes", (p: any) => activation.recipes());
  server.describe(at, glazesIr);
}
