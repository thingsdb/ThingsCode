package app

import (
	"bytes"
	"context"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"
)

type GitFileStatus struct {
	Path   string `json:"path"`   // POSIX relative path, e.g. "queries/users.ti"
	Status string `json:"status"` // "M", "A", "D", "??", "R", etc.
}

type GitStatus struct {
	IsRepo     bool            `json:"isRepo"`
	Branch     string          `json:"branch"`
	Branches   []string        `json:"branches"`
	RemoteURL  string          `json:"remoteUrl"`
	Ahead      int             `json:"ahead"`
	Behind     int             `json:"behind"`
	Files      []GitFileStatus `json:"files"`
	HasChanges bool            `json:"hasChanges"`
}

func runGit(workPath string, args ...string) (string, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	cmd := exec.CommandContext(ctx, "git", args...)
	cmd.Dir = workPath

	var stdout, stderr bytes.Buffer
	cmd.Stdout = &stdout
	cmd.Stderr = &stderr

	if err := cmd.Run(); err != nil {
		msg := strings.TrimSpace(stderr.String())
		if msg == "" {
			msg = err.Error()
		}
		return "", fmt.Errorf("git %s failed: %s", strings.Join(args, " "), msg)
	}
	return strings.TrimSpace(stdout.String()), nil
}

// ensureGitIgnore ensures .ticode result sidecars (and optionally query vars) are ignored.
func ensureGitIgnore(workPath string) error {
	ignorePath := filepath.Join(workPath, ".gitignore")
	existing, _ := os.ReadFile(ignorePath)
	content := string(existing)

	entries := []string{
		".ticode-*-result.json",
		".ticode-*-query-vars.json",
	}

	var toAppend []string
	for _, entry := range entries {
		if !strings.Contains(content, entry) {
			toAppend = append(toAppend, entry)
		}
	}
	if len(toAppend) == 0 {
		return nil
	}

	prefix := ""
	if len(content) > 0 && !strings.HasSuffix(content, "\n") {
		prefix = "\n"
	}
	updated := content + prefix + strings.Join(toAppend, "\n") + "\n"
	return os.WriteFile(ignorePath, []byte(updated), 0644)
}

// ensureStarterFile ensures a fresh workspace starts with a file
func ensureStarterFile(workPath string) error {
	entries, err := os.ReadDir(workPath)
	if err != nil {
		return err
	}
	for _, e := range entries {
		// Ignore hidden files/folders like .git and .gitignore
		if !strings.HasPrefix(e.Name(), ".") {
			return nil
		}
	}

	starterPath := filepath.Join(workPath, "Untitled-0.ti")
	content := `// Welcome to ThingsCode IDE!
//
// Write your ThingsDB queries here and run them against your active scope.
// Example:
//
'Hello, ThingsDB!';
`
	return os.WriteFile(starterPath, []byte(content), 0644)
}

func GetGitStatus(workPath string) (GitStatus, error) {
	status := GitStatus{Files: make([]GitFileStatus, 0)}

	// Quick check if workPath is inside a git repo
	if _, err := os.Stat(filepath.Join(workPath, ".git")); err != nil {
		if _, err := runGit(workPath, "rev-parse", "--is-inside-work-tree"); err != nil {
			return status, nil
		}
	}
	status.IsRepo = true

	if out, err := runGit(workPath, "branch", "--format=%(refname:short)"); err == nil && out != "" {
		for b := range strings.SplitSeq(out, "\n") {
			if b = strings.TrimSpace(b); b != "" {
				status.Branches = append(status.Branches, b)
			}
		}
	}

	if url, err := runGit(workPath, "remote", "get-url", "origin"); err == nil {
		status.RemoteURL = url
	}

	out, err := runGit(workPath, "status", "--porcelain=v1", "-b")
	if err != nil {
		return status, err
	}

	for line := range strings.SplitSeq(out, "\n") {
		if line == "" {
			continue
		}
		if header, ok := strings.CutPrefix(line, "## "); ok {
			// e.g. "main...origin/main [ahead 1, behind 2]" or "No commits yet on main"
			branch := strings.TrimPrefix(header, "No commits yet on ")
			branch, _, _ = strings.Cut(branch, "...")
			if fields := strings.Fields(branch); len(fields) > 0 {
				status.Branch = fields[0]
			}

			if bStart := strings.Index(header, "["); bStart >= 0 {
				if bEnd := strings.Index(header[bStart:], "]"); bEnd >= 0 {
					meta := header[bStart+1 : bStart+bEnd]
					for part := range strings.SplitSeq(meta, ",") {
						part = strings.TrimSpace(part)
						if ahead, ok := strings.CutPrefix(part, "ahead "); ok {
							_, _ = fmt.Sscanf(ahead, "%d", &status.Ahead)
						} else if behind, ok := strings.CutPrefix(part, "behind "); ok {
							_, _ = fmt.Sscanf(behind, "%d", &status.Behind)
						}
					}
				}
			}
			continue
		}

		if len(line) < 4 {
			continue
		}
		xy := strings.TrimSpace(line[:2])
		path := filepath.ToSlash(strings.TrimSpace(line[3:]))

		// Handle renames: "old -> new"
		if idx := strings.Index(path, " -> "); idx >= 0 {
			path = path[idx+4:]
		}
		status.Files = append(status.Files, GitFileStatus{
			Path:   path,
			Status: xy,
		})
	}

	status.HasChanges = len(status.Files) > 0
	return status, nil
}

func detectRemoteDefaultBranch(workPath string) string {
	out, err := runGit(workPath, "ls-remote", "--symref", "origin", "HEAD")
	if err != nil {
		return ""
	}

	// Example line: "ref: refs/heads/main\tHEAD"
	for _, line := range strings.Split(out, "\n") {
		if after, ok := strings.CutPrefix(line, "ref: refs/heads/"); ok {
			rest := after
			if idx := strings.IndexAny(rest, " \t"); idx >= 0 {
				return strings.TrimSpace(rest[:idx])
			}
			return strings.TrimSpace(rest)
		}
	}
	return ""
}
