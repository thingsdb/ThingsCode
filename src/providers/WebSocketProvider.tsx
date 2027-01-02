import React, { useEffect, useRef, useCallback, useState } from 'react';
import { WebSocketContext } from '../context';
import type { EmitEvent, NodeStatus, OnSession, Warning, WebsocketStatus } from '../types';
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
  children: React.ReactNode;
}

export function WebSocketProvider({ children }: WebSocketProviderProps) {
  const [status, setStatus] = useState<WebsocketStatus>('connecting');
  const socketRef = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<number | null>(null);
  const { setNodeStatus, appendWarning, appendEmitEvent, setSession } = useEvent();

  type PendingRequest = {
    resolve: (val: unknown) => void;
    reject: (err: unknown) => void;
  };

  type PendingRequestMap = Map<string, PendingRequest>;
  type InflightRequestMap = Map<string, Promise<unknown>>;

  const pendingRequestsRef = useRef<PendingRequestMap>(new Map());
  const inflightRequestsRef = useRef<InflightRequestMap>(new Map());

  const connect = useCallback(function connect(): void {
    if (
      socketRef.current &&
      (socketRef.current.readyState === WebSocket.CONNECTING ||
        socketRef.current.readyState === WebSocket.OPEN)
    ) {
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

      // Fail any pending promises immediately instead of hanging until timeout
      pendingRequestsRef.current.forEach(({ reject }) => {
        reject(new Error('WebSocket connection closed'));
      });
      pendingRequestsRef.current.clear();
      inflightRequestsRef.current.clear();

      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      reconnectTimeoutRef.current = window.setTimeout(() => {
        connect();
      }, 2000);
    };

    socket.onmessage = (event) => {
      try {
        if (typeof event.data !== 'string') {
          throw new Error('event data must be string');
        }
        const msg = JSON.parse(event.data) as unknown as WSResponse;
        const pendingRequest = pendingRequestsRef.current.get(msg.id);

        if (msg.type === 'ON_NODE_STATUS') {
          setNodeStatus(msg.payload as NodeStatus);
        } else if (msg.type === 'ON_WARNING') {
          const warning = msg.payload as Warning;
          warning.Timestamp = Date.now();
          appendWarning(warning);
        } else if (msg.type === 'ON_EMIT') {
          const emitEvent = msg.payload as EmitEvent;
          appendEmitEvent(emitEvent);
        } else if (msg.type === 'ON_SESSION') {
          const session = msg.payload as OnSession;
          session.Timestamp = Date.now();
          setSession(session);
        } else if (msg.id && pendingRequest) {
          const { resolve, reject } = pendingRequest;
          pendingRequestsRef.current.delete(msg.id);

          if (msg.payload.error) {
            reject(new Error(msg.payload.error));
          } else {
            resolve(msg.payload.data);
          }
        }
      } catch {
        console.warn('Received non-JSON message:', event.data);
      }
    };
  }, [appendWarning, setNodeStatus, appendEmitEvent, setSession]);

  const emit = useCallback(
    <TResponse = unknown>(
      type: string,
      payload?: unknown,
      useLossless?: boolean,
      timeout?: number,
      dedupe?: boolean
    ): Promise<TResponse> => {
      const shouldDedupe =
        dedupe ??
        (type === 'EXEC_CODE' ||
          type.startsWith('FETCH_') ||
          type.startsWith('GET_') ||
          type.startsWith('LIST_'));

      const serializedPayload =
        payload === undefined
          ? ''
          : (useLossless ? stringify(payload) : JSON.stringify(payload)) ?? '';
      const requestKey = shouldDedupe ? `${type}:${serializedPayload}` : null;

      if (requestKey) {
        const existing = inflightRequestsRef.current.get(requestKey);
        if (existing) {
          return existing as Promise<TResponse>;
        }
      }

      const promise = new Promise<TResponse>((resolve, reject) => {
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

        pendingRequestsRef.current.set(msgId, {
          resolve: resolve as (val: unknown) => void,
          reject,
        });

        if (useLossless) {
          socketRef.current.send(stringify(message) ?? '');
        } else {
          socketRef.current.send(JSON.stringify(message));
        }

        setTimeout(() => {
          if (pendingRequestsRef.current.has(msgId)) {
            pendingRequestsRef.current
              .get(msgId)
              ?.reject(new Error(`Request "${type}" timed out.`));
            pendingRequestsRef.current.delete(msgId);
          }
        }, timeout || 20000);
      });

      if (requestKey) {
        inflightRequestsRef.current.set(requestKey, promise);
        void promise.finally(() => {
          setTimeout(() => {
            if (inflightRequestsRef.current.get(requestKey) === promise) {
              inflightRequestsRef.current.delete(requestKey);
            }
          }, 15);
        });
      }
      if (type === 'EXEC_CODE') {
        void promise.finally(() => {
          window.dispatchEvent(new CustomEvent('thingsdb:exec-code', { detail: payload }));
        });
      }
      return promise;
    },
    []
  );

  useEffect(() => {
    connect();
    return () => {
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      if (socketRef.current) {
        socketRef.current.close();
        socketRef.current = null;
      }
    };
  }, [connect]);

  return (
    <WebSocketContext.Provider
      value={{
        status,
        emit,
      }}
    >
      {children}
    </WebSocketContext.Provider>
  );
}