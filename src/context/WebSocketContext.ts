import { createContext } from 'react';

interface WebSocketContextType {
  status: string;
  emit: <TResponse = unknown>(
    type: string,
    payload?: unknown,
    useLossless?: boolean,
    timeout?: number,
  ) => Promise<TResponse>;
}

export const WebSocketContext = createContext<WebSocketContextType | null>(null);

