package app

import (
	"github.com/gorilla/websocket"
	"github.com/thingsdb/ThingsLint/lint"
	"github.com/thingsdb/ThingsLint/schema"
)

type LintRequest struct {
	ID      string         `json:"id"`
	Scope   string         `json:"scope"`
	File    string         `json:"file"`
	Code    string         `json:"code"`
	Vars    map[string]any `json:"vars"`
	Live    bool           `json:"live"`
	Force   bool           `json:"force"`
	Refresh bool           `json:"refresh,omitempty"`
}

type LintProblem struct {
	File     string `json:"file"`
	Line     int    `json:"line"`
	Column   int    `json:"column"`
	Severity string `json:"severity"` // "error" | "warning" | "info"
	Rule     string `json:"rule,omitempty"`
	Message  string `json:"message"`
}

func (s *Settings) RunLint(req LintRequest, wsConn *websocket.Conn) ([]LintProblem, error) {
	w, err := s.getWorkspace(req.ID)
	if err != nil {
		return nil, err
	}

	w.mu.Lock()
	defer w.mu.Unlock()

	workPath, err := ExpandHomePath(w.Workfolder)
	if err != nil {
		return nil, err
	}

	conn, err := s.getConn(w, wsConn)
	if err != nil {
		return nil, err
	}

	// Read ifaces/sources from cache
	cacheEntry, _ := loadLintCache(workPath, req.Scope)
	if cacheEntry == nil {
		cacheEntry = &LintCacheEntry{}
	}
	cacheDirty := false
	ifaces := cacheEntry.Ifaces

	// Fetch fresh non-builtin interfaces when cache is empty or Force is true
	if ifaces == nil || req.Force {
		fresh, err := FetchInterfaces(conn, req.Scope, FetchInterfacesReq{
			include_root:       true,
			include_types:      true,
			include_wpo_names:  true,
			include_enums:      true,
			include_procedures: true,
			include_modules:    true,
		})
		if err != nil {
			return nil, err
		}

		// Preserve cached builtins when the server version still matches
		if ifaces != nil && cacheEntry.BuiltinsVersion != "" && fresh.Version == cacheEntry.BuiltinsVersion {
			fresh.Builtins = ifaces.Builtins
		}
		ifaces = fresh
		cacheEntry.Ifaces = ifaces
		cacheDirty = true
	}

	if ifaces.Builtins == nil || ifaces.Version == "" || ifaces.Version != cacheEntry.BuiltinsVersion {
		builtins, err := FetchInterfaces(conn, req.Scope, FetchInterfacesReq{
			include_builtins: true,
		})
		if err != nil {
			return nil, err
		}
		ifaces.Version = builtins.Version
		ifaces.Builtins = builtins.Builtins
		cacheEntry.BuiltinsVersion = builtins.Version
		cacheEntry.Ifaces = ifaces
		cacheDirty = true
	}

	sources := []schema.Source{
		{
			Name:   req.File,
			Code:   req.Code,
			Vars:   req.Vars,
			IsFile: true,
		},
	}

	// If live: use cached sources unless missing or force
	if req.Live {
		liveSources := cacheEntry.Sources
		if len(liveSources) == 0 || req.Force {
			liveSources, err = schema.FetchSourcesConn(conn, req.Scope)
			if err != nil {
				return nil, err
			}
			cacheEntry.Sources = liveSources
			cacheDirty = true
		}
		sources = append(sources, liveSources...)
	}

	if cacheDirty {
		_ = saveLintCache(workPath, req.Scope, cacheEntry)
	}

	diags := lint.CheckAll(ifaces, sources)
	problems := make([]LintProblem, 0, len(diags))
	for _, d := range diags {
		problems = append(problems, LintProblem{
			File:     d.Source,
			Line:     d.Line,
			Column:   d.Col,
			Severity: string(lint.SeverityForCode(d.Code)),
			Rule:     d.Code,
			Message:  d.Message,
		})
	}
	return problems, nil
}
