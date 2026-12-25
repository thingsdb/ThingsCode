package app

import (
	"crypto/sha256"
	"encoding/hex"
	"os"
	"path/filepath"
	"strings"

	"github.com/thingsdb/ThingsLint/schema"
	"github.com/vmihailenco/msgpack/v5"
)

const lintCacheDirName = ".ticode-lint-cache"

type LintCacheEntry struct {
	BuiltinsVersion string             `msgpack:"builtins_version,omitempty"`
	Ifaces          *schema.Interfaces `msgpack:"ifaces,omitempty"`
	Sources         []schema.Source    `msgpack:"sources,omitempty"`
}

func lintCacheFile(workPath, scope string) string {
	safeScope := strings.NewReplacer(
		"/", "_",
		"\\", "_",
		":", "_",
		"@", "",
		" ", "_",
	).Replace(scope)
	if safeScope == "" {
		safeScope = "default"
	}
	sum := sha256.Sum256([]byte(scope))
	shortHash := hex.EncodeToString(sum[:4])
	return filepath.Join(workPath, lintCacheDirName, safeScope+"-"+shortHash+".mp")
}

func loadLintCache(workPath, scope string) (*LintCacheEntry, bool) {
	if workPath == "" {
		return nil, false
	}
	data, err := os.ReadFile(lintCacheFile(workPath, scope))
	if err != nil {
		return nil, false
	}
	var entry LintCacheEntry
	if err := msgpack.Unmarshal(data, &entry); err != nil {
		return nil, false
	}
	return &entry, true
}

func saveLintCache(workPath, scope string, entry *LintCacheEntry) error {
	if workPath == "" || entry == nil {
		return nil
	}
	if err := ensureGitIgnore(workPath); err != nil {
		return err
	}
	dir := filepath.Join(workPath, lintCacheDirName)
	if err := os.MkdirAll(dir, 0755); err != nil {
		return err
	}
	data, err := msgpack.Marshal(entry)
	if err != nil {
		return err
	}
	return os.WriteFile(lintCacheFile(workPath, scope), data, 0644)
}
