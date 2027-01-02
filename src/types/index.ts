export type WorkspaceType = 'development' | 'staging' | 'production';

export interface Workspace {
  id: string;
  name: string;
  host: string;
  port: number;
  authType: 'credentials' | 'token';
  username?: string;
  password?: string;
  token?: string;
  ssl: boolean;
  workfolder: string;
  isTmp: boolean;
  isQuickConnect: boolean;
  type?: WorkspaceType;
}

export interface Result {
  data?: unknown;
  error?: string;
  warning?: string;
  ts: number;
}

export interface ProjectFile {
  filename: string;
  content: string;
  result?: Result;
  queryVars?: string;
}

export interface Room {
  scope: string;
  id?: number;
  name: string;
  code: string;
  errMsg?: string;
}

// NodeStatus is direct from go-thingsdb
export interface NodeStatus {
  Id: number;
  Status: string;
}

// Warning is direct from go-thingsdb
export interface Warning {
  Msg: string;
  Code: number;
  Timestamp: number;
}

// OnSession is direct from go-thingsdb
export interface OnSession {
  Scope: string;
  Timestamp: number;
}

export interface NodeInfo {
  nodeId: number;
  status: string;
  uptime: number;
  version: string;
  architecture: string;
  archiveFiles: number;
  archivedInMemory: number;
  cacheExpirationTime: number;
  cachedNames: number;
  cachedQueries: number;
  changesInQueue: number;
  clientPort: number;
  commitHistory?: string | number | null;
  connectedClients: number;
  dbStoredChangeId: number;
  globalCommittedChangeId: number;
  globalStoredChangeId: number;
  httpApiPort: number | string;
  httpStatusPort: number | string;
  ipSupport: string;
  libcleriVersion: string;
  libpcre2Version: string;
  libuvVersion: string;
  libwebsocketsVersion: string;
  localCommittedChangeId: number;
  localStoredChangeId: number;
  logLevel: string;
  modulesPath: string;
  msgpackVersion: string;
  nextChangeId: number;
  nextFreeId: number;
  nodeID: number;
  nodeName: string;
  nodePort: number;
  platform: string;
  pythonInterpreter: string;
  resultSizeLimit: number;
  scheduledBackups: number;
  storagePath: string;
  syntaxVersion: string;
  thresholdQueryCache: number;
  yajlVersion: string;
  zone: number;
}

export interface EmitEvent {
  workspaceID: string;
  roomId: number;
  scope: string;
  ts: number;
  event: string;
  args: unknown[];
}

export interface Task {
  id: number;
  at: string | null;
  owner: string;
  error: string | null;
}

export interface Procedure {
  name: string;
  withSideEffects: boolean;
  createdAt: number;
  definition?: string;  // only when having CHANGE permissions on scope
  doc?: string;  // only when docstring is available
  arguments: string[];
}

export interface Func {
  name: string;
  withSideEffects: boolean;
  createdAt: number;
  definition?: string;  // only when having CHANGE permissions on scope
  doc?: string;  // only when docstring is available
  arguments: string[];
}

export interface Method {
  withSideEffects: boolean;
  definition: string;
  doc?: string;  // only when docstring is available
  arguments: string[];
}

// Exactly one key, and must be a number
type OnlyOneKey<K extends string> = Record<K, number> & Record<Exclude<string, K>, never>;

export type ThingId = {
  [K in string]: OnlyOneKey<K>;
}[string];

export interface Enum {
  name: string;
  enumId: number;
  default: string;
  createdAt: number;
  modifiedAt?: number;
  methods: Record<string, Method>;
  members: [string, string | number | ThingId][];
  type: EnumType;
}

export interface Relation {
  type: string;
  property: string;
  definition: string;
}

export interface Definition {
  [key: string]: string | Definition | Definition[];
}

export interface Type {
  name: string;
  typeId: number;
  createdAt: number;
  modifiedAt?: number;
  methods: Record<string, Method>;
  fields: [string, string | Definition | Definition[]][];
  relations: Record<string, Relation>;
  autoIndex: boolean;
  hideId: boolean;
  wrapOnly: boolean;
  row?: string[];
}

export interface UserAccess {
  privileges: string;
  scope: string;
}

export type TokenStatus = 'OK' | 'EXPIRED';

export interface UserToken {
  createdOn: string;  // e.g., "2026-06-09T13:46:18Z"
  expirationTime: string; // e.g., "2027-06-09T13:46:18+0200" or "never"
  key: string; // e.g. "bW7aKAJ0ROZwbDz8kpVzeZ"
  status: TokenStatus; // "OK" or "EXPIRED"
  description?: string;  // Optional description
}

export interface Whitelists {
  procedures?: string[];
  rooms?: string[];
}

export interface Collection {
  name: string;  // Name of the collection
  collectionId: number;  // Unique Id for the collection
  anoTypes: number;  // number of stored any types (cache included)
  commitHistory: 'disabled' | number  // disabled or the number of commits in history
  createdAt: number;  // UNIX timestamp
  defaultDeep: number;  // default deep level, 1 is default and strong recommended
  nextFreeId: number;  // next free Id when will be assigned
  things: number;  // number of things in the collection
  timeZone: string;  // e.g. Europe/Amsterdam
}

export interface User {
  name: string;
  createdAt: number;
  hasPassword: boolean;
  access: UserAccess[];
  tokens: UserToken[];
  whitelists: Whitelists;
}

export interface Commit {
  id: number;
  by: string;
  createdOn: string;  // e.g., "2026-06-09T13:46:18Z"
  message: string;
  errMsg?: string;
  code?: string;
}

export interface Backup {
  id: number;
  createdAt: number;
  fileTemplate: string;
  files: string[];
  nextRun?: string;  // e.g., "2026-06-09 13:46:18Z"
  repeat?: number;  // repeat every X seconds (undefined = no repeat)
  maxFiles?: number;  // keep max X files (undefined = keep all)
  resultCode?: number;  // 0=success, undefined=pending, other=error
  resultMessage?: string;  // success or failed message, undefined=pending
}

export interface ConfHint {
  doc?: string;
  type?: string;
  default?: string|boolean|number|null;
  hidden?: boolean;
}

export interface Module {
  name: string;
  createdAt: number;
  status: string;  // "running", "installing module...", or error string
  version?: string;
  schema?: number;  // schema version (version 1 if null)
  scope?: string;  // scope restriction, undefined = not restricted to any scope
  file?: string;  // module file loaded
  doc?: string;  // doc string, most likely a link to docs if not undefined
  conf?: Record<string, unknown>;  // optional configuration best viewed as JSON
  confHint?: Record<string, ConfHint>;  // optional configuration hints
  confError?: string;  // optional configuration error
  exposes?: Record<string, unknown>;  // optional exposing configuration, best vieded as JSON
  restarts?: number;  // number of restarts on this node (available since ThingsDB >=1.8.9)
  tasks?: number;  // number of running tasks on this node (available since ThingsDB >=1.8.9)
  githubOwner?: string;  // GitHub owner (if GH module)
  githubRef?: string;  // GitHub reference (if GH module) e.g., default or tag
  githubRepo?: string;  // GitHub repository (if GH module)
  githubWithToken?: boolean;  // GitHub token auth used (or not) (if GH module)
  ticode?: {
    dataLenses?: Record<string, unknown>;
    [key: string]: unknown;
  };
}

export interface Scope {
	name: string;
	requireCommit: boolean;
}

export type StudioTab = 'result' | 'events' | 'log' | 'problems';
export type WebsocketStatus = 'connecting' | 'connected' | 'disconnected';
export type EnumType = 'int' | 'float' | 'str' | 'bytes' | 'thing';
export type Cardinality = 'N:0' | '1:0' | '1:1' | '1:N' | 'N:1' | 'N:N';

export enum SearchIndexType {
  File = 'FILE',
  Scope = 'SCOPE',
}

export interface SearchRecord {
  id: string;
  name: string;
  type: SearchIndexType;
}

export type TreeNodeType =
  | string
  | number
  | boolean
  | null
  | ThingId
  | TreeNodeType[]
  | { [key: string]: TreeNodeType };


export interface CopilotProfile {
  id: string;
  name: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  timeout: number;
  isBuiltIn: boolean;
}

export type CopilotProfileInput = Omit<CopilotProfile, 'id' | 'isBuiltIn'>;

export interface Copilot {
  profiles: CopilotProfile;
}

export interface CopilotAnswer {
  answer: string;
}

export interface DocSearchHit {
  path: string;
  breadcrumb: string;
  heading: string;
  content: string;
  score: number;
  subpages?: string[];
}

export interface LintStatus {
  enabled: boolean;
  live: boolean;
}

export interface DataLensCodeAction {
  label?: string; // Optional button label
  title?: string; // Passed to CodeActionModal title
  description?: string; // Passed to CodeActionModal description
  initialCode: string; // Pre-filled ThingsDB query in CodeActionModal
}

export interface DataLensActions {
  create?: DataLensCodeAction;
  delete?: DataLensCodeAction;
}

export interface DataLensDefinition {
  id: string;
  name: string;
  query: string;
  actions?: DataLensActions;
  idField?: string;  // defaults to 'id'
  inspect?: string;
  children?: DataLensDefinition[];
}

export interface DataLensGroup {
  id: string;
  name: string;
  scope: string;
  lenses: DataLensDefinition[];
}

export interface ExportedDataLensDefinition {
  name: string;
  query: string;
  idField?: string;
  inspect?: string;
  actions?: DataLensActions;
  children?: ExportedDataLensDefinition[];
}

export interface DataLensExportPayload {
  version?: number;
  scopeHint?: string;
  lenses: ExportedDataLensDefinition[];
}

export interface FilesAndFoldersResponse {
  files: ProjectFile[];
  folders: string[];
}

export interface GitFileStatus {
  path: string;
  status: string; // "M", "A", "D", "??", "R", etc.
}

export interface GitStatus {
  isRepo: boolean;
  branch: string;
  branches: string[];
  remoteUrl: string;
  ahead: number;
  behind: number;
  files: GitFileStatus[];
  hasChanges: boolean;
}

export interface LintProblem {
  file: string;
  line: number;
  column: number;
  severity: "error" | "warning" | "info";
  rule?: string;
  message: string;
}

export interface EditorJumpTarget {
  file: string;
  line: number;
  column: number;
  nonce: number; // ensures re-clicking the same problem still jumps
}

export type ModalFocus = {
  tab: 'methods';
  search: string;
};