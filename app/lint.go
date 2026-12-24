package app

import (
	"github.com/gorilla/websocket"
	"github.com/thingsdb/ThingsLint/lint"
	"github.com/thingsdb/ThingsLint/schema"
)

type LintRequest struct {
	ID      string `json:"id"`
	Scope   string `json:"scope"`
	File    string `json:"file"`
	Code    string `json:"code"`
	Live    bool   `json:"live"`
	Refresh bool   `json:"refresh,omitempty"` // force re-fetch of interfaces()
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

	conn, err := s.getConn(w, wsConn)
	if err != nil {
		return nil, err
	}

	ifaces, err := FetchInterfaces(conn, req.Scope)
	if err != nil {
		return nil, err
	}

	sources := []schema.Source{
		{
			Name:   req.File,
			Code:   req.Code,
			IsFile: true,
		},
	}

	if req.Live {
		liveSources, err := schema.FetchSourcesConn(conn, req.Scope)
		if err != nil {
			return nil, err
		}
		sources = append(sources, liveSources...)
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
