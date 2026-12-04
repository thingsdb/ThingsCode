package app

import (
	"crypto/rand"
	"encoding/hex"
)

func (cp *CopilotProfile) GenerateID() {
	bytes := make([]byte, 4)
	if _, err := rand.Read(bytes); err == nil {
		cp.ID = hex.EncodeToString(bytes)
	}
}
