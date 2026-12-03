// Generated from the IR of `archive` (interface 4a17b0625ccd713a). Not edited by hand.

import { Connection, Server, each } from "./plexus-rt.ts";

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

function selectedChild<T>(client: { fromChild(conn: Connection, at: string): T } | (new (conn: Connection, at: string) => T), conn: Connection, at: string): T {
  if ("fromChild" in client) return client.fromChild(conn, at);
  return new client(conn, at);
}

export interface LabelKey { name: string }
export interface BuildKey { name: string; run: number; stable: boolean }
export interface ArtifactKey { name: string; run: number; stable: boolean; lane: number; tag: string }
export interface LabelPage { items: Array<LabelKey>; next?: string }
export interface BuildPage { items: Array<BuildKey>; next?: string }
export interface ArtifactPage { items: Array<ArtifactKey>; next?: string }
export type ArchiveError = "unknown-key" | "invalid-cursor";

const toLabelKey = (v: LabelKey): any => ({ "name": v.name });
const fromLabelKey = (j: any): LabelKey => ({ name: j["name"] });
const toBuildKey = (v: BuildKey): any => ({ "name": v.name, "run": v.run, "stable": v.stable });
const fromBuildKey = (j: any): BuildKey => ({ name: j["name"], run: j["run"], stable: j["stable"] });
const toArtifactKey = (v: ArtifactKey): any => ({ "name": v.name, "run": v.run, "stable": v.stable, "lane": v.lane, "tag": v.tag });
const fromArtifactKey = (j: any): ArtifactKey => ({ name: j["name"], run: j["run"], stable: j["stable"], lane: j["lane"], tag: j["tag"] });
const toLabelPage = (v: LabelPage): any => ({ "items": v.items.map((x: any) => toLabelKey(x)), "next": (v.next == null ? undefined : v.next) });
const fromLabelPage = (j: any): LabelPage => ({ items: j["items"].map((x: any) => fromLabelKey(x)), next: (j["next"] == null ? undefined : j["next"]) });
const toBuildPage = (v: BuildPage): any => ({ "items": v.items.map((x: any) => toBuildKey(x)), "next": (v.next == null ? undefined : v.next) });
const fromBuildPage = (j: any): BuildPage => ({ items: j["items"].map((x: any) => fromBuildKey(x)), next: (j["next"] == null ? undefined : j["next"]) });
const toArtifactPage = (v: ArtifactPage): any => ({ "items": v.items.map((x: any) => toArtifactKey(x)), "next": (v.next == null ? undefined : v.next) });
const fromArtifactPage = (j: any): ArtifactPage => ({ items: j["items"].map((x: any) => fromArtifactKey(x)), next: (j["next"] == null ? undefined : j["next"]) });
const toArchiveError = (v: ArchiveError): any => v;
const fromArchiveError = (j: any): ArchiveError => j;

/// The IR this file was generated from: what `_ir` answers.
export const archiveIr = {"ir": "plexus/0", "activation": "archive", "hash": "4a17b0625ccd713a", "doc": "Published labels, builds, and artifacts addressed by their typed keys.", "types": [{"name": "label-key", "record": [{"name": "name", "type": "string"}]}, {"name": "build-key", "record": [{"name": "name", "type": "string"}, {"name": "run", "type": "u32"}, {"name": "stable", "type": "bool"}]}, {"name": "artifact-key", "record": [{"name": "name", "type": "string"}, {"name": "run", "type": "u32"}, {"name": "stable", "type": "bool"}, {"name": "lane", "type": "s16"}, {"name": "tag", "type": "string"}]}, {"name": "label-page", "record": [{"name": "items", "type": {"list": "label-key"}}, {"name": "next", "type": {"option": "string"}}]}, {"name": "build-page", "record": [{"name": "items", "type": {"list": "build-key"}}, {"name": "next", "type": {"option": "string"}}]}, {"name": "artifact-page", "record": [{"name": "items", "type": {"list": "artifact-key"}}, {"name": "next", "type": {"option": "string"}}]}, {"name": "archive-error", "enum": [{"name": "unknown-key"}, {"name": "invalid-cursor"}]}], "methods": [{"name": "labels", "caller": "optional", "params": [{"name": "after", "type": {"option": "string"}}, {"name": "limit", "type": "u32"}], "returns": "label-page", "fails": "archive-error"}, {"name": "search-labels", "caller": "optional", "params": [{"name": "name", "type": {"option": "string"}}, {"name": "after", "type": {"option": "string"}}, {"name": "limit", "type": "u32"}], "returns": "label-page", "fails": "archive-error"}, {"name": "builds", "caller": "optional", "params": [{"name": "after", "type": {"option": "string"}}, {"name": "limit", "type": "u32"}], "returns": "build-page", "fails": "archive-error"}, {"name": "search-builds", "caller": "optional", "params": [{"name": "name", "type": {"option": "string"}}, {"name": "run", "type": {"option": "u32"}}, {"name": "stable", "type": {"option": "bool"}}, {"name": "after", "type": {"option": "string"}}, {"name": "limit", "type": "u32"}], "returns": "build-page", "fails": "archive-error"}, {"name": "artifacts", "caller": "optional", "params": [{"name": "after", "type": {"option": "string"}}, {"name": "limit", "type": "u32"}], "returns": "artifact-page", "fails": "archive-error"}, {"name": "search-artifacts", "caller": "optional", "params": [{"name": "name", "type": {"option": "string"}}, {"name": "run", "type": {"option": "u32"}}, {"name": "stable", "type": {"option": "bool"}}, {"name": "lane", "type": {"option": "s16"}}, {"name": "tag", "type": {"option": "string"}}, {"name": "after", "type": {"option": "string"}}, {"name": "limit", "type": "u32"}], "returns": "artifact-page", "fails": "archive-error"}], "children": [{"name": "label", "activation": "project", "keys": [{"name": "name", "type": "string"}], "list": {"method": "labels", "page": "label-page"}, "search": {"method": "search-labels", "page": "label-page"}, "fails": "archive-error"}, {"name": "build", "activation": "project", "keys": [{"name": "name", "type": "string"}, {"name": "run", "type": "u32"}, {"name": "stable", "type": "bool"}], "list": {"method": "builds", "page": "build-page"}, "search": {"method": "search-builds", "page": "build-page"}, "fails": "archive-error"}, {"name": "artifact", "activation": "project", "keys": [{"name": "name", "type": "string"}, {"name": "run", "type": "u32"}, {"name": "stable", "type": "bool"}, {"name": "lane", "type": "s16"}, {"name": "tag", "type": "string"}], "list": {"method": "artifacts", "page": "artifact-page"}, "search": {"method": "search-artifacts", "page": "artifact-page"}, "fails": "archive-error"}]};

/// The caller's side of `archive`: every method, typed, sent as frames.
export class ArchiveClient {
  /// The interface this client was generated from.
  static readonly interface = "4a17b0625ccd713a";
  private conn: Connection;
  private at: string;
  /// `at` is where the activation is mounted: its own name unless a parent holds it.
  constructor(conn: Connection, at: string = "archive") {
    this.conn = conn;
    this.at = at;
  }
  /// Ask what is served at `at`, once, and refuse if it is not this interface.
  async bind(): Promise<this> {
    const served = await this.conn.call(this.at + "._hash", {});
    if (served !== ArchiveClient.interface) throw new Error(`${this.at} serves interface ${served}; this client was generated from ${ArchiveClient.interface}`);
    return this;
  }
  label(keys: { name: string }) {
    return selectedChild(ProjectClient, this.conn, keyedPath(this.at + ".label", keys, [["name", "name"]]));
  }
  build(keys: { name: string; run: number; stable: boolean }) {
    return selectedChild(ProjectClient, this.conn, keyedPath(this.at + ".build", keys, [["name", "name"], ["run", "run"], ["stable", "stable"]]));
  }
  artifact(keys: { name: string; run: number; stable: boolean; lane: number; tag: string }) {
    return selectedChild(ProjectClient, this.conn, keyedPath(this.at + ".artifact", keys, [["name", "name"], ["run", "run"], ["stable", "stable"], ["lane", "lane"], ["tag", "tag"]]));
  }
  async labels(after: string | undefined, limit: number): Promise<LabelPage> {
    const j = await this.conn.call(this.at + ".labels", { "after": (after == null ? undefined : after), "limit": limit }, (e: any) => fromArchiveError(e));
    return fromLabelPage(j);
  }
  async searchLabels(name: string | undefined, after: string | undefined, limit: number): Promise<LabelPage> {
    const j = await this.conn.call(this.at + ".search-labels", { "name": (name == null ? undefined : name), "after": (after == null ? undefined : after), "limit": limit }, (e: any) => fromArchiveError(e));
    return fromLabelPage(j);
  }
  async builds(after: string | undefined, limit: number): Promise<BuildPage> {
    const j = await this.conn.call(this.at + ".builds", { "after": (after == null ? undefined : after), "limit": limit }, (e: any) => fromArchiveError(e));
    return fromBuildPage(j);
  }
  async searchBuilds(name: string | undefined, run: number | undefined, stable: boolean | undefined, after: string | undefined, limit: number): Promise<BuildPage> {
    const j = await this.conn.call(this.at + ".search-builds", { "name": (name == null ? undefined : name), "run": (run == null ? undefined : run), "stable": (stable == null ? undefined : stable), "after": (after == null ? undefined : after), "limit": limit }, (e: any) => fromArchiveError(e));
    return fromBuildPage(j);
  }
  async artifacts(after: string | undefined, limit: number): Promise<ArtifactPage> {
    const j = await this.conn.call(this.at + ".artifacts", { "after": (after == null ? undefined : after), "limit": limit }, (e: any) => fromArchiveError(e));
    return fromArtifactPage(j);
  }
  async searchArtifacts(name: string | undefined, run: number | undefined, stable: boolean | undefined, lane: number | undefined, tag: string | undefined, after: string | undefined, limit: number): Promise<ArtifactPage> {
    const j = await this.conn.call(this.at + ".search-artifacts", { "name": (name == null ? undefined : name), "run": (run == null ? undefined : run), "stable": (stable == null ? undefined : stable), "lane": (lane == null ? undefined : lane), "tag": (tag == null ? undefined : tag), "after": (after == null ? undefined : after), "limit": limit }, (e: any) => fromArchiveError(e));
    return fromArtifactPage(j);
  }
}

/// What `archive` must offer to be served: a transpiled component does.
export interface ArchiveActivation {
  labels(after: string | undefined, limit: number): LabelPage | Promise<LabelPage>;
  searchLabels(name: string | undefined, after: string | undefined, limit: number): LabelPage | Promise<LabelPage>;
  builds(after: string | undefined, limit: number): BuildPage | Promise<BuildPage>;
  searchBuilds(name: string | undefined, run: number | undefined, stable: boolean | undefined, after: string | undefined, limit: number): BuildPage | Promise<BuildPage>;
  artifacts(after: string | undefined, limit: number): ArtifactPage | Promise<ArtifactPage>;
  searchArtifacts(name: string | undefined, run: number | undefined, stable: boolean | undefined, lane: number | undefined, tag: string | undefined, after: string | undefined, limit: number): ArtifactPage | Promise<ArtifactPage>;
}

/// The activation's side: each `open` frame becomes a call into `activation`.
/// `at` is where it is mounted: its own name unless a parent holds it.
export function serveArchive(activation: ArchiveActivation, server: Server, at: string = "archive"): void {
  throw new Error("serving this activation requires a trusted caller or an activation context; use the native Plexus server");
}
