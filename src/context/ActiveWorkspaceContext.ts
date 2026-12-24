import { createContext } from 'react';
import { type CopilotProfile, type GitStatus, type LintStatus, type ProjectFile, type Room, type Scope, type Workspace } from '../types';
import { type DataLensGroup, type DataLensDefinition } from '../types';

interface ActiveWorkspaceContextType {
  workspace: Workspace;
  files: ProjectFile[];
  folders: string[];
  gitStatus: GitStatus | null;
  gitBusy: boolean;
  rooms: Room[];
  activeFilename: string | null;
  activeContent: string | null;
  activeFile: ProjectFile | null;  // derived from activeFilename
  lensGroups: DataLensGroup[];
  activeLensId: string | null;
  activeLensContext: {
    group: DataLensGroup;
    lens: DataLensDefinition;
  } | null;
  copilotProfile: CopilotProfile | null;
  scopes: Scope[];
  activeScope: string | null;
  requireCommit: boolean;
  loading: boolean;
  isExecuting: boolean;
  lintStatus: LintStatus;

  setActiveScopeState: (scope: string) => void;
  setActiveContent: (content: string) => void;
  setActiveFile: (filename: string) => void;
  selectDataLens: (lensId: string) => void;
  setCopilotProfile: (profile: CopilotProfile | null) => void;
  createFile: (filename: string) => Promise<void>;
  renameFile: (filename: string, newFilename: string) => Promise<void>;
  deleteFile: (filename: string) => Promise<void>;
  createFolder: (folder: string) => Promise<void>;
  renameFolder: (folder: string, newFolder: string) => Promise<void>;
  deleteFolder: (folder: string) => Promise<void>;
  storeFileContent: (filename: string, newContent: string) => Promise<void>;
  updateQueryVars: (filename: string, newQueryVars: string) => Promise<void>;
  execCode: (filename: string, scope: string, code: string, queryVars: string | null) => Promise<void>;
  saveLensGroup: (group: DataLensGroup) => Promise<void>;
  deleteLensGroup: (groupId: string) => Promise<void>;
  refreshLensGroups: () => Promise<void>;
  refreshFiles: () => Promise<void>;
  refreshScopes: () => Promise<void>;
  refreshRooms: () => Promise<void>;
  joinRoom: (scope: string, name: string, code: string) => Promise<void>;
  updateRoom: (scope: string, name: string, code: string) => Promise<void>;
  leaveRoom: (scope: string, name: string) => Promise<void>;
  refreshGitStatus: () => Promise<void>;
  gitInit: (remoteUrl?: string) => Promise<void>;
  gitCommit: (message: string, files: string[], pushAfter?: boolean) => Promise<void>;
  gitPull: () => Promise<void>;
  gitPush: () => Promise<void>;
  gitCheckout: (branch: string, create: boolean) => Promise<void>;
  gitSetRemote: (remoteUrl: string) => Promise<void>;
  updateLintStatus: (enabled: boolean, live: boolean) => Promise<void>;
}

export const ActiveWorkspaceContext = createContext<ActiveWorkspaceContextType | undefined>(undefined);