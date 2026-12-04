package app

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
)

// Key will be generated once and stored in user profile
var theSecretKey []byte

func (a *AuthType) UnmarshalJSON(b []byte) error {
	var s string
	if err := json.Unmarshal(b, &s); err != nil {
		return err
	}
	t := AuthType(s)

	switch t {
	case AuthTypeCredentials, AuthTypeToken:
		*a = t
		return nil
	default:
		return fmt.Errorf("invalid authType %q: must be 'credentials' or 'token'", s)
	}
}

func (w *Workspace) GenerateID() {
	bytes := make([]byte, 4)
	if _, err := rand.Read(bytes); err == nil {
		w.ID = hex.EncodeToString(bytes)
	}
}

// SetUserPassAuth encrypts credentials block
func (w *Workspace) SetUserPassAuth(username, password string) error {
	secretKey, err := getOrCreateSecretKey()
	if err != nil {
		return err
	}

	encUsername, err := encrypt(username, secretKey)
	if err != nil {
		return err
	}
	encPassword, err := encrypt(password, secretKey)
	if err != nil {
		return err
	}

	w.Username = encUsername
	w.Password = encPassword
	w.Token = ""

	return nil
}

// SetTokenAuth encrypts token block
func (w *Workspace) SetTokenAuth(token string) error {
	secretKey, err := getOrCreateSecretKey()
	if err != nil {
		return err
	}

	encToken, err := encrypt(token, secretKey)
	if err != nil {
		return err
	}

	w.Username = ""
	w.Password = ""
	w.Token = encToken

	return nil
}

// GetCredentials for connect to ThingsDB
func (w *Workspace) GetCredentials() (username, password, token string, err error) {
	secretKey, err := getOrCreateSecretKey()
	if err != nil {
		return
	}

	username, err = decrypt(w.Username, secretKey)
	if err != nil {
		return
	}
	password, err = decrypt(w.Password, secretKey)
	if err != nil {
		return
	}
	token, err = decrypt(w.Token, secretKey)
	return
}

func (w *Workspace) EnsureWorkolder() error {
	if w.Workfolder != "" {
		return nil
	}
	tempDir := fmt.Sprintf("ticode-%s", w.ID)
	absTempDir, err := os.MkdirTemp("", tempDir)
	if err != nil {
		return fmt.Errorf("failed to create temporary directory: %w", err)
	}

	w.Workfolder = absTempDir
	return nil
}

func (w *Workspace) EncryptAuth() error {
	switch w.AuthType {
	case AuthTypeToken:
		if err := w.SetTokenAuth(w.Token); err != nil {
			return err
		}
	case AuthTypeCredentials:
		if err := w.SetUserPassAuth(w.Username, w.Password); err != nil {
			return err
		}
	default:
		return fmt.Errorf("unsupported authentication type: %s", w.AuthType)
	}
	return nil
}

func (w *Workspace) EnsureWorkolderExists() error {
	if err := w.EnsureWorkolder(); err != nil {
		return err
	}

	workPath, err := ExpandHomePath(w.Workfolder)
	if err != nil {
		return err
	}

	info, err := os.Stat(workPath)
	if os.IsNotExist(err) {
		err := os.MkdirAll(workPath, 0755)
		if err != nil {
			return fmt.Errorf("failed to create workfolder %s: %w", w.Workfolder, err)
		}
		defaultFilePath := filepath.Join(workPath, "Untitled-0.ti")
		defaultContent := []byte("// ThingsCode IDE Engine\n\"Hello World\";\n")
		err = os.WriteFile(defaultFilePath, defaultContent, 0644)
		if err != nil {
			return fmt.Errorf("failed to create default file %s: %w", defaultFilePath, err)
		}
	} else if err != nil {
		return fmt.Errorf("error inspecting workfolder path %s: %w", w.Workfolder, err)
	} else if !info.IsDir() {
		return fmt.Errorf("provided workfolder path %s is an existing file, not a directory", w.Workfolder)
	}

	return nil
}

func (w *Workspace) LockCloseConn() {
	w.mu.Lock()
	defer w.mu.Unlock()
	if w.conn != nil && w.conn.IsConnected() {
		w.conn.Close()
		w.conn = nil
	}
	for _, room := range w.Rooms {
		if room.Room != nil {
			_ = room.Room.Leave()
			room.Room = nil
		}
	}
}
