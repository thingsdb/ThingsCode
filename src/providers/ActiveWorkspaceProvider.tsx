import React, { useState, useEffect, useContext, useRef, useMemo } from 'react';
import { useActiveWorkspaceId, useWebSocket, useEvent, useError } from '../hooks';
import WorkspaceNotFound from '../components/workspace/WorkspaceNotFound';
import { ActiveWorkspaceContext, WorkspaceContext } from '../context';
import {
  type CopilotProfile,
  type DataLensGroup,
  type ProjectFile,
  type Result,
  type Room,
  type Scope,
  type FilesAndFoldersResponse,
  type GitStatus,
  type LintStatus,
} from '../types';
import { errStr } from '../utils';
import { parse } from 'lossless-json';

interface ActiveWorkspaceProviderProps {
  children: React.ReactNode;
}

export function ActiveWorkspaceProvider({ children }: ActiveWorkspaceProviderProps) {
  const activeId = useActiveWorkspaceId();
  const { setWorkspace } = useEvent();
  const { setErrorMessage } = useError();
  const context = useContext(WorkspaceContext);
  if (!context) {
    throw new Error('ActiveWorkspaceProvider must be wrapped within a valid WorkspaceProvider element!');
  }
  const { workspaces } = context;
  const { status, emit } = useWebSocket();

  const activeFetchRef = useRef<string | null>(null);
  const currentWorkspace = workspaces.find((ws) => ws.id === activeId);

  const [files, setFiles] = useState<ProjectFile[]>([]);
  const [folders, setFolders] = useState<string[]>([]);
  const [gitStatus, setGitStatus] = useState<GitStatus | null>(null);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [activeFilename, setActiveFilename] = useState<string | null>(null);
  const [lensGroups, setLensGroups] = useState<DataLensGroup[]>([]);
  const [activeLensId, setActiveLensId] = useState<string | null>(null);
  const [copilotProfile, setCopilotProfile] = useState<CopilotProfile | null>(null);
  const [activeContent, setActiveContent] = useState<string | null>(null);
  const [scopes, setScopes] = useState<Scope[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeScope, setActiveScope] = useState<string | null>(null);
  const [requireCommit, setRequireCommit] = useState(false);
  const [fileScopes, setFileScopes] = useState<Record<string, string>>({});
  const [isExecuting, setIsExecuting] = useState<boolean>(false);
  const [gitBusy, setGitBusy] = useState(false);
  const [lintStatus, setLintStatus] = useState<LintStatus>({enabled: false, live: false});

  useEffect(() => {
    if (currentWorkspace) {
      setWorkspace(currentWorkspace.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentWorkspace?.id, setWorkspace]);

  useEffect(() => {
    return () => {
      console.log('[ActiveWorkspaceProvider] Provider unmounting.');
      setWorkspace(null);
    };
  }, [setWorkspace]);

  useEffect(() => {
    if (
      !currentWorkspace ||
      status !== 'connected' ||
      activeFetchRef.current === currentWorkspace.id
    ) {
      return;
    }

    activeFetchRef.current = currentWorkspace.id;

    const loadWorkspaceData = async () => {
      let isFailed = false;
      try {
        const [
          { files: _files, folders: _folders },
          _gitStatus,
          _scopes,
          _fileScopes,
          _rooms,
          _copilotProfile,
          _lensGroups,
          _lint,
        ] = await Promise.all([
          emit<FilesAndFoldersResponse>('FETCH_FILES_AND_FOLDERS', currentWorkspace),
          emit<GitStatus>('GIT_STATUS', currentWorkspace),
          emit<Scope[]>('FETCH_SCOPES', currentWorkspace),
          emit<Record<string, string>>('FETCH_FILE_SCOPES', currentWorkspace),
          emit<Room[]>('FETCH_ROOMS', currentWorkspace),
          emit<CopilotProfile>('FETCH_COPILOT_PROFILE', currentWorkspace),
          emit<DataLensGroup[]>('FETCH_LENS_GROUPS', currentWorkspace),
          emit<LintStatus>('FETCH_LINT', currentWorkspace),
        ]);

        if (activeFetchRef.current !== currentWorkspace.id) return;
        setFiles(_files);
        setFolders(_folders ?? []);
        setGitStatus(_gitStatus);
        setScopes(_scopes);
        setFileScopes(_fileScopes);
        setRooms(_rooms);
        setCopilotProfile(_copilotProfile);
        setLensGroups(_lensGroups);
        setLintStatus(_lint);

        const savedSelectedLensId = localStorage.getItem(`ticode-selected-lens-${currentWorkspace.id}`);
        const hasSavedLens =
          savedSelectedLensId !== null &&
          _lensGroups.some((g) => g.lenses.some((l) => l.id === savedSelectedLensId));

        if (hasSavedLens) {
          setActiveLensId(savedSelectedLensId);
          setActiveFilename(null);
          if (_scopes.length > 0) {
            setActiveScope(_scopes[0].name);
            setRequireCommit(_scopes[0].requireCommit);
          }
        } else if (_files.length > 0) {
          const savedSelectedFile = localStorage.getItem(`ticode-selected-file-${currentWorkspace.id}`);
          const selectedFile = _files.find((file) => file.filename === savedSelectedFile) ?? _files[0];
          const fileToSet = selectedFile.filename;
          setActiveFilename(fileToSet);
          setActiveLensId(null);

          const lastSelectedScope = _fileScopes[fileToSet];
          if (lastSelectedScope) {
            const scope = _scopes.find((s) => s.name === lastSelectedScope);
            if (scope) {
              setActiveScope(scope.name);
              setRequireCommit(scope.requireCommit);
            }
          } else if (_scopes.length > 0) {
            setActiveScope(_scopes[0].name);
            setRequireCommit(_scopes[0].requireCommit);
          }
        } else if (_scopes.length > 0) {
          setActiveScope(_scopes[0].name);
          setRequireCommit(_scopes[0].requireCommit);
        }
      } catch (err: unknown) {
        console.error('Workspace initialization aborted:', err);
        if (activeFetchRef.current === currentWorkspace.id) {
          const message = errStr(err, 'Failed to load workspace.');
          setErrorMessage(message);
          isFailed = true;
        }
      } finally {
        if (activeFetchRef.current === currentWorkspace.id) {
          setLoading(isFailed);
        }
      }
    };

    void loadWorkspaceData();
  }, [currentWorkspace, status, emit, setErrorMessage]);

  const activeFile = useMemo(() => {
    return files.find((f) => f.filename === activeFilename) ?? null;
  }, [files, activeFilename]);

  const activeLensContext = (() => {
    if (!activeLensId) return null;
    for (const group of lensGroups) {
      const lens = group.lenses.find((l) => l.id === activeLensId);
      if (lens) return { group, lens };
    }
    return null;
  })();

  if (!currentWorkspace) {
    return <WorkspaceNotFound />;
  }

  const setActiveFile = (filename: string) => {
    localStorage.setItem(`ticode-selected-file-${currentWorkspace.id}`, filename);
    localStorage.removeItem(`ticode-selected-lens-${currentWorkspace.id}`);
    setActiveLensId(null);
    setActiveFilename(filename);
    const lastSelectedScope = fileScopes[filename];
    if (lastSelectedScope) {
      const scope = scopes.find((s) => s.name === lastSelectedScope);
      setActiveScope(lastSelectedScope);
      setRequireCommit(scope?.requireCommit ?? false);
    }
  };

  const selectDataLens = (lensId: string) => {
    localStorage.setItem(`ticode-selected-lens-${currentWorkspace.id}`, lensId);
    localStorage.removeItem(`ticode-selected-file-${currentWorkspace.id}`);
    setActiveFilename(null);
    setActiveLensId(lensId);
  };

  const setActiveScopeState = (scopeStr: string) => {
    const scope = scopes.find((s) => s.name === scopeStr);
    setActiveScope(scopeStr);
    setRequireCommit(scope?.requireCommit ?? false);
    if (activeFilename?.endsWith('.ti')) {
      void updateFileScope(activeFilename, scopeStr);
    }
  };

  const storeFileContent = async (filename: string, newContent: string) => {
    if (files.find((f) => f.filename === filename) === undefined) {
      return;
    }
    setFiles((prev) =>
      prev.map((f) => (f.filename === filename ? { ...f, content: newContent } : f))
    );
    try {
      await emit('UPDATE_FILE_CONTENT', {
        id: currentWorkspace.id,
        filename,
        content: newContent,
      });
    } catch (err: unknown) {
      console.error('Failed to save file:', err);
      if (activeFetchRef.current === currentWorkspace.id) {
        const message = errStr(err, 'Failed to save file.');
        setErrorMessage(message);
      }
    }
    void refreshGitStatus();
  };

  const updateQueryVars = async (filename: string, newQueryVars: string) => {
    setFiles((prev) =>
      prev.map((f) => (f.filename === filename ? { ...f, queryVars: newQueryVars } : f))
    );
    try {
      await emit('UPDATE_EXEC_ARGS', {
        id: currentWorkspace.id,
        filename,
        queryVars: newQueryVars,
      });
    } catch (err: unknown) {
      console.error('Failed to save execution arguments:', err);
      if (activeFetchRef.current === currentWorkspace.id) {
        const message = errStr(err, 'Failed to save execution arguments.');
        setErrorMessage(message);
      }
    }
  };

  const updateFileScope = async (filename: string, scope: string) => {
    try {
      await emit('UPDATE_FILE_SCOPE', {
        id: currentWorkspace.id,
        filename,
        scope,
      });
    } catch (err: unknown) {
      console.error('Backend failed to save updated file scope:', err);
      if (activeFetchRef.current === currentWorkspace.id) {
        const message = errStr(err, 'Failed to save file scope.');
        setErrorMessage(message);
      }
    }
    setFileScopes((prev) => ({
      ...prev,
      [filename]: scope,
    }));
  };

  function withAncestorFolders(
    existing: string[],
    relPath: string,
    includeSelf = false
  ): string[] {
    const parts = relPath.split('/').filter(Boolean);
    const limit = includeSelf ? parts.length : parts.length - 1;
    if (limit <= 0) return existing;

    const next = new Set(existing);
    for (let i = 1; i <= limit; i++) {
      next.add(parts.slice(0, i).join('/'));
    }
    return next.size === existing.length ? existing : Array.from(next);
  }

  const createFile = async (filename: string) => {
    try {
      await emit('CREATE_FILE', {
        id: currentWorkspace.id,
        filename,
      });
    } catch (err: unknown) {
      console.error('Failed to create file:', err);
      if (activeFetchRef.current === currentWorkspace.id) {
        setErrorMessage(errStr(err, 'Failed to create file.'));
      }
    }
    setFolders((prev) => withAncestorFolders(prev, filename, false));
    setFiles((prev) => [
      ...prev,
      {
        filename,
        content: '',
      },
    ]);
    setActiveLensId(null);
    setActiveFilename(filename);
    void refreshGitStatus();
  };

  const renameFile = async (filename: string, newFilename: string) => {
    const lowerNew = newFilename.toLowerCase();
    if (
      files.some((f) => f.filename !== filename && f.filename.toLowerCase() === lowerNew) ||
      folders.some((d) => d.toLowerCase() === lowerNew)
    ) {
      setErrorMessage(`Cannot move or rename: "${newFilename}" already exists.`);
      return;
    }
    try {
      await emit('RENAME_FILE', {
        id: currentWorkspace.id,
        filename,
        newFilename,
      });
    } catch (err: unknown) {
      console.error('Failed to rename file:', err);
      if (activeFetchRef.current === currentWorkspace.id) {
        setErrorMessage(errStr(err, 'Failed to rename file.'));
      }
    }
    setFolders((prev) => withAncestorFolders(prev, newFilename, false));
    setFiles((prev) =>
      prev.map((f) => (f.filename === filename ? { ...f, filename: newFilename } : f))
    );
    setFileScopes((prev) => {
      if (!(filename in prev)) return prev;
      const { [filename]: savedScope, ...rest } = prev;
      return { ...rest, [newFilename]: savedScope };
    });
    if (activeFilename === filename) {
      localStorage.setItem(`ticode-selected-file-${currentWorkspace.id}`, newFilename);
      setActiveFilename(newFilename);
    }
    void refreshGitStatus();
  };

  const deleteFile = async (filename: string) => {
    try {
      await emit('DELETE_FILE', {
        id: currentWorkspace.id,
        filename,
      });
    } catch (err: unknown) {
      console.error('Failed to delete file:', err);
      if (activeFetchRef.current === currentWorkspace.id) {
        setErrorMessage(errStr(err, 'Failed to delete file.'));
      }
    }
    setFiles((prev) => prev.filter((file) => file.filename !== filename));
    if (activeFilename === filename) {
      localStorage.removeItem(`ticode-selected-file-${currentWorkspace.id}`);
      setActiveFilename(null);
    }
    void refreshGitStatus();
  };

  const createFolder = async (folder: string) => {
    try {
      await emit('CREATE_FOLDER', {
        id: currentWorkspace.id,
        folder,
      });
    } catch (err: unknown) {
      console.error('Failed to create folder:', err);
      if (activeFetchRef.current === currentWorkspace.id) {
        setErrorMessage(errStr(err, 'Failed to create folder.'));
      }
    }
    setFolders((prev) => withAncestorFolders(prev, folder, true));
    void refreshGitStatus();
  };

  const renameFolder = async (folder: string, newFolder: string) => {
    const lowerNew = newFolder.toLowerCase();
    if (
      files.some((f) => f.filename !== folder && f.filename.toLowerCase() === lowerNew) ||
      folders.some((d) => d.toLowerCase() === lowerNew)
    ) {
      setErrorMessage(`Cannot move or rename: "${newFolder}" already exists.`);
      return;
    }
    try {
      await emit('RENAME_FOLDER', {
        id: currentWorkspace.id,
        folder,
        newFolder,
      });
    } catch (err: unknown) {
      console.error('Failed to rename folder:', err);
      if (activeFetchRef.current === currentWorkspace.id) {
        setErrorMessage(errStr(err, 'Failed to rename folder.'));
      }
    }

    const oldPrefix = `${folder}/`;
    const newPrefix = `${newFolder}/`;

    setFolders((prev) => {
      const remapped = prev.map((dir) =>
        dir === folder
          ? newFolder
          : dir.startsWith(oldPrefix)
            ? `${newPrefix}${dir.slice(oldPrefix.length)}`
            : dir
      );
      return withAncestorFolders(remapped, newFolder, true);
    });

    setFiles((prev) =>
      prev.map((f) =>
        f.filename.startsWith(oldPrefix)
          ? { ...f, filename: `${newPrefix}${f.filename.slice(oldPrefix.length)}` }
          : f
      )
    );

    setFileScopes((prev) => {
      const next: Record<string, string> = {};
      for (const [key, val] of Object.entries(prev)) {
        next[key.startsWith(oldPrefix) ? `${newPrefix}${key.slice(oldPrefix.length)}` : key] = val;
      }
      return next;
    });

    if (activeFilename?.startsWith(oldPrefix)) {
      const updatedActive = `${newPrefix}${activeFilename.slice(oldPrefix.length)}`;
      localStorage.setItem(`ticode-selected-file-${currentWorkspace.id}`, updatedActive);
      setActiveFilename(updatedActive);
    }

    void refreshGitStatus();
  };

  const deleteFolder = async (folder: string) => {
    try {
      await emit('DELETE_FOLDER', {
        id: currentWorkspace.id,
        folder,
      });
    } catch (err: unknown) {
      console.error('Failed to delete folder:', err);
      if (activeFetchRef.current === currentWorkspace.id) {
        setErrorMessage(errStr(err, 'Failed to delete folder.'));
      }
      void refreshGitStatus();
    }

    const prefix = `${folder}/`;
    setFolders((prev) =>
      prev.filter((dir) => dir !== folder && !dir.startsWith(prefix))
    );
    setFiles((prev) => prev.filter((file) => !file.filename.startsWith(prefix)));
    if (activeFilename?.startsWith(prefix)) {
      localStorage.removeItem(`ticode-selected-file-${currentWorkspace.id}`);
      setActiveFilename(null);
    }
  };

  const execCode = async (filename: string, scope: string, code: string, queryVars: string | null) => {
    setIsExecuting(true);
    setFiles((prev) =>
      prev.map((f) => (f.filename === filename ? { ...f, result: undefined } : f))
    );
    try {
      const vars = queryVars ? parse(queryVars) : null;
      const result: Result = await emit(
        'EXEC_CODE',
        {
          id: currentWorkspace.id,
          filename,
          scope,
          code,
          vars,
        },
        true
      );
      setFiles((prev) =>
        prev.map((f) => (f.filename === filename ? { ...f, result } : f))
      );
    } catch (err: unknown) {
      console.error('Failed to save execution arguments:', err);
      if (activeFetchRef.current === currentWorkspace.id) {
        const message = errStr(err, 'Failed to save execution arguments.');
        setErrorMessage(message);
      }
    } finally {
      setIsExecuting(false);
    }
  };

  const saveLensGroup = async (group: DataLensGroup) => {
    setLensGroups((prev) => {
      const exists = prev.some((g) => g.id === group.id);
      return exists ? prev.map((g) => (g.id === group.id ? group : g)) : [...prev, group];
    });
    try {
      await emit('SAVE_LENS_GROUP', {
        id: currentWorkspace.id,
        group,
      });
    } catch (err: unknown) {
      console.error('Failed to save data lens group:', err);
      if (activeFetchRef.current === currentWorkspace.id) {
        const message = errStr(err, 'Failed to save data lens group.');
        setErrorMessage(message);
      }
    }
  };

  const deleteLensGroup = async (groupId: string) => {
    setLensGroups((prev) => prev.filter((g) => g.id !== groupId));
    if (activeLensContext?.group.id === groupId) {
      localStorage.removeItem(`ticode-selected-lens-${currentWorkspace.id}`);
      setActiveLensId(null);
    }
    try {
      await emit('DELETE_LENS_GROUP', {
        id: currentWorkspace.id,
        groupId,
      });
    } catch (err: unknown) {
      console.error('Failed to delete data lens group:', err);
      if (activeFetchRef.current === currentWorkspace.id) {
        const message = errStr(err, 'Failed to delete data lens group.');
        setErrorMessage(message);
      }
    }
  };

  const refreshLensGroups = async () => {
    try {
      const _lensGroups = await emit<DataLensGroup[]>('FETCH_LENS_GROUPS', currentWorkspace);
      setLensGroups(_lensGroups);
    } catch (err: unknown) {
      console.error('Refresh data lens groups failed:', err);
      const message = errStr(err, 'Refresh data lens groups failed.');
      setErrorMessage(message);
    }
  };

  const refreshFiles = async () => {
    try {
      const { files: _files, folders: _folders } = await emit<FilesAndFoldersResponse>(
        'FETCH_FILES_AND_FOLDERS',
        currentWorkspace
      );
      setFiles(_files);
      setFolders(_folders ?? []);
    } catch (err: unknown) {
      console.error('Refresh files failed:', err);
      const message = errStr(err, 'Refresh files failed.');
      setErrorMessage(message);
    }
    void refreshGitStatus();
  };

  const refreshScopes = async () => {
    try {
      const _scopes = await emit<Scope[]>('FETCH_SCOPES', currentWorkspace);
      setScopes(_scopes);
    } catch (err: unknown) {
      console.error('Refresh scopes failed:', err);
      const message = errStr(err, 'Refresh scopes failed.');
      setErrorMessage(message);
    }
  };

  const refreshRooms = async () => {
    try {
      const _rooms = await emit<Room[]>('FETCH_ROOMS', currentWorkspace);
      setRooms(_rooms);
    } catch (err: unknown) {
      console.error('Refresh rooms failed:', err);
      const message = errStr(err, 'Refresh rooms failed.');
      setErrorMessage(message);
    }
  };

  const joinRoom = async (scope: string, name: string, code: string) => {
    try {
      const room: Room = await emit('JOIN_ROOM', {
        id: currentWorkspace.id,
        scope,
        name,
        code,
      });
      setRooms((prev) => [...prev, room]);
    } catch (err: unknown) {
      console.error('Failed to join room:', err);
      const message = errStr(err, 'Failed to join room.');
      setErrorMessage(message);
    }
  };

  const updateRoom = async (scope: string, name: string, code: string) => {
    try {
      const room: Room = await emit('UPDATE_ROOM', {
        id: currentWorkspace.id,
        scope,
        name,
        code,
      });
      setRooms((prev) => prev.map((r) => (r.scope === scope && r.name === name ? room : r)));
    } catch (err: unknown) {
      console.error('Failed to update and join room:', err);
      const message = errStr(err, 'Failed to update and join room.');
      setErrorMessage(message);
    }
  };

  const leaveRoom = async (scope: string, name: string) => {
    try {
      await emit('LEAVE_ROOM', {
        id: currentWorkspace.id,
        scope,
        name,
      });
      setRooms((prev) => prev.filter((room) => room.scope !== scope || room.name !== name));
    } catch (err: unknown) {
      console.error('Failed to leave room:', err);
      const message = errStr(err, 'Failed to leave room.');
      setErrorMessage(message);
    }
  };

  const refreshGitStatus = async () => {
    try {
      const status = await emit<GitStatus>('GIT_STATUS', {
        id: currentWorkspace.id,
      });
      setGitStatus(status);
    } catch (err: unknown) {
      console.error('Failed to fetch git status:', err);
      const message = errStr(err, 'Failed to fetch git status.');
      setErrorMessage(message);
    }
  };

  const gitInit = async (remoteUrl?: string) => {
    const cleanRemote = typeof remoteUrl === 'string' ? remoteUrl.trim() : '';
    const wasEmpty = files.length === 0;
    setGitBusy(true);
    try {
      const status = await emit<GitStatus>('GIT_INIT', {
        id: currentWorkspace.id,
        remoteUrl: cleanRemote || undefined,
      });
      setGitStatus(status);
      await refreshFiles();

      if (wasEmpty && !cleanRemote) {
        setActiveFile('Untitled-0.ti');
      }
    } catch (err: unknown) {
      console.error('Failed to initialize git repository:', err);
      const message = errStr(err, 'Failed to initialize git repository.');
      setErrorMessage(message);
    } finally {
      setGitBusy(false);
    }
  };

  const gitCommit = async (
    message: string,
    files: string[],
    pushAfter = false
  ) => {
    setGitBusy(true);
    try {
      let status = await emit<GitStatus>('GIT_COMMIT', {
        id: currentWorkspace.id,
        message,
        files,
      });
      if (pushAfter) {
        status = await emit<GitStatus>('GIT_PUSH', {
          id: currentWorkspace.id,
        });
      }
      setGitStatus(status);
    } catch (err: unknown) {
      console.error('Failed to commit changes:', err);
      const msg = errStr(err, 'Failed to commit changes.');
      setErrorMessage(msg);
    } finally {
      setGitBusy(false);
    }
  };

  const gitPull = async () => {
    setGitBusy(true);
    try {
      const status = await emit<GitStatus>('GIT_PULL', {
        id: currentWorkspace.id,
      });
      setGitStatus(status);
      // Reload workspace files & folders so newly pulled changes appear in the tree
      await refreshFiles();
    } catch (err: unknown) {
      console.error('Failed to pull from remote:', err);
      const message = errStr(err, 'Failed to pull from remote.');
      setErrorMessage(message);
    } finally {
      setGitBusy(false);
    }
  };

  const gitPush = async () => {
    setGitBusy(true);
    try {
      const status = await emit<GitStatus>('GIT_PUSH', {
        id: currentWorkspace.id,
      });
      setGitStatus(status);
    } catch (err: unknown) {
      console.error('Failed to push to remote:', err);
      const message = errStr(err, 'Failed to push to remote.');
      setErrorMessage(message);
    } finally {
      setGitBusy(false);
    }
  };

  const gitCheckout = async (branch: string, create = false) => {
    setGitBusy(true);
    try {
      const status = await emit<GitStatus>('GIT_CHECKOUT', {
        id: currentWorkspace.id,
        branch,
        create,
      });
      setGitStatus(status);
      await refreshFiles();
    } catch (err: unknown) {
      console.error('Failed to checkout branch:', err);
      const message = errStr(err, 'Failed to checkout branch.');
      setErrorMessage(message);
    } finally {
      setGitBusy(false);
    }
  };

  const gitSetRemote = async (remoteUrl: string) => {
    setGitBusy(true);
    try {
      const status = await emit<GitStatus>('GIT_SET_REMOTE', {
        id: currentWorkspace.id,
        remoteUrl: remoteUrl.trim(),
      });
      setGitStatus(status);
    } catch (err: unknown) {
      console.error('Failed to set git remote:', err);
      const message = errStr(err, 'Failed to set git remote.');
      setErrorMessage(message);
    } finally {
      setGitBusy(false);
    }
  };

  const updateLintStatus = async (enabled: boolean, live: boolean) => {
    try {
      const next: LintStatus = { enabled, live };
      await emit('UPDATE_LINT', {
        id: currentWorkspace.id,
        ...next
      });
      setLintStatus(next);
    } catch (err: unknown) {
      console.error('Failed to set lint status:', err);
      const message = errStr(err, 'Failed to set lint status.');
      setErrorMessage(message);
    }
  };

  return (
    <ActiveWorkspaceContext.Provider
      value={{
        workspace: currentWorkspace,
        files,
        folders,
        gitStatus,
        gitBusy,
        rooms,
        activeFilename,
        activeContent,
        activeFile,
        lensGroups,
        activeLensId,
        activeLensContext,
        copilotProfile,
        scopes,
        activeScope,
        requireCommit,
        loading,
        isExecuting,
        lintStatus,

        setActiveScopeState,
        setActiveContent,
        setActiveFile,
        selectDataLens,
        setCopilotProfile,
        createFile,
        renameFile,
        deleteFile,
        createFolder,
        renameFolder,
        deleteFolder,
        storeFileContent,
        updateQueryVars,
        execCode,
        saveLensGroup,
        deleteLensGroup,
        refreshLensGroups,
        refreshFiles,
        refreshScopes,
        refreshRooms,
        joinRoom,
        updateRoom,
        leaveRoom,
        refreshGitStatus,
        gitInit,
        gitCommit,
        gitPull,
        gitPush,
        gitCheckout,
        gitSetRemote,
        updateLintStatus,
      }}
    >
      {children}
    </ActiveWorkspaceContext.Provider>
  );
}