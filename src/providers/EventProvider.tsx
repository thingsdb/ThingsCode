import React, { useCallback, useEffect, useRef, useState } from 'react';
import { type EmitEvent, type NodeStatus, type OnSession, type Warning } from '../types';
import { EventContext } from '../context';

interface EventProviderProps {
  children: React.ReactNode;
}

export function EventProvider({children}: EventProviderProps) {
  const [nodeStatus, setNodeStatus] = useState<NodeStatus | null>(null);
  const [workspaceID, setWorkspaceID] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<Warning[]>([]);
  const [emitEvents, setEmitEvents] = useState<EmitEvent[]>([]);
  const [sessions, setSessions] = useState<Record<string, number>>({});

  const activeWorkspaceIDRef = useRef(workspaceID);

  useEffect(() => {
    activeWorkspaceIDRef.current = workspaceID;
  }, [workspaceID]);

  const setWorkspace = useCallback((newWorkspaceID: string | null) => {
    if (newWorkspaceID !== activeWorkspaceIDRef.current ) {
      setWorkspaceID(newWorkspaceID);
      setNodeStatus(null);
      setWarnings([]);
      setEmitEvents([]);
    }
  }, []);

  const appendWarning = useCallback((warning: Warning) => {
    setWarnings(prev => [...prev, warning]);
  }, []);

  const setSession = useCallback((session: OnSession) => {
    setSessions((prev) => ({
      ...prev,
      [session.Scope]: session.Timestamp,
    }));
  }, []);

  const clearSession = useCallback((scope: string) => {
    setSessions((prev) => {
      if (!prev || !(scope in prev)) return prev;
      const next = { ...prev };
      delete next[scope];
      return next;
    });
  }, []);

  const appendEmitEvent = useCallback((emitEvent: EmitEvent) => {
    if (emitEvent.workspaceID === activeWorkspaceIDRef.current ) {
      setEmitEvents(prev => [...prev, emitEvent]);
    }
  }, []);

  const clearWarnings = useCallback(() => {
    setWarnings([]);
  }, []);

  const clearEmitEvents = useCallback(() => {
    setEmitEvents([]);
  }, []);

  return (
    <EventContext.Provider value={{
      nodeStatus,
      warnings,
      emitEvents,
      sessions,

      setWorkspace,
      setNodeStatus,
      appendWarning,
      setSession,
      clearSession,
      appendEmitEvent,
      clearWarnings,
      clearEmitEvents,
    }}>
      {children}
    </EventContext.Provider>
  );
};
