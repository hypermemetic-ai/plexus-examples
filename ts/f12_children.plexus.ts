// Generated from the IR of `tickets` (interface 1dd3085bf769516a). Not edited by hand.

import { Connection, Server, each } from "./plexus-rt.ts";

import { CommitsClient } from "./commits.plexus.ts";
import { ProjectClient } from "./project.plexus.ts";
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

export interface ProjectKey { user: string; name: string }
export interface ProjectPage { items: Array<ProjectKey>; next?: string }
export type NotFound =
  | { tag: "no-such-project"; val: string };
export type PageError = "invalid-cursor";

const toProjectKey = (v: ProjectKey): any => ({ "user": v.user, "name": v.name });
const fromProjectKey = (j: any): ProjectKey => ({ user: j["user"], name: j["name"] });
const toProjectPage = (v: ProjectPage): any => ({ "items": v.items.map((x: any) => toProjectKey(x)), "next": (v.next == null ? undefined : v.next) });
const fromProjectPage = (j: any): ProjectPage => ({ items: j["items"].map((x: any) => fromProjectKey(x)), next: (j["next"] == null ? undefined : j["next"]) });
const toNotFound = (v: NotFound): any => v.tag === "no-such-project" ? { "no-such-project": v.val } : (v as any).tag;
const fromNotFound = (j: any): NotFound => typeof j === "string" ? { tag: j } as NotFound : "no-such-project" in j ? { tag: "no-such-project", val: j["no-such-project"] } : j;
const toPageError = (v: PageError): any => v;
const fromPageError = (j: any): PageError => j;

/// The IR this file was generated from: what `_ir` answers.
export const ticketsIr = {"ir": "plexus/0", "activation": "tickets", "hash": "1dd3085bf769516a", "doc": "A project per (user, name), with paged discovery for its readers.", "types": [{"name": "project-key", "record": [{"name": "user", "type": "string"}, {"name": "name", "type": "string"}]}, {"name": "project-page", "record": [{"name": "items", "type": {"list": "project-key"}}, {"name": "next", "type": {"option": "string"}}]}, {"name": "not-found", "variant": [{"name": "no-such-project", "type": "string"}]}, {"name": "page-error", "enum": [{"name": "invalid-cursor"}]}], "methods": [{"name": "projects", "doc": "Up to 50 visible projects in key order.", "caller": "optional", "params": [{"name": "after", "type": {"option": "string"}}, {"name": "limit", "type": "u32"}], "returns": "project-page", "fails": "page-error"}, {"name": "search-projects", "doc": "Apply each supplied key before taking the page.", "caller": "optional", "params": [{"name": "user", "type": {"option": "string"}}, {"name": "name", "type": {"option": "string"}}, {"name": "after", "type": {"option": "string"}}, {"name": "limit", "type": "u32"}], "returns": "project-page", "fails": "page-error"}], "children": [{"name": "commits", "activation": "commits", "doc": "Always there: `tickets.commits.*`."}, {"name": "project", "activation": "project", "keys": [{"name": "user", "type": "string"}, {"name": "name", "type": "string"}], "list": {"method": "projects", "page": "project-page"}, "search": {"method": "search-projects", "page": "project-page"}, "fails": "not-found", "doc": "The reader's own projects and those under the public owner."}]};

/// The caller's side of `tickets`: every method, typed, sent as frames.
export class TicketsClient {
  /// The interface this client was generated from.
  static readonly interface = "1dd3085bf769516a";
  private conn: Connection;
  private at: string;
  /// `at` is where the activation is mounted: its own name unless a parent holds it.
  constructor(conn: Connection, at: string = "tickets") {
    this.conn = conn;
    this.at = at;
  }
  /// Ask what is served at `at`, once, and refuse if it is not this interface.
  async bind(): Promise<this> {
    const served = await this.conn.call(this.at + "._hash", {});
    if (served !== TicketsClient.interface) throw new Error(`${this.at} serves interface ${served}; this client was generated from ${TicketsClient.interface}`);
    return this;
  }
  /// Always there: `tickets.commits.*`.
  commits() {
    return childAt(CommitsClient, this.conn, this.at + ".commits");
  }
  /// The reader's own projects and those under the public owner.
  project(keys: { user: string; name: string }) {
    return selectedChild(ProjectClient, this.conn, keyedPath(this.at + ".project", keys, [["user", "user"], ["name", "name"]]));
  }
  /// Up to 50 visible projects in key order.
  async projects(after: string | undefined, limit: number): Promise<ProjectPage> {
    const j = await this.conn.call(this.at + ".projects", { "after": (after == null ? undefined : after), "limit": limit }, (e: any) => fromPageError(e));
    return fromProjectPage(j);
  }
  /// Apply each supplied key before taking the page.
  async searchProjects(user: string | undefined, name: string | undefined, after: string | undefined, limit: number): Promise<ProjectPage> {
    const j = await this.conn.call(this.at + ".search-projects", { "user": (user == null ? undefined : user), "name": (name == null ? undefined : name), "after": (after == null ? undefined : after), "limit": limit }, (e: any) => fromPageError(e));
    return fromProjectPage(j);
  }
}

/// What `tickets` must offer to be served: a transpiled component does.
export interface TicketsActivation {
  projects(after: string | undefined, limit: number): ProjectPage | Promise<ProjectPage>;
  searchProjects(user: string | undefined, name: string | undefined, after: string | undefined, limit: number): ProjectPage | Promise<ProjectPage>;
}

/// The activation's side: each `open` frame becomes a call into `activation`.
/// `at` is where it is mounted: its own name unless a parent holds it.
export function serveTickets(activation: TicketsActivation, server: Server, at: string = "tickets"): void {
  throw new Error("serving this activation requires a trusted caller or an activation context; use the native Plexus server");
}
