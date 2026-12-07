import { useCallback, useEffect, useRef, useState } from 'react';
import { splitSerialLines } from '../lib/parser';
import type { SerialPort } from '../types/serial';

export interface UseSerialOptions {
  onLine: (line: string) => void;
  onConnect: () => void;
  onDisconnect: (reason: 'user' | 'unplugged') => void;
}

export interface UseSerialResult {
  isSupported: boolean;
  isConnected: boolean;
  isConnecting: boolean;
  error: string | null;
  connect: () => Promise<void>;
  disconnect: () => Promise<void>;
  sendCommand: (command: string) => Promise<boolean>;
  clearError: () => void;
}

/**
 * Web Serial hook for Arduino Mega 2560 (9600 baud, 8N1).
 * Only writes explicit TEST_ALARM_ON / TEST_ALARM_OFF commands when requested
 * by the user; the updated firmware intercepts them before Serial1 (SIM900).
 */
export function useSerial(options: UseSerialOptions): UseSerialResult {
  const { onLine, onConnect, onDisconnect } = options;
  const isSupported = typeof navigator !== 'undefined' && 'serial' in navigator;

  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const portRef = useRef<SerialPort | null>(null);
  const readerRef = useRef<ReadableStreamDefaultReader<string> | null>(null);
  const pipeDoneRef = useRef<Promise<void> | null>(null);
  const userDisconnectingRef = useRef(false);

  const callbacksRef = useRef({ onLine, onConnect, onDisconnect });
  callbacksRef.current = { onLine, onConnect, onDisconnect };

  const cleanupPort = useCallback(async () => {
    const reader = readerRef.current;
    readerRef.current = null;
    if (reader) {
      try {
        await reader.cancel();
      } catch {
        // Ignore cancel errors when device is already unplugged
      }
    }

    const pipeDone = pipeDoneRef.current;
    pipeDoneRef.current = null;
    if (pipeDone) {
      try {
        await pipeDone;
      } catch {
        // Expected when stream is cancelled
      }
    }

    const port = portRef.current;
    portRef.current = null;
    if (port) {
      try {
        await port.close();
      } catch {
        // Ignore close errors if port was forcibly removed
      }
    }
  }, []);

  const disconnect = useCallback(async () => {
    if (!portRef.current) return;
    userDisconnectingRef.current = true;
    await cleanupPort();
    setIsConnected(false);
    callbacksRef.current.onDisconnect('user');
  }, [cleanupPort]);

  const connect = useCallback(async () => {
    if (!isSupported || !navigator.serial) {
      setError('Open this page in Chrome or Edge on a computer.');
      return;
    }

    setError(null);
    setIsConnecting(true);
    userDisconnectingRef.current = false;

    let port: SerialPort;
    try {
      port = await navigator.serial.requestPort();
    } catch (err) {
      setIsConnecting(false);
      // Person cancelled the port picker: no error, back to idle
      if (err instanceof DOMException && err.name === 'NotFoundError') {
        return;
      }
      setError('Could not select a serial port. Try again.');
      return;
    }

    try {
      await port.open({
        baudRate: 9600,
        dataBits: 8,
        stopBits: 1,
        parity: 'none',
      });
    } catch (err) {
      setIsConnecting(false);
      if (
        err instanceof DOMException &&
        (err.name === 'InvalidStateError' ||
          err.name === 'NetworkError' ||
          err.name === 'SecurityError')
      ) {
        setError(
          'Close the Arduino Serial Monitor and any other program using this port, then try again.',
        );
      } else {
        setError(
          'Close the Arduino Serial Monitor and any other program using this port, then try again.',
        );
      }
      return;
    }

    if (!port.readable) {
      await port.close().catch(() => undefined);
      setIsConnecting(false);
      setError('The selected port cannot be read. Check the cable and try again.');
      return;
    }

    portRef.current = port;
    setIsConnected(true);
    setIsConnecting(false);
    callbacksRef.current.onConnect();

    const textDecoder = new TextDecoderStream();
    const readableStreamClosed = port.readable.pipeTo(
      textDecoder.writable as unknown as WritableStream<Uint8Array>,
    );
    pipeDoneRef.current = readableStreamClosed;

    const reader = textDecoder.readable.getReader();
    readerRef.current = reader;

    let buffer = '';
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) {
          break;
        }
        if (value) {
          const { lines, remainder } = splitSerialLines(buffer, value);
          buffer = remainder;
          for (const line of lines) {
            callbacksRef.current.onLine(line);
          }
        }
      }
    } catch {
      // Stream error usually indicates cable unplugged
    } finally {
      const wasUserDisconnect = userDisconnectingRef.current;
      await cleanupPort();
      setIsConnected(false);
      if (!wasUserDisconnect) {
        callbacksRef.current.onDisconnect('unplugged');
      }
    }
  }, [cleanupPort, isSupported]);

  // Listen for USB cable unplug event on navigator.serial
  useEffect(() => {
    if (!isSupported || !navigator.serial) return;
    const handleSerialDisconnect = (event: Event) => {
      const disconnectedPort = (event as unknown as { target?: SerialPort }).target;
      if (portRef.current && (!disconnectedPort || disconnectedPort === portRef.current)) {
        if (!userDisconnectingRef.current) {
          void cleanupPort().then(() => {
            setIsConnected(false);
            callbacksRef.current.onDisconnect('unplugged');
          });
        }
      }
    };
    navigator.serial.addEventListener('disconnect', handleSerialDisconnect);
    return () => {
      navigator.serial?.removeEventListener('disconnect', handleSerialDisconnect);
    };
  }, [cleanupPort, isSupported]);

  useEffect(() => {
    return () => {
      userDisconnectingRef.current = true;
      void cleanupPort();
    };
  }, [cleanupPort]);

  const clearError = useCallback(() => setError(null), []);

  const sendCommand = useCallback(async (command: string): Promise<boolean> => {
    const port = portRef.current;
    if (!port || !port.writable) {
      return false;
    }
    const writer = port.writable.getWriter();
    try {
      const encoded = new TextEncoder().encode(`${command}\n`);
      await writer.write(encoded);
      return true;
    } catch {
      return false;
    } finally {
      writer.releaseLock();
    }
  }, []);

  return {
    isSupported,
    isConnected,
    isConnecting,
    error,
    connect,
    disconnect,
    sendCommand,
    clearError,
  };
}
