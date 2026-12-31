import { createContext } from "react";
import type { EmitEvent, NodeStatus, OnSession, Warning } from "../types";

interface EventContextType {
  nodeStatus: NodeStatus | null;
  warnings: Warning[];
  emitEvents: EmitEvent[];
  sessions: Record<string, number>;

  setWorkspace: (workspaceID: string | null) => void;
  setNodeStatus: (nodeStatus: NodeStatus) => void;
  appendWarning: (warning: Warning) => void;
  setSession: (session: OnSession) => void;
  clearSession: (scope: string) => void;
  appendEmitEvent: (emitEvent: EmitEvent) => void;
  clearWarnings: () => void;
  clearEmitEvents: () => void;
}

export const EventContext = createContext<EventContextType | undefined>(undefined);
