/**
 * Yjs WebSocket 서버 (임시)
 *
 * @y/websocket-server@0.1.1 의 src/utils.js 를 TypeScript로 옮긴 파일입니다.
 * 변경점:
 * - y-leveldb(YPERSISTENCE) 제거: 저장소는 setPersistence 로만 연결
 * - CALLBACK_URL 웹훅, setContentInitializor 제거
 * - send() 에서 닫힌 연결이면 전송을 시도하지 않고 바로 반환
 *
 * TODO(Day 1): 이 파일을 직접 만든 room / protocol 구현으로 교체
 *
 * The MIT License (MIT)
 * Copyright (c) 2025 Kevin Jahns <kevin.jahns@protonmail.com>.
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
import type { IncomingMessage } from 'node:http';
import * as Y from 'yjs';
import * as syncProtocol from 'y-protocols/sync';
import * as awarenessProtocol from 'y-protocols/awareness';
import * as encoding from 'lib0/encoding';
import * as decoding from 'lib0/decoding';
import * as map from 'lib0/map';
import type { WebSocket } from 'ws';

const messageSync = 0;
const messageAwareness = 1;
const pingTimeout = 30_000;

export type Persistence = {
  /** room(문서)이 처음 만들어질 때 호출 */
  bindState: (docName: string, doc: WSSharedDoc) => void | Promise<void>;
  /** 마지막 연결이 끊길 때 호출, 끝나면 문서를 destroy */
  writeState: (docName: string, doc: WSSharedDoc) => Promise<unknown>;
};

let persistence: Persistence | null = null;

export const setPersistence = (p: Persistence | null) => {
  persistence = p;
};

export const docs = new Map<string, WSSharedDoc>();

type AwarenessChanges = { added: number[]; updated: number[]; removed: number[] };

export class WSSharedDoc extends Y.Doc {
  name: string;
  /** 소켓 → 그 소켓이 소유한 awareness clientID 목록 */
  conns = new Map<WebSocket, Set<number>>();
  awareness: awarenessProtocol.Awareness;

  constructor(name: string, gc: boolean) {
    super({ gc });
    this.name = name;
    this.awareness = new awarenessProtocol.Awareness(this);
    this.awareness.setLocalState(null); // 서버 자신은 awareness 상태가 없음

    this.awareness.on('update', ({ added, updated, removed }: AwarenessChanges, origin: unknown) => {
      const controlledIds = this.conns.get(origin as WebSocket);
      if (controlledIds) {
        added.forEach((id) => controlledIds.add(id));
        removed.forEach((id) => controlledIds.delete(id));
      }
      const encoder = encoding.createEncoder();
      encoding.writeVarUint(encoder, messageAwareness);
      encoding.writeVarUint8Array(
        encoder,
        awarenessProtocol.encodeAwarenessUpdate(this.awareness, [...added, ...updated, ...removed]),
      );
      const message = encoding.toUint8Array(encoder);
      this.conns.forEach((_, conn) => send(this, conn, message));
    });

    this.on('update', (update: Uint8Array) => {
      const encoder = encoding.createEncoder();
      encoding.writeVarUint(encoder, messageSync);
      syncProtocol.writeUpdate(encoder, update);
      const message = encoding.toUint8Array(encoder);
      this.conns.forEach((_, conn) => send(this, conn, message));
    });
  }
}

/** 이름으로 문서를 찾고, 없으면 만들어 persistence에 연결 */
export const getYDoc = (docName: string, gc = true): WSSharedDoc =>
  map.setIfUndefined(docs, docName, () => {
    const doc = new WSSharedDoc(docName, gc);
    persistence?.bindState(docName, doc);
    return doc;
  });

const messageListener = (conn: WebSocket, doc: WSSharedDoc, message: Uint8Array) => {
  try {
    const encoder = encoding.createEncoder();
    const decoder = decoding.createDecoder(message);
    switch (decoding.readVarUint(decoder)) {
      case messageSync:
        encoding.writeVarUint(encoder, messageSync);
        // step1 이면 step2 응답을 encoder에 쓰고, step2/update 면 문서에 적용
        syncProtocol.readSyncMessage(decoder, encoder, doc, conn);
        // 메시지 타입 1바이트만 있으면 보낼 응답이 없는 것
        if (encoding.length(encoder) > 1) send(doc, conn, encoding.toUint8Array(encoder));
        break;
      case messageAwareness:
        awarenessProtocol.applyAwarenessUpdate(
          doc.awareness,
          decoding.readVarUint8Array(decoder),
          conn,
        );
        break;
    }
  } catch (err) {
    console.error(err);
  }
};

const closeConn = (doc: WSSharedDoc, conn: WebSocket) => {
  const controlledIds = doc.conns.get(conn);
  if (controlledIds) {
    doc.conns.delete(conn);
    awarenessProtocol.removeAwarenessStates(doc.awareness, [...controlledIds], null);
    if (doc.conns.size === 0 && persistence !== null) {
      // 마지막 연결: 저장을 마친 뒤 문서 해제
      void persistence.writeState(doc.name, doc).then(() => doc.destroy());
      docs.delete(doc.name);
    }
  }
  conn.close();
};

const send = (doc: WSSharedDoc, conn: WebSocket, message: Uint8Array) => {
  if (conn.readyState !== conn.CONNECTING && conn.readyState !== conn.OPEN) {
    closeConn(doc, conn);
    return;
  }
  try {
    conn.send(message, {}, (err) => {
      if (err != null) closeConn(doc, conn);
    });
  } catch {
    closeConn(doc, conn);
  }
};

export const setupWSConnection = (
  conn: WebSocket,
  req: IncomingMessage,
  { docName = (req.url ?? '').slice(1).split('?')[0] ?? '', gc = true } = {},
) => {
  conn.binaryType = 'arraybuffer';
  const doc = getYDoc(docName, gc);
  doc.conns.set(conn, new Set());

  conn.on('message', (message: ArrayBuffer) =>
    messageListener(conn, doc, new Uint8Array(message)),
  );

  // heartbeat: 30초 안에 pong이 없으면 끊긴 연결로 보고 정리
  let pongReceived = true;
  const pingInterval = setInterval(() => {
    if (!pongReceived) {
      if (doc.conns.has(conn)) closeConn(doc, conn);
      clearInterval(pingInterval);
    } else if (doc.conns.has(conn)) {
      pongReceived = false;
      try {
        conn.ping();
      } catch {
        closeConn(doc, conn);
        clearInterval(pingInterval);
      }
    }
  }, pingTimeout);
  conn.on('close', () => {
    closeConn(doc, conn);
    clearInterval(pingInterval);
  });
  conn.on('pong', () => {
    pongReceived = true;
  });

  // 접속 직후: sync step1 을 보내 클라이언트에게만 있는 변경을 받아 옴
  const encoder = encoding.createEncoder();
  encoding.writeVarUint(encoder, messageSync);
  syncProtocol.writeSyncStep1(encoder, doc);
  send(doc, conn, encoding.toUint8Array(encoder));

  // 이미 접속해 있는 사람들의 awareness 전달
  const awarenessStates = doc.awareness.getStates();
  if (awarenessStates.size > 0) {
    const awarenessEncoder = encoding.createEncoder();
    encoding.writeVarUint(awarenessEncoder, messageAwareness);
    encoding.writeVarUint8Array(
      awarenessEncoder,
      awarenessProtocol.encodeAwarenessUpdate(doc.awareness, [...awarenessStates.keys()]),
    );
    send(doc, conn, encoding.toUint8Array(awarenessEncoder));
  }
};
