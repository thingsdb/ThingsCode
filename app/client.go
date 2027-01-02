package app

import (
	"encoding/json"
	"fmt"
	"log"
	"net/http"

	"github.com/gorilla/websocket"
	"github.com/thingsdb/ThingsCode/copilot"
)

var upgrader = websocket.Upgrader{
	ReadBufferSize:  1024,
	WriteBufferSize: 1024,
	CheckOrigin:     func(r *http.Request) bool { return true }, // Dev mode CORS fix
}

func writeResponse(wsConn *websocket.Conn, msg *WSMessage, payload any) error {
	payloadMap := map[string]any{
		"data": payload,
	}
	pkg := WSPackage{
		Id:      msg.Id,
		Type:    msg.Type,
		Payload: payloadMap,
	}
	return wsConn.WriteJSON(&pkg)
}

func writeError(wsConn *websocket.Conn, msg *WSMessage, err error) error {
	payloadMap := map[string]any{
		"error": err.Error(),
	}
	pkg := WSPackage{
		Id:      msg.Id,
		Type:    msg.Type,
		Payload: payloadMap,
	}
	log.Printf("Error: %v", err)
	return wsConn.WriteJSON(&pkg)
}

func ServeWs(httpRespWriter http.ResponseWriter, httpRequest *http.Request) {
	wsConn, err := upgrader.Upgrade(httpRespWriter, httpRequest, nil)
	if err != nil {
		return
	}
	defer func() {
		_ = wsConn.Close()
		currentSettings.WM.Unregister(wsConn)
	}()

	for {
		_, messageBytes, err := wsConn.ReadMessage()
		if err != nil {
			break
		}

		var msg WSMessage
		if err := json.Unmarshal(messageBytes, &msg); err != nil {
			continue
		}

		switch msg.Type {
		case "FETCH_WORKSPACES":
			_ = writeResponse(wsConn, &msg, currentSettings.FetchWorkspaces())
		case "UPDATE_WORKSPACE":
			var ws Workspace
			if err := json.Unmarshal(msg.Payload, &ws); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if res, err := currentSettings.UpdateWorkspace(&ws); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, res)
			}
		case "ADD_WORKSPACE":
			var ws Workspace
			if err := json.Unmarshal(msg.Payload, &ws); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if res, err := currentSettings.AddWorkspace(&ws); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, res)
			}
		case "REMOVE_WORKSPACE":
			var ws Workspace
			if err := json.Unmarshal(msg.Payload, &ws); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if err := currentSettings.RemoveWorkspace(ws.ID); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, "OK")
			}
		case "CLOSE_WORKSPACE":
			var ws Workspace
			if err := json.Unmarshal(msg.Payload, &ws); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if err := currentSettings.CloseWorkspace(ws.ID); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, "OK")
			}
		case "FETCH_FILES_AND_FOLDERS":
			var ws Workspace
			if err := json.Unmarshal(msg.Payload, &ws); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if res, err := currentSettings.FetchFiles(ws.ID); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, res)
			}
		case "FETCH_SCOPES":
			var ws Workspace
			if err := json.Unmarshal(msg.Payload, &ws); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if res, err := currentSettings.FetchScopes(ws.ID, wsConn); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, res)
			}
		case "FETCH_FILE_SCOPES":
			var ws Workspace
			if err := json.Unmarshal(msg.Payload, &ws); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if res, err := currentSettings.FetchFileScopes(ws.ID); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, res)
			}
		case "FETCH_ROOMS":
			var ws Workspace
			if err := json.Unmarshal(msg.Payload, &ws); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if res, err := currentSettings.FetchRooms(ws.ID, wsConn); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, res)
			}
		case "UPDATE_FILE_SCOPE":
			var updateFileScope UpdateFileScope
			if err := json.Unmarshal(msg.Payload, &updateFileScope); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if err := currentSettings.UpdateFileScope(&updateFileScope); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, "OK")
			}
		case "UPDATE_FILE_CONTENT":
			var updateFileContent UpdateFileContent
			if err := json.Unmarshal(msg.Payload, &updateFileContent); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if err := currentSettings.UpdateFileContent(&updateFileContent); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, "OK")
			}
		case "CREATE_FILE":
			var createFile CreateFile
			if err := json.Unmarshal(msg.Payload, &createFile); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if err := currentSettings.CreateFile(&createFile); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, "OK")
			}
		case "RENAME_FILE":
			var renameFile RenameFile
			if err := json.Unmarshal(msg.Payload, &renameFile); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if err := currentSettings.RenameFile(&renameFile); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, "OK")
			}
		case "DELETE_FILE":
			var deleteFile DeleteFile
			if err := json.Unmarshal(msg.Payload, &deleteFile); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if err := currentSettings.DeleteFile(&deleteFile); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, "OK")
			}
		case "CREATE_FOLDER":
			var createFolder CreateFolder
			if err := json.Unmarshal(msg.Payload, &createFolder); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if err := currentSettings.CreateFolder(&createFolder); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, "OK")
			}
		case "RENAME_FOLDER":
			var renameFolder RenameFolder
			if err := json.Unmarshal(msg.Payload, &renameFolder); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if err := currentSettings.RenameFolder(&renameFolder); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, "OK")
			}
		case "DELETE_FOLDER":
			var deleteFolder DeleteFolder
			if err := json.Unmarshal(msg.Payload, &deleteFolder); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if err := currentSettings.DeleteFolder(&deleteFolder); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, "OK")
			}
		case "UPDATE_EXEC_ARGS":
			var updateQueryVars UpdateQueryVars
			if err := json.Unmarshal(msg.Payload, &updateQueryVars); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if err := currentSettings.UpdateQueryVars(&updateQueryVars); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, "OK")
			}
		case "EXEC_CODE":
			var execCode ExecCode
			if err := UnmarshalSafeNumbers(msg.Payload, &execCode); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if res, err := currentSettings.ExecCode(&execCode, wsConn); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, res)
			}
		case "RUN_PROCEDURE":
			var runProcedure RunProcedure
			if err := UnmarshalSafeNumbers(msg.Payload, &runProcedure); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if res, err := currentSettings.RunProcedure(&runProcedure, wsConn); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, res)
			}
		case "GET_NODE_INFO":
			var scope ForScope
			if err := json.Unmarshal(msg.Payload, &scope); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if res, err := currentSettings.GetNodeInfo(&scope, wsConn); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, res)
			}
		case "GET_NODE_COUNTERS":
			var scope ForScope
			if err := json.Unmarshal(msg.Payload, &scope); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if res, err := currentSettings.GetNodeCounters(&scope, wsConn); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, res)
			}
		case "RESET_NODE_COUNTERS":
			var scope ForScope
			if err := json.Unmarshal(msg.Payload, &scope); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if err := currentSettings.ResetNodeCounters(&scope, wsConn); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, "OK")
			}
		case "SHUTDOWN_NODE":
			var scope ForScope
			if err := json.Unmarshal(msg.Payload, &scope); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if err := currentSettings.ShutdownNode(&scope, wsConn); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, "OK")
			}
		case "SET_NODE_LOG_LEVEL":
			var data SetNodeLogLevel
			if err := json.Unmarshal(msg.Payload, &data); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if err := currentSettings.SetNodeLogLevel(&data, wsConn); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, "OK")
			}
		case "JOIN_ROOM":
			var data JoinRoom
			if err := json.Unmarshal(msg.Payload, &data); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if res, err := currentSettings.JoinRoom(&data, wsConn); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, res)
			}
		case "UPDATE_ROOM":
			var data JoinRoom
			if err := json.Unmarshal(msg.Payload, &data); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if res, err := currentSettings.UpdateRoom(&data, wsConn); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, res)
			}
		case "LEAVE_ROOM":
			var data LeaveRoom
			if err := json.Unmarshal(msg.Payload, &data); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if err := currentSettings.LeaveRoom(&data, wsConn); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, "OK")
			}
		case "FETCH_TASKS":
			var scope ForScope
			if err := json.Unmarshal(msg.Payload, &scope); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if res, err := currentSettings.FetchTasks(&scope, wsConn); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, res)
			}
		case "FETCH_PROCEDURES":
			var scope ForScope
			if err := json.Unmarshal(msg.Payload, &scope); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if res, err := currentSettings.FetchProcedures(&scope, wsConn); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, res)
			}
		case "FETCH_FUNCS":
			var scope ForScope
			if err := json.Unmarshal(msg.Payload, &scope); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if res, err := currentSettings.FetchFuncs(&scope, wsConn); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, res)
			}
		case "FETCH_ENUMS":
			var scope ForScope
			if err := json.Unmarshal(msg.Payload, &scope); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if res, err := currentSettings.FetchEnums(&scope, wsConn); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, res)
			}
		case "FETCH_TYPES":
			var scope ForScope
			if err := json.Unmarshal(msg.Payload, &scope); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if res, err := currentSettings.FetchTypes(&scope, wsConn); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, res)
			}
		case "FETCH_BACKUPS":
			var scope ForScope
			if err := json.Unmarshal(msg.Payload, &scope); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if res, err := currentSettings.FetchBackups(&scope, wsConn); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, res)
			}
		case "FETCH_MODULES":
			var scope ForScope
			if err := json.Unmarshal(msg.Payload, &scope); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if res, err := currentSettings.FetchModules(&scope, wsConn); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, res)
			}
		case "FETCH_HISTORY":
			var scope ForScope
			if err := json.Unmarshal(msg.Payload, &scope); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if res, err := currentSettings.FetchHistory(&scope, wsConn); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, res)
			}
		case "FETCH_COMMIT":
			var req CommitReq
			if err := json.Unmarshal(msg.Payload, &req); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if res, err := currentSettings.FetchCommit(&req, wsConn); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, res)
			}
		case "FETCH_COLLECTIONS":
			var wsId WorkspaceID
			if err := json.Unmarshal(msg.Payload, &wsId); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if res, err := currentSettings.FetchCollections(&wsId, wsConn); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, res)
			}
		case "FETCH_USERS":
			var wsId WorkspaceID
			if err := json.Unmarshal(msg.Payload, &wsId); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if res, err := currentSettings.FetchUsers(&wsId, wsConn); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, res)
			}
		case "FETCH_USER":
			var wsId WorkspaceID
			if err := json.Unmarshal(msg.Payload, &wsId); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if res, err := currentSettings.FetchUser(&wsId, wsConn); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, res)
			}
		case "FETCH_TASK":
			var req TaskReq
			if err := json.Unmarshal(msg.Payload, &req); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if res, err := currentSettings.FetchTask(&req, wsConn); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, res)
			}
		case "FETCH_THING":
			var req ThingReq
			if err := json.Unmarshal(msg.Payload, &req); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if res, err := currentSettings.FetchThing(&req, wsConn); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, res)
			}
		case "FETCH_COPILOT_PROFILES":
			_ = writeResponse(wsConn, &msg, currentSettings.FetchCopilotProfiles())
		case "FETCH_COPILOT_PROFILE":
			var wsId WorkspaceID
			if err := json.Unmarshal(msg.Payload, &wsId); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if res, err := currentSettings.FetchCopilotProfile(wsId.ID); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, res)
			}
		case "ADD_COPILOT_PROFILE":
			var cp CopilotProfile
			if err := json.Unmarshal(msg.Payload, &cp); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if res, err := currentSettings.AddCopilotProfile(&cp); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, res)
			}
		case "UPDATE_COPILOT_PROFILE":
			var cp CopilotProfile
			if err := json.Unmarshal(msg.Payload, &cp); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if res, err := currentSettings.UpdateCopilotProfile(&cp); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, res)
			}
		case "SET_WORKSPACE_COPILOT":
			var SetWsCp SetWsCp
			if err := json.Unmarshal(msg.Payload, &SetWsCp); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if err := currentSettings.SetWorkspaceCopilot(SetWsCp.WorkspaceID, SetWsCp.CopilotProfileID); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, nil)
			}
		case "REMOVE_COPILOT_PROFILE":
			var cpId CopilotProfileID
			if err := json.Unmarshal(msg.Payload, &cpId); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if err := currentSettings.RemoveCopilotProfile(cpId.ID); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, nil)
			}
		case "COPILOT_ASK":
			var copilotAsk CopilotAsk
			if err := json.Unmarshal(msg.Payload, &copilotAsk); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if res, err := currentSettings.CopilotAsk(&copilotAsk, wsConn); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, res)
			}
		case "COPILOT_SEARCH_DOCS":
			var req CopilotSearchDocs
			if err := json.Unmarshal(msg.Payload, &req); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			limit := req.Limit
			if limit <= 0 || limit > 20 {
				limit = 8
			}
			hits := copilot.GetDocIndex().SearchHits(req.Query, limit)
			_ = writeResponse(wsConn, &msg, hits)
		case "FETCH_LENS_GROUPS":
			var wsId WorkspaceID
			if err := json.Unmarshal(msg.Payload, &wsId); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if res, err := currentSettings.FetchLensGroups(wsId.ID); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, res)
			}
		case "SAVE_LENS_GROUP":
			var saveLensGroup SaveLensGroup
			if err := json.Unmarshal(msg.Payload, &saveLensGroup); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if res, err := currentSettings.SaveLensGroup(saveLensGroup.ID, &saveLensGroup.Group); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, res)
			}
		case "DELETE_LENS_GROUP":
			var deleteLensGroup DeleteLensGroup
			if err := json.Unmarshal(msg.Payload, &deleteLensGroup); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if err := currentSettings.DeleteLensGroup(deleteLensGroup.ID, deleteLensGroup.GroupID); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, nil)
			}
		case "GIT_STATUS":
			var wsId WorkspaceID
			if err := json.Unmarshal(msg.Payload, &wsId); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if res, err := currentSettings.GitStatus(&wsId); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, res)
			}
		case "GIT_INIT":
			var gitInit GitRemoteReq
			if err := json.Unmarshal(msg.Payload, &gitInit); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if res, err := currentSettings.GitInit(&gitInit); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, res)
			}
		case "GIT_COMMIT":
			var gitCommit GitCommitReq
			if err := json.Unmarshal(msg.Payload, &gitCommit); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if res, err := currentSettings.GitCommit(&gitCommit); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, res)
			}
		case "GIT_PULL":
			var wsId WorkspaceID
			if err := json.Unmarshal(msg.Payload, &wsId); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if res, err := currentSettings.GitPull(&wsId); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, res)
			}
		case "GIT_PUSH":
			var wsId WorkspaceID
			if err := json.Unmarshal(msg.Payload, &wsId); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if res, err := currentSettings.GitPush(&wsId); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, res)
			}
		case "GIT_CHECKOUT":
			var gitCheckOut GitCheckoutReq
			if err := json.Unmarshal(msg.Payload, &gitCheckOut); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if res, err := currentSettings.GitCheckout(&gitCheckOut); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, res)
			}
		case "GIT_SET_REMOTE":
			var gitRemote GitRemoteReq
			if err := json.Unmarshal(msg.Payload, &gitRemote); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if res, err := currentSettings.GitSetRemote(&gitRemote); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, res)
			}
		case "FETCH_LINT":
			var wsId WorkspaceID
			if err := json.Unmarshal(msg.Payload, &wsId); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if res, err := currentSettings.FetchLint(wsId.ID); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, res)
			}
		case "UPDATE_LINT":
			var req UpdateLintReq
			if err := json.Unmarshal(msg.Payload, &req); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if err := currentSettings.UpdateLint(req.ID, req.Enabled, req.Live); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, nil)
			}
		case "RUN_LINT":
			var req LintRequest
			if err := json.Unmarshal(msg.Payload, &req); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if res, err := currentSettings.RunLint(req, wsConn); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, res)
			}
		case "CLEAR_SESSION":
			var req ClearSessionReq
			if err := json.Unmarshal(msg.Payload, &req); err != nil {
				_ = writeError(wsConn, &msg, err)
				continue
			}
			if err := currentSettings.ClearSession(&req, wsConn); err != nil {
				_ = writeError(wsConn, &msg, err)
			} else {
				_ = writeResponse(wsConn, &msg, nil)
			}
		default:
			_ = writeError(wsConn, &msg, fmt.Errorf("unknown msg Type: %s", msg.Type))
		}
	}
}
