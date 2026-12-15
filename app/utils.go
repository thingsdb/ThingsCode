package app

import (
	"bytes"
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"log"
	"net/http"
	"os"
	"os/exec"
	"os/user"
	"path/filepath"
	"reflect"
	"runtime"
	"slices"
	"strings"
)

// ExpandHomePath takes a directory string and converts any leading "~" into the absolute system home path.
func ExpandHomePath(path string) (string, error) {
	if !strings.HasPrefix(path, "~") {
		return path, nil
	}

	usr, err := user.Current()
	if err != nil {
		return "", fmt.Errorf("unable to determine system home user: %w", err)
	}

	homeDir := usr.HomeDir
	if path == "~" {
		return homeDir, nil
	}

	if strings.HasPrefix(path, "~/") {
		return strings.Replace(path, "~", homeDir, 1), nil
	}

	return "", fmt.Errorf("malformed path layout: path must be '~' or start with '~/ or not start with ~ at all'")
}

func convertBinary(v any) (any, bool) {
	var binaryFound bool

	switch val := v.(type) {
	case []byte:
		return base64.StdEncoding.EncodeToString(val), true

	case map[string]any:
		newMap := make(map[string]any)
		for k, item := range val {
			convertedItem, foundBinary := convertBinary(item)
			newMap[k] = convertedItem
			if foundBinary {
				binaryFound = true
			}
		}
		return newMap, binaryFound

	case []any:
		newSlice := make([]any, len(val))
		for i, item := range val {
			convertedItem, foundBinary := convertBinary(item)
			newSlice[i] = convertedItem
			if foundBinary {
				binaryFound = true
			}
		}
		return newSlice, binaryFound
	default:
		return v, false
	}
}

func QueryVarsPath(rootPath string, filename string) (string, bool) {
	if plainName, found := strings.CutSuffix(filename, ".ti"); found {
		dir := filepath.Dir(plainName)
		base := filepath.Base(plainName)
		queryVarsName := fmt.Sprintf(".ticode-%s-query-vars.json", base)
		return filepath.Join(rootPath, filepath.FromSlash(dir), queryVarsName), true
	}
	return filename, false
}

func ResultPath(rootPath string, filename string) (string, bool) {
	if plainName, found := strings.CutSuffix(filename, ".ti"); found {
		dir := filepath.Dir(plainName)
		base := filepath.Base(plainName)
		resultName := fmt.Sprintf(".ticode-%s-result.json", base)
		return filepath.Join(rootPath, filepath.FromSlash(dir), resultName), true
	}
	return filename, false
}

func isBinary(path string) (bool, error) {
	file, err := os.Open(path)
	if err != nil {
		return false, err
	}
	defer func() {
		_ = file.Close()
	}()

	buffer := make([]byte, 512)
	n, err := file.Read(buffer)
	if err != nil && err != io.EOF {
		return false, err
	}

	sniffBuffer := buffer[:n]

	contentType := http.DetectContentType(sniffBuffer)
	if !strings.HasPrefix(contentType, "text/") && !strings.Contains(contentType, "javascript") && !strings.Contains(contentType, "json") {
		if contentType == "application/octet-stream" {
			if slices.Contains(sniffBuffer, 0x00) {
				return true, nil
			}
		} else {
			return true, nil
		}
	}
	return false, nil
}

func ScanWorkspaceFiles(rootFolder string) (*WorkspaceFilesAndFolders, error) {
	res := WorkspaceFilesAndFolders{
		Files:   make([]ProjectFile, 0),
		Folders: make([]string, 0),
	}

	rootFolder = filepath.Clean(rootFolder)

	err := filepath.WalkDir(rootFolder, func(path string, d fs.DirEntry, err error) error {
		if err != nil {
			return nil
		}
		if path == rootFolder {
			return nil
		}

		// Skip hidden files and directories (e.g. .ticode metadata folder, .git)
		if strings.HasPrefix(d.Name(), ".") {
			if d.IsDir() {
				return filepath.SkipDir
			}
			return nil
		}

		relPath, err := filepath.Rel(rootFolder, path)
		if err != nil {
			return nil
		}
		relPath = filepath.ToSlash(relPath)

		if d.IsDir() {
			res.Folders = append(res.Folders, relPath)
			return nil
		}

		binary, err := isBinary(path)
		if err != nil || binary {
			return nil
		}

		contentBytes, err := os.ReadFile(path)
		if err != nil {
			return nil
		}

		projectFile := ProjectFile{
			Filename: relPath,
			Content:  string(contentBytes),
		}

		if resultPath, found := ResultPath(rootFolder, relPath); found {
			if resultBin, err := os.ReadFile(resultPath); err == nil && len(resultBin) > 0 {
				var result Result
				if err := json.Unmarshal(resultBin, &result); err == nil {
					projectFile.Result = &result
				}
			}
		}

		if queryVarsPath, found := QueryVarsPath(rootFolder, relPath); found {
			if queryVarsBin, err := os.ReadFile(queryVarsPath); err == nil && len(queryVarsBin) > 0 {
				projectFile.QueryVars = string(queryVarsBin)
			}
		}

		res.Files = append(res.Files, projectFile)
		return nil
	})

	return &res, err
}

// UnmarshalSafeNumbers differ int and float for unpacking any
func UnmarshalSafeNumbers(data []byte, v any) error {
	decoder := json.NewDecoder(bytes.NewReader(data))
	decoder.UseNumber()

	if err := decoder.Decode(v); err != nil {
		return fmt.Errorf("json decode failed: %w", err)
	}

	fixNumericTypes(reflect.ValueOf(v))
	return nil
}

func parseLosslessNumber(jn json.Number) any {
	s := jn.String()
	if strings.ContainsAny(s, ".eE") {
		if f, err := jn.Float64(); err == nil {
			return f
		}
	} else if i, err := jn.Int64(); err == nil {
		return i
	}
	return s
}

func fixNumericTypes(v reflect.Value) {
	if !v.IsValid() {
		return
	}
	switch v.Kind() {
	case reflect.Pointer, reflect.Interface:
		if v.IsNil() {
			return
		}
		elem := v.Elem()
		if jn, ok := elem.Interface().(json.Number); ok {
			v.Set(reflect.ValueOf(parseLosslessNumber(jn)))
			return
		}
		fixNumericTypes(elem)
	case reflect.Struct:
		for i := 0; i < v.NumField(); i++ {
			fixNumericTypes(v.Field(i))
		}
	case reflect.Map:
		iter := v.MapRange()
		for iter.Next() {
			val := iter.Value()
			if val.Kind() == reflect.Interface && !val.IsNil() {
				if jn, ok := val.Elem().Interface().(json.Number); ok {
					v.SetMapIndex(iter.Key(), reflect.ValueOf(parseLosslessNumber(jn)))
					continue
				}
			}
			fixNumericTypes(val)
		}
	case reflect.Slice, reflect.Array:
		for i := 0; i < v.Len(); i++ {
			fixNumericTypes(v.Index(i))
		}
	}
}

func CategorizeType(val any) string {
	if val == nil {
		return "nil"
	}

	t := reflect.TypeOf(val)
	switch t.Kind() {

	case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64, reflect.Uint, reflect.Uint8, reflect.Uint16, reflect.Uint32, reflect.Uint64:
		return "int"

	case reflect.Float32, reflect.Float64:
		return "float"

	case reflect.String:
		return "str"

	case reflect.Slice, reflect.Array:
		if t.Elem().Kind() == reflect.Uint8 {
			return "bytes"
		}
		return "unknown"

	case reflect.Map:
		return "thing"

	default:
		return "unknown"
	}
}

// OpenUrl opens the default browser and URL
// //https://stackoverflow.com/questions/39320371/how-start-web-server-to-open-page-in-browser-in-golang
func OpenUrl(url string) error {
	var cmd string
	var args []string

	switch runtime.GOOS {
	case "windows":
		cmd = "cmd"
		args = []string{"/c", "start"}
	case "darwin":
		cmd = "open"
	default: // "linux", "freebsd", "openbsd", "netbsd"
		cmd = "xdg-open"
	}
	args = append(args, url)
	return exec.Command(cmd, args...).Run()
}

// Helper to encrypt plain text into a Base64 encrypted string
func encrypt(plainText string, key []byte) (string, error) {
	if plainText == "" {
		return "", nil
	}

	block, err := aes.NewCipher(key)
	if err != nil {
		return "", err
	}

	aesGCM, err := cipher.NewGCM(block)
	if err != nil {
		return "", err
	}

	// Create a unique random nonce (initialization vector) for this specific encryption run
	nonce := make([]byte, aesGCM.NonceSize())
	if _, err = io.ReadFull(rand.Reader, nonce); err != nil {
		return "", err
	}

	// Seal encrypts and authenticates the text
	ciphertext := aesGCM.Seal(nonce, nonce, []byte(plainText), nil)

	// Convert to Base64 so it can safely live inside a text JSON file
	return base64.StdEncoding.EncodeToString(ciphertext), nil
}

// Helper to decrypt a Base64 encrypted string back to plain text
func decrypt(cryptoText string, key []byte) (string, error) {
	if cryptoText == "" {
		return "", nil
	}

	ciphertext, err := base64.StdEncoding.DecodeString(cryptoText)
	if err != nil {
		return "", err
	}

	block, err := aes.NewCipher(key)
	if err != nil {
		return "", err
	}

	aesGCM, err := cipher.NewGCM(block)
	if err != nil {
		return "", err
	}

	nonceSize := aesGCM.NonceSize()
	if len(ciphertext) < nonceSize {
		return "", errors.New("ciphertext too short")
	}

	// Split out the nonce and the actual encrypted payload data split point
	nonce, actualCiphertext := ciphertext[:nonceSize], ciphertext[nonceSize:]

	plainTextBytes, err := aesGCM.Open(nil, nonce, actualCiphertext, nil)
	if err != nil {
		return "", fmt.Errorf("decryption failed (bad key or corrupted data): %w", err)
	}

	return string(plainTextBytes), nil
}

// Helper to get a secret key
func getOrCreateSecretKey() ([]byte, error) {
	if theSecretKey != nil {
		return theSecretKey, nil
	}

	homeDir, err := os.UserHomeDir()
	if err != nil {
		return nil, fmt.Errorf("could not find home directory: %w", err)
	}

	keyPath := filepath.Join(homeDir, ".thingscode-key")

	key, err := os.ReadFile(keyPath)
	if err == nil {
		if len(key) != 32 {
			return nil, fmt.Errorf("stored key is invalid size (got %d bytes, want 32)", len(key))
		}
		theSecretKey = key
		return key, nil
	}

	if errors.Is(err, os.ErrNotExist) {
		log.Println("No encryption key found. Generating a unique secret key...")

		newKey := make([]byte, 32)
		if _, err := rand.Read(newKey); err != nil {
			return nil, fmt.Errorf("failed to generate secure random bytes: %w", err)
		}

		// 0600 means: Owner can read/write. Group and World have 0 access (---)
		if err := os.WriteFile(keyPath, newKey, 0600); err != nil {
			return nil, fmt.Errorf("failed to write secure key file: %w", err)
		}

		if err := os.Chmod(keyPath, 0600); err != nil {
			return nil, fmt.Errorf("failed to strictly enforce 0600 permissions: %w", err)
		}

		theSecretKey = newKey
		return newKey, nil
	}

	// Any other unexpected file OS system errors
	return nil, err
}
