package app

import (
	"cmp"
	"context"
	"crypto/tls"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"time"

	"github.com/gorilla/websocket"
	"github.com/thingsdb/ThingsCode/copilot"
	"github.com/thingsdb/go-thingsdb"
	"github.com/vmihailenco/msgpack/v5"
)

// Settings
var currentSettings *Settings
var sessionsFn = ".ticode-thingsdb-sessions.mp"

func InitSettings(settingsFile string) *Settings {
	settings, err := loadOrCreateSettings(settingsFile)
	if err != nil {
		log.Fatal(err)
	}

	currentSettings = settings

	currentSettings.StartCleanTask()

	return currentSettings
}

func (s *Settings) Save() error {
	jsonData, err := json.MarshalIndent(s, "", "  ")
	if err != nil {
		return fmt.Errorf("failed to marshal settings: %w", err)
	}

	go func(data []byte, path string) {
		s.saveMu.Lock()
		defer s.saveMu.Unlock()

		dir := filepath.Dir(path)
		if err := os.MkdirAll(dir, 0755); err != nil {
			log.Printf("[Async] Directory creation failed: %v\n", err)
			return
		}

		// Create temp file in the SAME directory so os.Rename is atomic
		tmp, err := os.CreateTemp(dir, ".settings-*.tmp")
		if err != nil {
			log.Printf("[Async] Failed to create temp file: %v\n", err)
			return
		}
		tmpPath := tmp.Name()

		// Clean up temp file if anything fails before Rename
		committed := false
		defer func() {
			if !committed {
				_ = os.Remove(tmpPath)
			}
		}()

		if _, err := tmp.Write(data); err != nil {
			_ = tmp.Close()
			log.Printf("[Async] Failed to write temp file: %v\n", err)
			return
		}
		// Ensure bytes are flushed to disk before replacing the real file
		if err := tmp.Sync(); err != nil {
			_ = tmp.Close()
			log.Printf("[Async] Failed to sync temp file: %v\n", err)
			return
		}
		if err := tmp.Close(); err != nil {
			log.Printf("[Async] Failed to close temp file: %v\n", err)
			return
		}
		if err := os.Chmod(tmpPath, 0644); err != nil {
			log.Printf("[Async] Failed to chmod temp file: %v\n", err)
			return
		}
		if err := os.Rename(tmpPath, path); err != nil {
			log.Printf("[Async] Failed to replace settings file: %v\n", err)
			return
		}
		committed = true
	}(jsonData, s.FilePath)

	return nil
}

func (s *Settings) FetchWorkspaces() []*Workspace {
	s.mu.RLock()
	defer s.mu.RUnlock()
	decryptedList := make([]*Workspace, len(s.Workspaces))

	for i, ws := range s.Workspaces {
		username, password, token, err := ws.GetCredentials()
		if err != nil {
			log.Printf("Error decrypting: %v", err)
		}
		workFolder := ws.Workfolder
		if ws.IsTmp {
			workFolder = ""
		}
		decryptedWs := Workspace{
			ID:             ws.ID,
			Name:           ws.Name,
			Host:           ws.Host,
			Port:           ws.Port,
			AuthType:       ws.AuthType,
			Username:       username,
			Password:       password,
			Token:          token,
			SSL:            ws.SSL,
			Workfolder:     workFolder,
			IsTmp:          ws.IsTmp,
			IsQuickConnect: ws.IsQuickConnect,
			Type:           ws.Type,
		}
		decryptedList[i] = &decryptedWs
	}
	return decryptedList
}

func (s *Settings) FetchCopilotProfiles() []CopilotProfile {
	return s.Copilot.Profiles
}

func (s *Settings) FetchCopilotProfile(id string) (*CopilotProfile, error) {
	w, err := s.getWorkspace(id)
	if err != nil {
		return nil, err
	}
	if w.CopilotProfileId == nil {
		return nil, nil
	}
	return s.getCopilotProfile(*w.CopilotProfileId)
}

func (s *Settings) AddWorkspace(w *Workspace) (*WorkspaceID, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	w.GenerateID()
	w.LastAccess = time.Now()

	if err := w.EnsureWorkolderExists(); err != nil {
		return nil, err
	}

	switch w.AuthType {
	case AuthTypeToken:
		if err := w.SetTokenAuth(w.Token); err != nil {
			return nil, err
		}
	case AuthTypeCredentials:
		if err := w.SetUserPassAuth(w.Username, w.Password); err != nil {
			return nil, err
		}
	default:
		return nil, fmt.Errorf("unsupported authentication type: %s", w.AuthType)
	}

	s.Workspaces = append(s.Workspaces, w)

	res := WorkspaceID{
		ID: w.ID,
	}

	if err := s.Save(); err != nil {
		return nil, fmt.Errorf("failed to commit workspace updates to disk: %w", err)
	}
	return &res, nil
}

func (s *Settings) RemoveWorkspace(id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	idx := -1
	for i, w := range s.Workspaces {
		if w.ID == id {
			idx = i
			break
		}
	}

	if idx == -1 {
		return fmt.Errorf("workspace with ID %s not found", id)
	}

	s.Workspaces = slices.Delete(s.Workspaces, idx, idx+1)
	_ = s.Save()
	return nil
}

func (s *Settings) CloseWorkspace(id string) error {
	w, err := s.getWorkspace(id)
	if err != nil {
		return err
	}

	w.LockCloseConn()

	// This will cleanup temporary stuff
	w.LastAccess = time.Date(1970, time.January, 1, 0, 0, 0, 0, time.UTC)
	return nil
}

func (s *Settings) SetWorkspaceCopilot(wsId string, cpId *string) error {
	w, err := s.getWorkspace(wsId)
	if err != nil {
		return err
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	w.CopilotProfileId = cpId

	if err := s.Save(); err != nil {
		return fmt.Errorf("failed to commit workspace updates to disk: %w", err)
	}
	return nil
}

func (s *Settings) RemoveCopilotProfile(id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()

	for _, w := range s.Workspaces {
		if w.CopilotProfileId != nil && *w.CopilotProfileId == id {
			w.CopilotProfileId = nil
		}
	}

	idx := -1
	for i, cp := range s.Copilot.Profiles {
		if cp.ID == id {
			idx = i
			break
		}
	}

	if idx == -1 {
		return fmt.Errorf("copilot profile with ID %s not found", id)
	}

	s.Copilot.Profiles = slices.Delete(s.Copilot.Profiles, idx, idx+1)
	_ = s.Save()
	return nil
}

func (s *Settings) UpdateWorkspace(ws *Workspace) (*WorkspaceID, error) {
	w, err := s.getWorkspace(ws.ID)
	if err != nil {
		return nil, err
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	if err := ws.EnsureWorkolder(); err != nil {
		return nil, err
	}

	workPath, err := ExpandHomePath(ws.Workfolder)
	if err != nil {
		return nil, err
	}

	prevWorkPath, err := ExpandHomePath(w.Workfolder)
	if err != nil {
		return nil, err
	}

	info, err := os.Stat(workPath)
	if os.IsNotExist(err) {
		prevInfo, err := os.Stat(prevWorkPath)
		if err == nil && prevInfo.IsDir() {
			err = os.Rename(prevWorkPath, workPath)
			if err != nil {
				return nil, fmt.Errorf("failed to rename workspace folder from %s to %s: %w", prevWorkPath, workPath, err)
			}
		} else {
			err := os.MkdirAll(workPath, 0755)
			if err != nil {
				return nil, fmt.Errorf("failed to create missing workfolder %s: %w", ws.Workfolder, err)
			}
		}
	} else if err != nil {
		return nil, fmt.Errorf("error inspecting workfolder path %s: %w", ws.Workfolder, err)
	} else if !info.IsDir() {
		return nil, fmt.Errorf("provided workfolder path %s is an existing file, not a directory", ws.Workfolder)
	}

	w.Name = ws.Name
	w.Host = ws.Host
	w.Port = ws.Port
	w.SSL = ws.SSL
	w.Workfolder = ws.Workfolder
	w.AuthType = ws.AuthType
	w.Type = ws.Type
	w.LastAccess = time.Now()

	switch ws.AuthType {
	case AuthTypeToken:
		if err := w.SetTokenAuth(ws.Token); err != nil {
			return nil, err
		}
	case AuthTypeCredentials:
		if err := w.SetUserPassAuth(ws.Username, ws.Password); err != nil {
			return nil, err
		}
	default:
		return nil, fmt.Errorf("unsupported authentication type: %s", ws.AuthType)
	}

	if err := s.Save(); err != nil {
		return nil, fmt.Errorf("failed to commit workspace updates to disk: %w", err)
	}

	res := WorkspaceID{
		ID: w.ID,
	}

	return &res, nil
}

func (s *Settings) FetchFiles(id string) (*WorkspaceFilesAndFolders, error) {
	w, err := s.getWorkspace(id)
	if err != nil {
		return nil, err
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	if err := w.EnsureWorkolderExists(); err != nil {
		return nil, err
	}

	workPath, err := ExpandHomePath(w.Workfolder)
	if err != nil {
		return nil, err
	}

	if err := s.Save(); err != nil {
		return nil, fmt.Errorf("failed to commit workspace updates to disk: %w", err)
	}
	return ScanWorkspaceFiles(workPath)
}

func fetchScopes(conn *thingsdb.Conn) ([]Scope, error) {
	userInfo, err := conn.UserInfo()
	if err != nil {
		return nil, err
	}

	// Sort on scopes so the collection scopes are ordered
	slices.SortFunc(userInfo.Access, func(a, b thingsdb.Privilege) int {
		return cmp.Compare(a.Scope, b.Scope)
	})

	scopes := make([]Scope, 0, 1)
	for _, item := range userInfo.Access {
		// Filter out @node as we know we have not enough access anyway
		if item.Scope != "@node" {
			var requireCommit bool
			_ = conn.QueryInto(item.Scope, "history_enabled();", nil, &requireCommit)
			scopes = append(scopes, Scope{
				Name:          item.Scope,
				RequireCommit: requireCommit,
			})
		}
	}

	return scopes, nil
}

func (s *Settings) FetchScopes(id string, wsConn *websocket.Conn) ([]Scope, error) {
	w, err := s.getWorkspace(id)
	if err != nil {
		return nil, err
	}

	w.mu.Lock()
	defer w.mu.Unlock()

	conn, err := s.getConn(w, wsConn)
	if err != nil {
		return nil, err
	}
	res, err := conn.QueryRaw("/n", `{
		nodes_info: nodes_info(),
		user_info: user_info(),
		require_commit: is_int(node_info().load().get('commit_history')),
	};`, nil)
	if err != nil {
		return fetchScopes(conn)
	}
	var data UserInfoAndNodesInfo
	if err := msgpack.Unmarshal(res, &data); err != nil {
		return nil, err
	}

	// Sort on scopes so the collection scopes are ordered
	slices.SortFunc(data.UserInfo.Access, func(a, b UserInfoAccess) int {
		return cmp.Compare(a.Scope, b.Scope)
	})

	hasTiScope := 0

	// Node:0..X + other scopes
	scopes := make([]Scope, 0, len(data.NodesInfo)+len(data.UserInfo.Access)-1)
	for _, item := range data.UserInfo.Access {
		if strings.HasPrefix(item.Scope, "@thingsdb") {
			scopes = append(scopes, Scope{
				Name:          item.Scope,
				RequireCommit: data.RequireCommit,
			})
			hasTiScope = 1
		}
	}
	for _, item := range data.NodesInfo {
		scopes = append(scopes, Scope{
			Name: fmt.Sprintf("@node:%d", item.NodeID),
		})
	}

	collections := make([]string, 0, len(data.UserInfo.Access)-1-hasTiScope)
	for _, item := range data.UserInfo.Access {
		if strings.HasPrefix(item.Scope, "@collection") {
			collections = append(collections, item.Scope)
		}
	}

	requireCommits := make([]bool, len(collections))
	if hasTiScope == 1 {
		vars := map[string]any{"collections": collections}
		// Replace with new history_enabled() when widely available
		res, err := conn.QueryRaw("/t", "collections.map(|scope| !is_err(try(history({first: 0, scope:,}))));", vars)
		if err == nil {
			_ = msgpack.Unmarshal(res, &requireCommits)
		}
	}

	for idx, scope := range collections {
		scopes = append(scopes, Scope{
			Name:          scope,
			RequireCommit: requireCommits[idx],
		})
	}

	return scopes, nil
}

func (s *Settings) FetchFileScopes(id string) (map[string]string, error) {
	w, err := s.getWorkspace(id)
	if err != nil {
		return nil, err
	}

	if w.FileScopes != nil {
		return w.FileScopes, nil
	}
	return map[string]string{}, nil
}

func (s *Settings) FetchRooms(id string, wsConn *websocket.Conn) ([]*Room, error) {
	w, err := s.getWorkspace(id)
	if err != nil {
		return nil, err
	}

	w.mu.Lock()
	defer w.mu.Unlock()

	conn, err := s.getConn(w, wsConn)
	if err != nil {
		return nil, err
	}

	if w.Rooms != nil {
		for _, room := range w.Rooms {
			if room.Room == nil {
				room.Join(w.ID, conn)
			}
		}
		return w.Rooms, nil
	}
	return []*Room{}, nil
}

func (s *Settings) UpdateFileScope(u *UpdateFileScope) error {
	w, err := s.getWorkspace(u.ID)
	if err != nil {
		return err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if w.FileScopes == nil {
		w.FileScopes = map[string]string{}
	}
	w.FileScopes[u.Filename] = u.Scope
	return s.Save()
}

func (s *Settings) UpdateFileContent(u *UpdateFileContent) error {
	w, err := s.getWorkspace(u.ID)
	if err != nil {
		return err
	}
	workPath, err := ExpandHomePath(w.Workfolder)
	if err != nil {
		return err
	}
	fullPath := filepath.Join(workPath, u.Filename)
	go func(targetPath string, content string) {
		dir := filepath.Dir(targetPath)
		if err := os.MkdirAll(dir, 0755); err != nil {
			log.Printf("[E] Failed to create directories for path %s: %v", dir, err)
			return
		}
		// 0644 :: (owner read/write, group/others read).
		if err := os.WriteFile(targetPath, []byte(content), 0644); err != nil {
			log.Printf("[E] Background auto-save failure for file %s: %v", targetPath, err)
		}
	}(fullPath, u.Content)
	return nil
}

// resolveWorkspaceSubpath cleans a relative POSIX path from the frontend and verifies
// it stays strictly inside workPath (never equal to workPath itself).
func resolveWorkspaceSubpath(workPath, rel string) (string, string, error) {
	cleanRoot := filepath.Clean(workPath)
	cleanRel := filepath.ToSlash(filepath.Clean(filepath.FromSlash(strings.TrimSpace(rel))))
	if cleanRel == "" || cleanRel == "." || cleanRel == ".." || strings.HasPrefix(cleanRel, "../") || strings.HasPrefix(cleanRel, "/") {
		return "", "", fmt.Errorf("invalid relative path: %q", rel)
	}

	fullPath := filepath.Clean(filepath.Join(cleanRoot, filepath.FromSlash(cleanRel)))
	if fullPath == cleanRoot || !strings.HasPrefix(fullPath, cleanRoot+string(os.PathSeparator)) {
		return "", "", fmt.Errorf("path escapes workspace root: %q", rel)
	}
	return fullPath, cleanRel, nil
}

func (s *Settings) CreateFile(u *CreateFile) error {
	w, err := s.getWorkspace(u.ID)
	if err != nil {
		return err
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	workPath, err := ExpandHomePath(w.Workfolder)
	if err != nil {
		return err
	}

	filePath, cleanRel, err := resolveWorkspaceSubpath(workPath, u.Filename)
	if err != nil {
		return err
	}

	if w.FileScopes != nil {
		delete(w.FileScopes, cleanRel) // just to make sure we start empty
	}

	go func(filePath string) {
		dir := filepath.Dir(filePath)
		if err := os.MkdirAll(dir, 0755); err != nil {
			log.Printf("[E] Failed to create directories for path %s: %v", dir, err)
			return
		}
		// 0644 :: (owner read/write, group/others read).
		if err := os.WriteFile(filePath, []byte(""), 0644); err != nil {
			log.Printf("[E] Background create file fault %s: %v", filePath, err)
		}
	}(filePath)
	return s.Save()
}

func (s *Settings) RenameFile(u *RenameFile) error {
	if u.Filename == u.NewFilename {
		return nil
	}
	w, err := s.getWorkspace(u.ID)
	if err != nil {
		return err
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	workPath, err := ExpandHomePath(w.Workfolder)
	if err != nil {
		return err
	}

	filePath, cleanOld, err := resolveWorkspaceSubpath(workPath, u.Filename)
	if err != nil {
		return err
	}
	fileNewPath, cleanNew, err := resolveWorkspaceSubpath(workPath, u.NewFilename)
	if err != nil {
		return err
	}
	if !strings.EqualFold(cleanOld, cleanNew) {
		if _, err := os.Stat(fileNewPath); err == nil {
			return fmt.Errorf("a file or folder named %q already exists", cleanNew)
		} else if !errors.Is(err, os.ErrNotExist) {
			return err
		}
	}

	if w.FileScopes != nil {
		if scope, found := w.FileScopes[cleanOld]; found {
			w.FileScopes[cleanNew] = scope
			delete(w.FileScopes, cleanOld)
		}
	}

	go func(workPath, oldRel, newRel, filePath, fileNewPath string) {
		if queryVarsPath, found := QueryVarsPath(workPath, oldRel); found {
			if queryVarsNewPath, found := QueryVarsPath(workPath, newRel); found {
				_ = os.MkdirAll(filepath.Dir(queryVarsNewPath), 0755)
				_ = os.Rename(queryVarsPath, queryVarsNewPath)
			}
		}
		if resultPath, found := ResultPath(workPath, oldRel); found {
			if resultNewPath, found := ResultPath(workPath, newRel); found {
				_ = os.MkdirAll(filepath.Dir(resultNewPath), 0755)
				_ = os.Rename(resultPath, resultNewPath)
			}
		}
		if err := os.MkdirAll(filepath.Dir(fileNewPath), 0755); err != nil {
			log.Printf("[E] Failed to create target directory for %s: %v", fileNewPath, err)
			return
		}
		if err := os.Rename(filePath, fileNewPath); err != nil {
			log.Printf("[E] Background rename file fault %s -> %s: %v", filePath, fileNewPath, err)
		}
	}(workPath, cleanOld, cleanNew, filePath, fileNewPath)
	return s.Save()
}

func (s *Settings) DeleteFile(u *DeleteFile) error {
	w, err := s.getWorkspace(u.ID)
	if err != nil {
		return err
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	workPath, err := ExpandHomePath(w.Workfolder)
	if err != nil {
		return err
	}

	filePath, cleanRel, err := resolveWorkspaceSubpath(workPath, u.Filename)
	if err != nil {
		return err
	}

	if w.FileScopes != nil {
		delete(w.FileScopes, cleanRel)
	}

	go func(workPath, rel, filePath string) {
		if queryVarsPath, found := QueryVarsPath(workPath, rel); found {
			_ = os.Remove(queryVarsPath)
		}
		if resultPath, found := ResultPath(workPath, rel); found {
			_ = os.Remove(resultPath)
		}
		if err := os.Remove(filePath); err != nil {
			log.Printf("[E] Background delete file fault %s: %v", filePath, err)
		}
	}(workPath, cleanRel, filePath)
	return s.Save()
}

func (s *Settings) CreateFolder(u *CreateFolder) error {
	w, err := s.getWorkspace(u.ID)
	if err != nil {
		return err
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	workPath, err := ExpandHomePath(w.Workfolder)
	if err != nil {
		return err
	}

	folderPath, _, err := resolveWorkspaceSubpath(workPath, u.Folder)
	if err != nil {
		return err
	}

	go func(folderPath string) {
		if err := os.MkdirAll(folderPath, 0755); err != nil {
			log.Printf("[E] Background create folder fault %s: %v", folderPath, err)
		}
	}(folderPath)
	return s.Save()
}

func (s *Settings) RenameFolder(u *RenameFolder) error {
	if u.Folder == u.NewFolder {
		return nil
	}
	w, err := s.getWorkspace(u.ID)
	if err != nil {
		return err
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	workPath, err := ExpandHomePath(w.Workfolder)
	if err != nil {
		return err
	}

	oldFolderPath, cleanOld, err := resolveWorkspaceSubpath(workPath, u.Folder)
	if err != nil {
		return err
	}
	newFolderPath, cleanNew, err := resolveWorkspaceSubpath(workPath, u.NewFolder)
	if err != nil {
		return err
	}
	if !strings.EqualFold(cleanOld, cleanNew) {
		if _, err := os.Stat(newFolderPath); err == nil {
			return fmt.Errorf("a file or folder named %q already exists", cleanNew)
		} else if !errors.Is(err, os.ErrNotExist) {
			return err
		}
	}

	oldPrefix := cleanOld + "/"
	newPrefix := cleanNew + "/"
	if strings.HasPrefix(cleanNew, oldPrefix) {
		return fmt.Errorf("cannot move folder %q into itself", cleanOld)
	}

	if w.FileScopes != nil {
		for k, scope := range w.FileScopes {
			if strings.HasPrefix(k, oldPrefix) {
				newKey := newPrefix + strings.TrimPrefix(k, oldPrefix)
				w.FileScopes[newKey] = scope
				delete(w.FileScopes, k)
			}
		}
	}

	go func(oldFolderPath, newFolderPath string) {
		if err := os.MkdirAll(filepath.Dir(newFolderPath), 0755); err != nil {
			log.Printf("[E] Failed to create parent directories for %s: %v", newFolderPath, err)
			return
		}
		if err := os.Rename(oldFolderPath, newFolderPath); err != nil {
			log.Printf("[E] Background rename folder fault %s -> %s: %v", oldFolderPath, newFolderPath, err)
		}
	}(oldFolderPath, newFolderPath)
	return s.Save()
}

func (s *Settings) DeleteFolder(u *DeleteFolder) error {
	w, err := s.getWorkspace(u.ID)
	if err != nil {
		return err
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	workPath, err := ExpandHomePath(w.Workfolder)
	if err != nil {
		return err
	}

	folderPath, cleanRel, err := resolveWorkspaceSubpath(workPath, u.Folder)
	if err != nil {
		return err
	}

	prefix := cleanRel + "/"
	if w.FileScopes != nil {
		for k := range w.FileScopes {
			if strings.HasPrefix(k, prefix) {
				delete(w.FileScopes, k)
			}
		}
	}

	go func(folderPath string) {
		if err := os.RemoveAll(folderPath); err != nil {
			log.Printf("[E] Background delete folder fault %s: %v", folderPath, err)
		}
	}(folderPath)
	return s.Save()
}

func (s *Settings) UpdateQueryVars(u *UpdateQueryVars) error {
	w, err := s.getWorkspace(u.ID)
	if err != nil {
		return err
	}
	workPath, err := ExpandHomePath(w.Workfolder)
	if err != nil {
		return err
	}
	if queryVarsPath, found := QueryVarsPath(workPath, u.Filename); found {
		go func(targetPath string, content string) {
			// 0644 :: (owner read/write, group/others read). (asume folder exists)
			if err := os.WriteFile(targetPath, []byte(content), 0644); err != nil {
				log.Printf("[E] Failed saving execution arguments %s: %v", targetPath, err)
				return
			}
		}(queryVarsPath, u.QueryVars)
	}
	return nil
}

func (s *Settings) ExecCode(c *ExecCode, wsConn *websocket.Conn) (*Result, error) {
	w, err := s.getWorkspace(c.ID)
	if err != nil {
		return nil, err
	}

	w.mu.Lock()
	defer w.mu.Unlock()

	conn, err := s.getConn(w, wsConn)
	if err != nil {
		return nil, err
	}
	res, err := conn.Query(c.Scope, c.Code, c.Vars)
	result := Result{
		Ts: time.Now(),
	}
	if err != nil {
		result.Error = err.Error()
	} else {
		sanitized, found := convertBinary(res)
		if found {
			result.Warning = "Warning: binary data was converted to base64"
		}
		result.Data = sanitized
	}

	dump, err := json.Marshal(result)
	if err != nil {
		return nil, err
	}

	if workPath, err := ExpandHomePath(w.Workfolder); err == nil {
		if resultPath, found := ResultPath(workPath, c.Filename); found {
			go func(targetPath string, content []byte) {
				// 0644 :: (owner read/write, group/others read). (asume folder exists)
				if err := os.WriteFile(resultPath, dump, 0644); err != nil {
					log.Printf("[E] Failed saving result %s: %v", targetPath, err)
					return
				}
			}(resultPath, dump)
		}
	} else {
		log.Printf("[E] Failed saving result [No workPath]: %v", err)
	}

	return &result, nil
}

func (s *Settings) RunProcedure(c *RunProcedure, wsConn *websocket.Conn) (*Result, error) {
	w, err := s.getWorkspace(c.ID)
	if err != nil {
		return nil, err
	}

	w.mu.Lock()
	defer w.mu.Unlock()

	conn, err := s.getConn(w, wsConn)
	if err != nil {
		return nil, err
	}
	res, err := conn.Run(c.Scope, c.Name, c.Args)
	result := Result{
		Ts: time.Now(),
	}
	if err != nil {
		result.Error = err.Error()
	} else {
		sanitized, found := convertBinary(res)
		if found {
			result.Warning = "Warning: binary data was converted to base64"
		}
		result.Data = sanitized
	}
	return &result, nil
}

func (s *Settings) GetNodeInfo(c *ForScope, wsConn *websocket.Conn) (*NodeInfo, error) {
	w, err := s.getWorkspace(c.ID)
	if err != nil {
		return nil, err
	}

	w.mu.Lock()
	defer w.mu.Unlock()

	conn, err := s.getConn(w, wsConn)
	if err != nil {
		return nil, err
	}

	return GetNodeInfo(conn, c.Scope)
}

func (s *Settings) GetNodeCounters(c *ForScope, wsConn *websocket.Conn) (*NodeCounters, error) {
	w, err := s.getWorkspace(c.ID)
	if err != nil {
		return nil, err
	}

	w.mu.Lock()
	defer w.mu.Unlock()

	conn, err := s.getConn(w, wsConn)
	if err != nil {
		return nil, err
	}

	return GetNodeCounters(conn, c.Scope)
}

func (s *Settings) ResetNodeCounters(c *ForScope, wsConn *websocket.Conn) error {
	w, err := s.getWorkspace(c.ID)
	if err != nil {
		return err
	}

	w.mu.Lock()
	defer w.mu.Unlock()

	conn, err := s.getConn(w, wsConn)
	if err != nil {
		return err
	}

	return ResetNodeCounters(conn, c.Scope)
}

func (s *Settings) ShutdownNode(c *ForScope, wsConn *websocket.Conn) error {
	w, err := s.getWorkspace(c.ID)
	if err != nil {
		return err
	}

	w.mu.Lock()
	defer w.mu.Unlock()

	conn, err := s.getConn(w, wsConn)
	if err != nil {
		return err
	}

	return ShutdownNode(conn, c.Scope)
}

func (s *Settings) SetNodeLogLevel(c *SetNodeLogLevel, wsConn *websocket.Conn) error {
	w, err := s.getWorkspace(c.ID)
	if err != nil {
		return err
	}

	w.mu.Lock()
	defer w.mu.Unlock()

	conn, err := s.getConn(w, wsConn)
	if err != nil {
		return err
	}

	return SetLogLevel(conn, c.Scope, c.LogLevel)
}

func (s *Settings) JoinRoom(c *JoinRoom, wsConn *websocket.Conn) (*Room, error) {
	w, err := s.getWorkspace(c.ID)
	if err != nil {
		return nil, err
	}

	w.mu.Lock()
	defer w.mu.Unlock()

	conn, err := s.getConn(w, wsConn)
	if err != nil {
		return nil, err
	}

	room := NewRoom(c.Scope, c.Name, c.Code)
	room.Join(w.ID, conn)

	w.Rooms = append(w.Rooms, room)

	s.mu.Lock()
	defer s.mu.Unlock()
	_ = s.Save()
	return room, nil
}

func (s *Settings) UpdateRoom(c *JoinRoom, wsConn *websocket.Conn) (*Room, error) {
	w, err := s.getWorkspace(c.ID)
	if err != nil {
		return nil, err
	}

	w.mu.Lock()
	defer w.mu.Unlock()

	conn, err := s.getConn(w, wsConn)
	if err != nil {
		return nil, err
	}

	for _, room := range w.Rooms {
		if room.Name == c.Name && room.Scope == c.Scope {
			if room.Room != nil {
				_ = room.Room.Leave()
				room.Room = nil
			}
			room.Id = 0
			room.ErrMsg = ""
			room.Code = c.Code
			room.Join(w.ID, conn)

			w.Rooms = append(w.Rooms, room)

			s.mu.Lock()
			defer s.mu.Unlock()
			_ = s.Save()
			return room, nil
		}
	}
	return nil, fmt.Errorf("Room %s in scope %s not found", c.Name, c.Scope)
}

func (s *Settings) LeaveRoom(c *LeaveRoom, wsConn *websocket.Conn) error {
	w, err := s.getWorkspace(c.ID)
	if err != nil {
		return err
	}

	w.mu.Lock()
	defer w.mu.Unlock()

	for idx, room := range w.Rooms {
		if room.Name == c.Name && room.Scope == c.Scope {
			if room.Room != nil {
				_ = room.Room.Leave()
			}
			w.Rooms = slices.Delete(w.Rooms, idx, idx+1)
			break
		}
	}

	s.mu.Lock()
	defer s.mu.Unlock()
	_ = s.Save()
	return nil
}

func (s *Settings) FetchTasks(c *ForScope, wsConn *websocket.Conn) ([]Task, error) {
	w, err := s.getWorkspace(c.ID)
	if err != nil {
		return nil, err
	}
	w.mu.Lock()
	defer w.mu.Unlock()
	conn, err := s.getConn(w, wsConn)
	if err != nil {
		return nil, err
	}
	return FetchTasks(conn, c.Scope)
}

func (s *Settings) FetchProcedures(c *ForScope, wsConn *websocket.Conn) ([]Procedure, error) {
	w, err := s.getWorkspace(c.ID)
	if err != nil {
		return nil, err
	}
	w.mu.Lock()
	defer w.mu.Unlock()
	conn, err := s.getConn(w, wsConn)
	if err != nil {
		return nil, err
	}
	return FetchProcedures(conn, c.Scope)
}

func (s *Settings) FetchFuncs(c *ForScope, wsConn *websocket.Conn) ([]Func, error) {
	w, err := s.getWorkspace(c.ID)
	if err != nil {
		return nil, err
	}
	w.mu.Lock()
	defer w.mu.Unlock()
	conn, err := s.getConn(w, wsConn)
	if err != nil {
		return nil, err
	}
	return FetchFuncs(conn, c.Scope)
}

func (s *Settings) FetchEnums(c *ForScope, wsConn *websocket.Conn) ([]*Enum, error) {
	w, err := s.getWorkspace(c.ID)
	if err != nil {
		return nil, err
	}
	w.mu.Lock()
	defer w.mu.Unlock()
	conn, err := s.getConn(w, wsConn)
	if err != nil {
		return nil, err
	}
	return FetchEnums(conn, c.Scope)
}

func (s *Settings) FetchTypes(c *ForScope, wsConn *websocket.Conn) ([]*Type, error) {
	w, err := s.getWorkspace(c.ID)
	if err != nil {
		return nil, err
	}
	w.mu.Lock()
	defer w.mu.Unlock()
	conn, err := s.getConn(w, wsConn)
	if err != nil {
		return nil, err
	}
	return FetchTypes(conn, c.Scope)
}

func (s *Settings) FetchBackups(c *ForScope, wsConn *websocket.Conn) ([]*Backup, error) {
	w, err := s.getWorkspace(c.ID)
	if err != nil {
		return nil, err
	}
	w.mu.Lock()
	defer w.mu.Unlock()
	conn, err := s.getConn(w, wsConn)
	if err != nil {
		return nil, err
	}
	return FetchBackups(conn, c.Scope)
}

func (s *Settings) FetchModules(c *ForScope, wsConn *websocket.Conn) ([]*Module, error) {
	w, err := s.getWorkspace(c.ID)
	if err != nil {
		return nil, err
	}
	w.mu.Lock()
	defer w.mu.Unlock()
	conn, err := s.getConn(w, wsConn)
	if err != nil {
		return nil, err
	}
	return FetchModules(conn, c.Scope)
}

func (s *Settings) FetchHistory(c *ForScope, wsConn *websocket.Conn) ([]*Commit, error) {
	w, err := s.getWorkspace(c.ID)
	if err != nil {
		return nil, err
	}
	w.mu.Lock()
	defer w.mu.Unlock()
	conn, err := s.getConn(w, wsConn)
	if err != nil {
		return nil, err
	}
	return FetchHistory(conn, c.Scope)
}

func (s *Settings) FetchCommit(c *CommitReq, wsConn *websocket.Conn) (*Commit, error) {
	w, err := s.getWorkspace(c.ID)
	if err != nil {
		return nil, err
	}
	w.mu.Lock()
	defer w.mu.Unlock()
	conn, err := s.getConn(w, wsConn)
	if err != nil {
		return nil, err
	}
	return FetchCommit(conn, c.Scope, c.CommitID)
}

func (s *Settings) FetchCollections(c *WorkspaceID, wsConn *websocket.Conn) ([]*Collection, error) {
	w, err := s.getWorkspace(c.ID)
	if err != nil {
		return nil, err
	}
	w.mu.Lock()
	defer w.mu.Unlock()
	conn, err := s.getConn(w, wsConn)
	if err != nil {
		return nil, err
	}
	return FetchCollections(conn)
}

func (s *Settings) FetchUsers(c *WorkspaceID, wsConn *websocket.Conn) ([]*User, error) {
	w, err := s.getWorkspace(c.ID)
	if err != nil {
		return nil, err
	}
	w.mu.Lock()
	defer w.mu.Unlock()
	conn, err := s.getConn(w, wsConn)
	if err != nil {
		return nil, err
	}
	return FetchUsers(conn)
}

func (s *Settings) FetchUser(c *WorkspaceID, wsConn *websocket.Conn) (*User, error) {
	w, err := s.getWorkspace(c.ID)
	if err != nil {
		return nil, err
	}
	w.mu.Lock()
	defer w.mu.Unlock()
	conn, err := s.getConn(w, wsConn)
	if err != nil {
		return nil, err
	}
	return FetchUser(conn)
}

func (s *Settings) FetchTask(c *TaskReq, wsConn *websocket.Conn) (*TaskDetail, error) {
	w, err := s.getWorkspace(c.ID)
	if err != nil {
		return nil, err
	}
	w.mu.Lock()
	defer w.mu.Unlock()
	conn, err := s.getConn(w, wsConn)
	if err != nil {
		return nil, err
	}
	return FetchTask(conn, c.Scope, c.TaskId)
}

func (s *Settings) FetchThing(c *ThingReq, wsConn *websocket.Conn) (any, error) {
	w, err := s.getWorkspace(c.ID)
	if err != nil {
		return nil, err
	}
	w.mu.Lock()
	defer w.mu.Unlock()
	conn, err := s.getConn(w, wsConn)
	if err != nil {
		return nil, err
	}
	return FetchThing(conn, c.Scope, c.ThingsID)
}

func (s *Settings) CopilotAsk(ca *CopilotAsk, wsConn *websocket.Conn) (*CopilotAnswer, error) {
	w, err := s.getWorkspace(ca.ID)
	if err != nil {
		return nil, err
	}
	if w.CopilotProfileId == nil {
		return nil, errors.New("no copilot profile selected for the current workspace")
	}
	profile, err := s.getCopilotProfile(*w.CopilotProfileId)
	if err != nil {
		return nil, err
	}

	w.mu.Lock()
	conn, err := s.getConn(w, wsConn)
	w.mu.Unlock()
	if err != nil {
		return nil, err
	}

	ctx, cancel := context.WithTimeout(context.Background(), 90*time.Second)
	defer cancel()

	answer, err := copilot.Ask(
		ctx,
		copilot.ProviderConfig{
			Name:    profile.Name,
			BaseURL: profile.BaseUrl,
			APIKey:  profile.ApiKey,
			Model:   profile.Model,
			Timeout: profile.Timeout,
		},
		&thingsdbRunner{conn: conn},
		copilot.AskRequest{
			Scope:         ca.Scope,
			Prompt:        ca.Prompt,
			EditorContent: ca.EditorContent,
			EditorError:   ca.EditorError,
			History:       ca.History,
		},
	)
	if err != nil {
		return nil, err
	}

	return &CopilotAnswer{
		Answer: answer,
	}, nil
}

func (s *Settings) StartCleanTask() {
	ticker := time.NewTicker(1 * time.Minute)
	threshold := 4 * time.Hour
	go func() {
		log.Println("ThingsCode clean up engine daemon started successfully.")
		for range ticker.C {
			s.CleanTask(threshold)
		}
	}()
}

func (s *Settings) getWorkspace(id string) (*Workspace, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	targetIndex := -1
	for i, w := range s.Workspaces {
		if w.ID == id {
			targetIndex = i
			break
		}
	}

	if targetIndex == -1 {
		return nil, fmt.Errorf("workspace with ID %s not found", id)
	}

	w := s.Workspaces[targetIndex]
	w.LastAccess = time.Now()

	return w, nil
}

func (s *Settings) getCopilotProfile(id string) (*CopilotProfile, error) {
	s.mu.RLock()
	defer s.mu.RUnlock()

	targetIndex := -1
	for i, cp := range s.Copilot.Profiles {
		if cp.ID == id {
			targetIndex = i
			break
		}
	}

	if targetIndex == -1 {
		return nil, fmt.Errorf("copilot profile with ID %s not found", id)
	}

	cp := &s.Copilot.Profiles[targetIndex]
	return cp, nil
}

var fn = "/tmp/sessions.mp"

func (s *Settings) getConn(ws *Workspace, wsConn *websocket.Conn) (*thingsdb.Conn, error) {
	if ws.conn != nil && ws.conn.IsConnected() {
		s.WM.Register(ws.ID, wsConn)
		return ws.conn, nil
	}
	var config *tls.Config
	if ws.SSL {
		config = &tls.Config{InsecureSkipVerify: false}
	}

	conn := thingsdb.NewConn(ws.Host, uint16(ws.Port), config)
	conn.ReconnectionAttempts = 1
	conn.AutoReconnect = false

	workPath, err := ExpandHomePath(ws.Workfolder)
	if err == nil {
		fn = filepath.Join(workPath, sessionsFn)
		if err := conn.SetSessionsFn(&fn); err != nil {
			log.Printf("failed to create session storage file (%s); %v (ignored)", fn, err)
		}
	}

	if err := conn.Connect(); err != nil {
		return nil, err
	}
	username, password, token, err := ws.GetCredentials()
	if err != nil {
		return nil, err
	}
	switch ws.AuthType {
	case AuthTypeToken:
		if err := conn.AuthToken(token); err != nil {
			conn.Close()
			return nil, err
		}
	case AuthTypeCredentials:
		if err := conn.AuthPassword(username, password); err != nil {
			conn.Close()
			return nil, err
		}
	default:
		conn.Close()
		return nil, fmt.Errorf("unsupported authentication type: %s", ws.AuthType)
	}
	ws.conn = conn

	s.registerNodeHandlers(ws.ID, conn)
	s.WM.Register(ws.ID, wsConn)

	// Re-join rooms
	for _, room := range ws.Rooms {
		if room.Room != nil {
			room.Join(ws.ID, conn)
		}
	}

	if nodeInfo, err := GetNodeInfo(conn, "/n"); err == nil {
		ns := thingsdb.NodeStatus{
			Id:     uint32(nodeInfo.NodeID),
			Status: nodeInfo.Status,
		}
		conn.OnNodeStatus(&ns)
	} else {
		log.Printf("Got error: %v", err)
	}

	return ws.conn, nil
}

func (s *Settings) registerNodeHandlers(workspaceID string, conn *thingsdb.Conn) {
	conn.OnNodeStatus = func(ns *thingsdb.NodeStatus) {
		wsConns := s.WM.GetConnections(workspaceID)
		pkg := WSPackage{
			Type:    "ON_NODE_STATUS",
			Payload: ns,
		}
		for _, wsConn := range wsConns {
			_ = wsConn.WriteJSON(&pkg)
		}
	}
	conn.OnWarning = func(we *thingsdb.WarnEvent) {
		wsConns := s.WM.GetConnections(workspaceID)
		pkg := WSPackage{
			Type:    "ON_WARNING",
			Payload: we,
		}
		for _, wsConn := range wsConns {
			_ = wsConn.WriteJSON(&pkg)
		}
	}
	conn.OnSession = func(se *thingsdb.OnSession) {
		wsConns := s.WM.GetConnections(workspaceID)
		pkg := WSPackage{
			Type:    "ON_SESSION",
			Payload: se,
		}
		for _, wsConn := range wsConns {
			_ = wsConn.WriteJSON(&pkg)
		}
	}
}

func loadOrCreateSettings(filename string) (*Settings, error) {
	cfg := &Settings{
		FilePath: filename,
		WM:       NewWorkspaceManager(),
		Copilot:  CopilotType{Profiles: []CopilotProfile{}},
	}

	data, err := os.ReadFile(filename)
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			log.Printf("'%s' not found. Creating new settings file...\n", filename)
			workspace := Workspace{
				Name:       "Default ThingsDB on localhost",
				Host:       "localhost",
				Port:       9200,
				SSL:        false,
				AuthType:   AuthTypeCredentials,
				LastAccess: time.Now(),
				Type:       "development",
			}
			workspace.GenerateID()

			err := workspace.SetUserPassAuth("admin", "pass")
			if err != nil {
				return cfg, err
			}

			cfg.Workspaces = []*Workspace{&workspace}
			err = cfg.Save()
			return cfg, err
		}

		// If a different file error (e.g., permission denied), bubble it up
		return cfg, fmt.Errorf("error reading configuration file (%s): %w", filename, err)
	}

	// If the file exists, parse the raw bytes
	if err := json.Unmarshal(data, cfg); err != nil {
		return cfg, fmt.Errorf("invalid JSON syntax (%s): %w", filename, err)
	}

	return cfg, nil
}

func (s *Settings) CleanTask(threshold time.Duration) {
	s.mu.Lock()
	defer s.mu.Unlock()

	now := time.Now()

	var activeWorkspaces []*Workspace
	var directoriesToWipe []string

	for _, w := range s.Workspaces {
		if w.IsTmp && now.Sub(w.LastAccess) > threshold {
			log.Printf("[CleanTask] Purging expired session: %s (ID: %s)", w.Name, w.ID)
			if w.Workfolder != "" {
				directoriesToWipe = append(directoriesToWipe, w.Workfolder)
			}
			if w.IsQuickConnect {
				w.LockCloseConn()
				continue // cleanup quick connect sessions
			}
		}
		activeWorkspaces = append(activeWorkspaces, w)
	}

	if len(s.Workspaces) != len(activeWorkspaces) {
		s.Workspaces = activeWorkspaces
		_ = s.Save()
	}

	if len(directoriesToWipe) > 0 {
		go func(paths []string) {
			for _, path := range paths {
				if err := os.RemoveAll(path); err != nil {
					log.Printf("[CleanTask Warning] Failed to wipe temporary storage path %s: %v", path, err)
				}
			}
		}(directoriesToWipe)
	}
}

func (s *Settings) AddCopilotProfile(cp *CopilotProfile) (*CopilotProfile, error) {
	s.mu.Lock()
	defer s.mu.Unlock()

	cp.GenerateID()
	s.Copilot.Profiles = append(s.Copilot.Profiles, *cp)

	if cp.Timeout <= 0 {
		cp.Timeout = 60
	}

	if err := s.Save(); err != nil {
		return nil, fmt.Errorf("failed to commit copilot profile updates to disk: %w", err)
	}
	return cp, nil
}

func (s *Settings) UpdateCopilotProfile(cp *CopilotProfile) (*CopilotProfile, error) {
	p, err := s.getCopilotProfile(cp.ID)
	if err != nil {
		return nil, err
	}

	s.mu.Lock()
	defer s.mu.Unlock()

	if cp.Timeout <= 0 {
		cp.Timeout = 60
	}

	p.ApiKey = cp.ApiKey
	p.BaseUrl = cp.BaseUrl
	p.Model = cp.Model
	p.Name = cp.Name
	p.Timeout = cp.Timeout

	if err := s.Save(); err != nil {
		return nil, fmt.Errorf("failed to commit copilot profile updates to disk: %w", err)
	}
	return cp, nil
}

func (s *Settings) FetchLensGroups(id string) ([]DataLensGroup, error) {
	w, err := s.getWorkspace(id)
	if err != nil {
		return nil, err
	}
	if w.LensGroups == nil {
		return []DataLensGroup{}, nil
	}
	return w.LensGroups, nil
}

func (s *Settings) SaveLensGroup(id string, group *DataLensGroup) (*DataLensGroup, error) {
	w, err := s.getWorkspace(id)
	if err != nil {
		return nil, err
	}
	s.mu.Lock()
	defer s.mu.Unlock()

	if w.LensGroups == nil {
		w.LensGroups = []DataLensGroup{
			*group,
		}
	} else {
		found := false
		for i := range w.LensGroups {
			if w.LensGroups[i].ID == group.ID {
				w.LensGroups[i].Lenses = group.Lenses
				w.LensGroups[i].Name = group.Name
				w.LensGroups[i].Scope = group.Scope
				found = true
				break
			}
		}
		if !found {
			w.LensGroups = append(w.LensGroups, *group)
		}
	}

	if err := s.Save(); err != nil {
		return nil, fmt.Errorf("failed to commit lens group to disk: %w", err)
	}
	return group, nil
}

func (s *Settings) DeleteLensGroup(id string, groupId string) error {
	w, err := s.getWorkspace(id)
	if err != nil {
		return err
	}
	s.mu.Lock()
	defer s.mu.Unlock()

	for idx, lensGroup := range w.LensGroups {
		if lensGroup.ID == groupId {
			w.LensGroups = slices.Delete(w.LensGroups, idx, idx+1)
			break
		}
	}
	return s.Save()
}

func (s *Settings) GitStatus(u *WorkspaceID) (GitStatus, error) {
	w, err := s.getWorkspace(u.ID)
	if err != nil {
		return GitStatus{}, err
	}
	workPath, err := ExpandHomePath(w.Workfolder)
	if err != nil {
		return GitStatus{}, err
	}
	return GetGitStatus(workPath)
}

func (s *Settings) GitInit(u *GitRemoteReq) (GitStatus, error) {
	w, err := s.getWorkspace(u.ID)
	if err != nil {
		return GitStatus{}, err
	}
	workPath, err := ExpandHomePath(w.Workfolder)
	if err != nil {
		return GitStatus{}, err
	}

	if _, err := runGit(workPath, "init", "-b", "main"); err != nil {
		return GitStatus{}, err
	}

	remoteURL := strings.TrimSpace(u.RemoteURL)
	if remoteURL != "" {
		_, _ = runGit(workPath, "remote", "remove", "origin")
		if _, err := runGit(workPath, "remote", "add", "origin", remoteURL); err != nil {
			return GitStatus{}, err
		}

		// Match the remote's default branch (e.g. main, master, develop)
		if defaultBranch := detectRemoteDefaultBranch(workPath); defaultBranch != "" {
			if _, err := runGit(workPath, "fetch", "origin", defaultBranch); err != nil {
				return GitStatus{}, err
			}
			// Checks out the remote branch and sets upstream tracking automatically
			if _, err := runGit(workPath, "checkout", "-B", defaultBranch, "--track", "origin/"+defaultBranch); err != nil {
				return GitStatus{}, err
			}
		} else {
			// Remote exists but is empty (no commits yet)
			_ = ensureGitIgnore(workPath)
			_ = ensureStarterFile(workPath)
		}
	} else {
		_ = ensureGitIgnore(workPath)
		_ = ensureStarterFile(workPath)
	}

	return GetGitStatus(workPath)
}

func (s *Settings) GitCommit(u *GitCommitReq) (GitStatus, error) {
	w, err := s.getWorkspace(u.ID)
	if err != nil {
		return GitStatus{}, err
	}
	workPath, err := ExpandHomePath(w.Workfolder)
	if err != nil {
		return GitStatus{}, err
	}

	msg := strings.TrimSpace(u.Message)
	if msg == "" {
		return GitStatus{}, fmt.Errorf("commit message cannot be empty")
	}

	_ = ensureGitIgnore(workPath)

	if len(u.Files) > 0 {
		// Unstage anything previously staged so only the checked files are committed
		_, _ = runGit(workPath, "reset", "HEAD")

		args := append([]string{"add", "-A", "--"}, u.Files...)
		if _, err := runGit(workPath, args...); err != nil {
			return GitStatus{}, err
		}
	} else {
		return GitStatus{}, fmt.Errorf("no files selected to commit")
	}

	if _, err := runGit(workPath, "commit", "-m", msg); err != nil {
		return GitStatus{}, err
	}

	return GetGitStatus(workPath)
}

func (s *Settings) GitPull(u *WorkspaceID) (GitStatus, error) {
	w, err := s.getWorkspace(u.ID)
	if err != nil {
		return GitStatus{}, err
	}
	workPath, err := ExpandHomePath(w.Workfolder)
	if err != nil {
		return GitStatus{}, err
	}

	// Check if current branch has an upstream tracking branch
	if _, err := runGit(workPath, "rev-parse", "--abbrev-ref", "@{u}"); err != nil {
		branch, bErr := runGit(workPath, "branch", "--show-current")
		if bErr != nil || branch == "" {
			return GitStatus{}, fmt.Errorf("cannot determine current branch to pull")
		}
		if _, err := runGit(workPath, "pull", "origin", branch); err != nil {
			return GitStatus{}, err
		}
		return GetGitStatus(workPath)
	}

	if _, err := runGit(workPath, "pull"); err != nil {
		return GitStatus{}, err
	}
	return GetGitStatus(workPath)
}

func (s *Settings) GitPush(u *WorkspaceID) (GitStatus, error) {
	w, err := s.getWorkspace(u.ID)
	if err != nil {
		return GitStatus{}, err
	}
	workPath, err := ExpandHomePath(w.Workfolder)
	if err != nil {
		return GitStatus{}, err
	}

	// Check if current branch has an upstream tracking branch
	if _, err := runGit(workPath, "rev-parse", "--abbrev-ref", "@{u}"); err != nil {
		branch, bErr := runGit(workPath, "branch", "--show-current")
		if bErr != nil || branch == "" {
			return GitStatus{}, fmt.Errorf("cannot determine current branch to set upstream")
		}
		if _, err := runGit(workPath, "push", "-u", "origin", branch); err != nil {
			return GitStatus{}, err
		}
		return GetGitStatus(workPath)
	}

	if _, err := runGit(workPath, "push"); err != nil {
		return GitStatus{}, err
	}
	return GetGitStatus(workPath)
}

func (s *Settings) GitCheckout(u *GitCheckoutReq) (GitStatus, error) {
	w, err := s.getWorkspace(u.ID)
	if err != nil {
		return GitStatus{}, err
	}
	workPath, err := ExpandHomePath(w.Workfolder)
	if err != nil {
		return GitStatus{}, err
	}

	branch := strings.TrimSpace(u.Branch)
	if branch == "" {
		return GitStatus{}, fmt.Errorf("branch name cannot be empty")
	}

	if u.Create {
		if _, err := runGit(workPath, "checkout", "-b", branch); err != nil {
			return GitStatus{}, err
		}
	} else {
		if _, err := runGit(workPath, "checkout", branch); err != nil {
			return GitStatus{}, err
		}
	}
	return GetGitStatus(workPath)
}

func (s *Settings) GitSetRemote(u *GitRemoteReq) (GitStatus, error) {
	w, err := s.getWorkspace(u.ID)
	if err != nil {
		return GitStatus{}, err
	}
	workPath, err := ExpandHomePath(w.Workfolder)
	if err != nil {
		return GitStatus{}, err
	}

	remoteURL := strings.TrimSpace(u.RemoteURL)
	_, _ = runGit(workPath, "remote", "remove", "origin")
	if remoteURL != "" {
		if _, err := runGit(workPath, "remote", "add", "origin", remoteURL); err != nil {
			return GitStatus{}, err
		}
	}

	return GetGitStatus(workPath)
}

func (s *Settings) FetchLint(id string) (*Lint, error) {
	w, err := s.getWorkspace(id)
	if err != nil {
		return nil, err
	}
	return &w.Lint, nil
}

func (s *Settings) UpdateLint(id string, enabled bool, live bool) error {
	w, err := s.getWorkspace(id)
	if err != nil {
		return err
	}
	s.mu.Lock()
	defer s.mu.Unlock()

	w.Lint.Enabled = enabled
	w.Lint.Live = live
	return s.Save()
}

func (s *Settings) ClearSession(req *ClearSessionReq, wsConn *websocket.Conn) error {
	w, err := s.getWorkspace(req.ID)
	if err != nil {
		return err
	}

	w.mu.Lock()
	conn, err := s.getConn(w, wsConn)
	w.mu.Unlock()
	if err != nil {
		return err
	}

	return conn.ClearSession(req.Scope)
}
