// Generated from the IR of `studio` (interface ef7b6e84ae7135e6). Not edited by hand.

import { Connection, Server, each } from "./plexus-rt.ts";

import { GlazesClient } from "./glazes.plexus.ts";
import { KilnClient } from "./kiln.plexus.ts";
function keyedPath(mount: string, keys: Record<string, unknown>, fields: [string, string][]): string {
  for (const name of Object.keys(keys)) {
    if (!fields.some(([, field]) => field === name)) throw new Error("unknown context key: " + name);
  }
  const pairs = fields.map(([wire, field]) => {
    const value = keys[field];
    if (!Object.hasOwn(keys, field) || !["string", "number", "bigint", "boolean"].includes(typeof value)) {
      throw new Error("missing or invalid context key: " + wire);
    }
    const text = String(value);
    if (!text || /[\x00-\x1f\x7f]/.test(text)) throw new Error("invalid context key: " + wire);
    const encoded = text.replace(/[%\[\],=]/g, c => "%" + c.charCodeAt(0).toString(16).toUpperCase());
    return wire + "=" + encoded;
  });
  return mount + "[" + pairs.join(",") + "]";
}

function childAt<K, T>(client: { open(conn: Connection, keys: K, at: string): T }, conn: Connection, at: string): { open(keys: K): T };
function childAt<T>(client: new (conn: Connection, at: string) => T, conn: Connection, at: string): T;
function childAt<K, T>(client: { open(conn: Connection, keys: K, at: string): T } | (new (conn: Connection, at: string) => T), conn: Connection, at: string) {
  if ("open" in client) return { open: (keys: K) => client.open(conn, keys, at) };
  return new client(conn, at);
}

function selectedChild<T>(client: { fromChild(conn: Connection, at: string): T } | (new (conn: Connection, at: string) => T), conn: Connection, at: string): T {
  if ("fromChild" in client) return client.fromChild(conn, at);
  return new client(conn, at);
}

export type NotFound =
  | { tag: "no-such"; val: string };
export interface ShelfKey { number: number }
export interface ShelfPage { items: Array<ShelfKey>; next?: string }
export interface NameKey { name: string }
export interface NamesPage { items: Array<NameKey>; next?: string }

const toNotFound = (v: NotFound): any => v.tag === "no-such" ? { "no-such": v.val } : (v as any).tag;
const fromNotFound = (j: any): NotFound => typeof j === "string" ? { tag: j } as NotFound : "no-such" in j ? { tag: "no-such", val: j["no-such"] } : j;
const toShelfKey = (v: ShelfKey): any => ({ "number": v.number });
const fromShelfKey = (j: any): ShelfKey => ({ number: j["number"] });
const toShelfPage = (v: ShelfPage): any => ({ "items": v.items.map((x: any) => toShelfKey(x)), "next": (v.next == null ? undefined : v.next) });
const fromShelfPage = (j: any): ShelfPage => ({ items: j["items"].map((x: any) => fromShelfKey(x)), next: (j["next"] == null ? undefined : j["next"]) });
const toNameKey = (v: NameKey): any => ({ "name": v.name });
const fromNameKey = (j: any): NameKey => ({ name: j["name"] });
const toNamesPage = (v: NamesPage): any => ({ "items": v.items.map((x: any) => toNameKey(x)), "next": (v.next == null ? undefined : v.next) });
const fromNamesPage = (j: any): NamesPage => ({ items: j["items"].map((x: any) => fromNameKey(x)), next: (j["next"] == null ? undefined : j["next"]) });

/// The IR this file was generated from: what `_ir` answers.
export const studioIr = {"ir": "plexus/0", "activation": "studio", "hash": "ef7b6e84ae7135e6", "doc": "The four ways an activation holds another, by what is known when the\nparent is compiled.", "types": [{"name": "not-found", "variant": [{"name": "no-such", "type": "string"}]}, {"name": "shelf-key", "record": [{"name": "number", "type": "u32"}]}, {"name": "shelf-page", "record": [{"name": "items", "type": {"list": "shelf-key"}}, {"name": "next", "type": {"option": "string"}}]}, {"name": "name-key", "record": [{"name": "name", "type": "string"}]}, {"name": "names-page", "record": [{"name": "items", "type": {"list": "name-key"}}, {"name": "next", "type": {"option": "string"}}]}], "methods": [{"name": "shelves", "params": [{"name": "after", "type": {"option": "string"}}, {"name": "limit", "type": "u32"}], "returns": "shelf-page", "fails": "not-found"}, {"name": "suppliers", "params": [{"name": "after", "type": {"option": "string"}}, {"name": "limit", "type": "u32"}], "returns": "names-page"}, {"name": "plugins", "params": [{"name": "after", "type": {"option": "string"}}, {"name": "limit", "type": "u32"}], "returns": "names-page"}], "children": [{"name": "kiln", "activation": "kiln", "doc": "1. Known, and always there. The compiler checks every call."}, {"name": "shelf", "activation": "kiln", "keys": [{"name": "number", "type": "u32"}], "list": {"method": "shelves", "page": "shelf-page"}, "fails": "not-found", "doc": "2. Known, one per key. Which keys exist is asked while running."}, {"name": "supplier", "interface": "glazes", "keys": [{"name": "name", "type": "string"}], "list": {"method": "suppliers", "page": "names-page"}, "fails": "not-found", "doc": "3. The interface is known; which activation fills it is not. It\nmay be here or on another machine. Checked once, when it is\nconnected, by its hash."}, {"name": "plugin", "any": true, "keys": [{"name": "name", "type": "string"}], "list": {"method": "plugins", "page": "names-page"}, "fails": "not-found", "doc": "4. Nothing is known. Its IR is read while running, and it is\ncalled by name, with JSON."}]};

/// The caller's side of `studio`: every method, typed, sent as frames.
export class StudioClient {
  /// The interface this client was generated from.
  static readonly interface = "ef7b6e84ae7135e6";
  private conn: Connection;
  private at: string;
  /// `at` is where the activation is mounted: its own name unless a parent holds it.
  constructor(conn: Connection, at: string = "studio") {
    this.conn = conn;
    this.at = at;
  }
  /// Ask what is served at `at`, once, and refuse if it is not this interface.
  async bind(): Promise<this> {
    const served = await this.conn.call(this.at + "._hash", {});
    if (served !== StudioClient.interface) throw new Error(`${this.at} serves interface ${served}; this client was generated from ${StudioClient.interface}`);
    return this;
  }
  /// 1. Known, and always there. The compiler checks every call.
  kiln() {
    return childAt(KilnClient, this.conn, this.at + ".kiln");
  }
  /// 2. Known, one per key. Which keys exist is asked while running.
  shelf(keys: { number: number }) {
    return selectedChild(KilnClient, this.conn, keyedPath(this.at + ".shelf", keys, [["number", "number"]]));
  }
  /// 3. The interface is known; which activation fills it is not. It
  /// may be here or on another machine. Checked once, when it is
  /// connected, by its hash.
  supplier(keys: { name: string }) {
    return selectedChild(GlazesClient, this.conn, keyedPath(this.at + ".supplier", keys, [["name", "name"]]));
  }
  /// 4. Nothing is known. Its IR is read while running, and it is
  /// called by name, with JSON.
  plugin(keys: { name: string }) {
    const at = keyedPath(this.at + ".plugin", keys, [["name", "name"]]);
    return {
      ir: (): Promise<unknown> => this.conn.call(at + "._ir", {}),
      call: (method: string, params: unknown = {}): Promise<unknown> => this.conn.call(at + "." + method, params),
      stream: (method: string, params: unknown = {}): AsyncIterable<unknown> => this.conn.stream(at + "." + method, params),
    };
  }
  async shelves(after: string | undefined, limit: number): Promise<ShelfPage> {
    const j = await this.conn.call(this.at + ".shelves", { "after": (after == null ? undefined : after), "limit": limit }, (e: any) => fromNotFound(e));
    return fromShelfPage(j);
  }
  async suppliers(after: string | undefined, limit: number): Promise<NamesPage> {
    const j = await this.conn.call(this.at + ".suppliers", { "after": (after == null ? undefined : after), "limit": limit });
    return fromNamesPage(j);
  }
  async plugins(after: string | undefined, limit: number): Promise<NamesPage> {
    const j = await this.conn.call(this.at + ".plugins", { "after": (after == null ? undefined : after), "limit": limit });
    return fromNamesPage(j);
  }
}

/// What `studio` must offer to be served: a transpiled component does.
export interface StudioActivation {
  shelves(after: string | undefined, limit: number): ShelfPage | Promise<ShelfPage>;
  suppliers(after: string | undefined, limit: number): NamesPage | Promise<NamesPage>;
  plugins(after: string | undefined, limit: number): NamesPage | Promise<NamesPage>;
}

/// The activation's side: each `open` frame becomes a call into `activation`.
/// `at` is where it is mounted: its own name unless a parent holds it.
export function serveStudio(activation: StudioActivation, server: Server, at: string = "studio"): void {
  server.method(at + ".shelves", async (p: any) => { const v = await activation.shelves((p["after"] == null ? undefined : p["after"]), p["limit"]); return toShelfPage(v); }, (e: any) => toNotFound(e));
  server.method(at + ".suppliers", async (p: any) => { const v = await activation.suppliers((p["after"] == null ? undefined : p["after"]), p["limit"]); return toNamesPage(v); });
  server.method(at + ".plugins", async (p: any) => { const v = await activation.plugins((p["after"] == null ? undefined : p["after"]), p["limit"]); return toNamesPage(v); });
  server.describe(at, studioIr);
}
