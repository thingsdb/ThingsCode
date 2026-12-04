// src/context/WebSocketContext.tsx
import React, { useEffect, useRef, useCallback, useState } from 'react';
import { WebSocketContext } from '../context';
import type { EmitEvent, NodeStatus, Warning, WebsocketStatus } from '../types';
import { useEvent } from '../hooks';
import { stringify } from 'lossless-json';


interface WSResponsePayload<T = unknown> {
  data?: T;
  error?: string;
}

interface WSResponse<T = unknown> {
  id: string;
  type: string;
  payload: WSResponsePayload<T>;
}

interface WSRequest<T = unknown> {
  id: string;
  type: string;
  payload?: T;
}

interface WebSocketProviderProps {
  children: React.ReactNode
}

export function WebSocketProvider({ children }: WebSocketProviderProps) {
  const [status, setStatus] = useState<WebsocketStatus>('connecting');
  const socketRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<number | null>(null);
  const { setNodeStatus, appendWarning, appendEmitEvent } = useEvent();

  const pendingRequestsRef = useRef<Map<string, { resolve: (val: unknown) => void; reject: (err: unknown) => void }>>(new Map());

  const connect = useCallback(function connect(): void {
    if (socketRef.current && (
      socketRef.current.readyState === WebSocket.CONNECTING ||
      socketRef.current.readyState === WebSocket.OPEN)) {
      return;
    }
    setStatus('connecting');

    const wsUrl = import.meta.env.DEV
      ? 'ws://localhost:6213/ws'
      : `ws://${window.location.host}/ws`;

    const socket = new WebSocket(wsUrl);
    socketRef.current = socket;

    socket.onopen = () => {
      setStatus('connected');
    };

    socket.onclose = () => {
      setStatus('disconnected');
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      reconnectTimeoutRef.current = window.setTimeout(() => { connect(); }, 2000);
    };

    socket.onmessage = (event) => {
      try {
        if (typeof event.data !== 'string') {
          throw new Error('event data must be string');
        }
        const msg = JSON.parse(event.data) as unknown as WSResponse;
        const pendingRequest = pendingRequestsRef.current.get(msg.id);

        if (msg.type === "ON_NODE_STATUS") {
          setNodeStatus(msg.payload as NodeStatus);
        } else if (msg.type === "ON_WARNING") {
          const warning = msg.payload as Warning;
          warning.Timestamp = Date.now();
          appendWarning(warning);
        } else if (msg.type === "ON_EMIT") {
          const emitEvent = msg.payload as EmitEvent;
          appendEmitEvent(emitEvent);
        } else if (msg.id && pendingRequest) {
          const { resolve, reject } = pendingRequest;

          pendingRequestsRef.current.delete(msg.id);

          if (msg.payload.error) {
            const backendErr = new Error(msg.payload.error);
            reject(backendErr);
          } else {
            resolve(msg.payload.data);
          }
        }
      } catch {
        console.warn('Received non-JSON message:', event.data);
      }
    };
  }, [appendWarning, setNodeStatus, appendEmitEvent]);

  const emit = useCallback(<TResponse = unknown>(type: string, payload?: unknown, useLossless?: boolean, timeout?: number): Promise<TResponse> => {
    return new Promise((resolve, reject) => {
      if (socketRef.current?.readyState !== WebSocket.OPEN) {
        reject(new Error('WebSocket is not connected'));
        return;
      }

      const msgId = crypto.randomUUID();
      const message: WSRequest = {
        id: msgId,
        type,
        payload,
      };

      pendingRequestsRef.current.set(msgId, { resolve: resolve as (val: unknown) => void, reject });

      if (useLossless) {
        socketRef.current.send(stringify(message) ?? '');
      } else {
        socketRef.current.send(JSON.stringify(message));
      }

      // 20-second timeout so promises don't hang forever if server dies
      setTimeout(() => {
        if (pendingRequestsRef.current.has(msgId)) {
          pendingRequestsRef.current.get(msgId)?.reject(new Error(`Request "${type}" timed out.`));
          pendingRequestsRef.current.delete(msgId);
        }
      }, timeout || 20000);
    });
  }, []);

  useEffect(() => {
    connect();
    return () => {
      if (socketRef.current) {
        socketRef.current.close();
        socketRef.current = null;
      }
    };
  }, [connect]);

  return (
    <WebSocketContext.Provider value={{
      status,
      emit,
    }}>
      {children}
    </WebSocketContext.Provider>
  );
}
