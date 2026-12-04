package app

import (
	"context"

	"github.com/thingsdb/go-thingsdb"
)

type thingsdbRunner struct {
	conn *thingsdb.Conn
}

func (r *thingsdbRunner) RunQuery(ctx context.Context, scope string, code string, vars map[string]any) (any, error) {
	return r.conn.Query(scope, code, vars)
}
