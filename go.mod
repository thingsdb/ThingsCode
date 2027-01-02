module github.com/thingsdb/ThingsCode

go 1.26.10

require (
	github.com/gorilla/websocket v1.5.3
	github.com/thingsdb/ThingsLint v0.1.3
	github.com/thingsdb/go-thingsdb v1.4.0
	github.com/vmihailenco/msgpack/v5 v5.4.1
)

require github.com/vmihailenco/tagparser/v2 v2.0.0 // indirect

// replace github.com/thingsdb/ThingsLint => ../ThingsLint

// replace github.com/thingsdb/go-thingsdb => ../go-thingsdb
