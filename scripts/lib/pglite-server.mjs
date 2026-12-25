/**
 * A tiny Postgres wire-protocol server over PGlite, for local testing only: it lets code that needs a
 * real network connection (node-postgres, `wrangler dev` with Hyperdrive) run with nothing installed.
 * No authentication and no TLS, so it listens on 127.0.0.1 only.
 */
import net from "node:net";

import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";

const message = (type, body = Buffer.alloc(0)) => {
  const head = Buffer.alloc(5);
  head.write(type, 0);
  head.writeInt32BE(body.length + 4, 1);
  return Buffer.concat([head, body]);
};
const int32 = (n) => {
  const b = Buffer.alloc(4);
  b.writeInt32BE(n);
  return b;
};

/** Split a backend reply into its messages. */
function frames(buffer) {
  const out = [];
  for (let i = 0; i < buffer.length; ) {
    const length = buffer.readInt32BE(i + 1) + 1;
    out.push(buffer.subarray(i, i + length));
    i += length;
  }
  return out;
}

export async function startPgliteServer({
  port = 0,
  dataDir = "memory://",
  host = "127.0.0.1",
} = {}) {
  const db = new PGlite(dataDir, { extensions: { pg_trgm, pgcrypto } });
  await db.waitReady;

  // PGlite is one backend, so one connection at a time may talk to it; a connection keeps the turn
  // while it is inside a transaction.
  let tail = Promise.resolve();
  const takeTurn = () => {
    let release;
    const previous = tail;
    tail = new Promise((r) => (release = r));
    return previous.then(() => release);
  };

  const stats = { connections: 0, open: 0 };
  const sockets = new Set();

  const server = net.createServer((socket) => {
    stats.connections++;
    stats.open++;
    sockets.add(socket);
    let pending = Buffer.alloc(0);
    let started = false;
    let release = null;
    let failed = false;
    let work = Promise.resolve();

    const done = () => {
      release?.();
      release = null;
    };

    async function handle(type, raw) {
      if (type === "X") return socket.end();
      // After an error inside a pipelined query, everything up to Sync is skipped.
      if (failed && type !== "S") return;
      release ??= await takeTurn();
      const reply = Buffer.from(await db.execProtocolRaw(new Uint8Array(raw)));
      let status = null;
      for (const frame of frames(reply)) {
        const kind = String.fromCharCode(frame[0]);
        if (kind === "Z") {
          if (type !== "Q" && type !== "S") continue;
          status = String.fromCharCode(frame[5]);
        }
        if (kind === "E" && type !== "Q") failed = true;
        socket.write(frame);
      }
      if (type === "S") failed = false;
      if (status === "I") done();
    }

    socket.on("data", (chunk) => {
      pending = Buffer.concat([pending, chunk]);
      for (;;) {
        if (!started) {
          if (pending.length < 8 || pending.length < pending.readInt32BE(0)) return;
          const length = pending.readInt32BE(0);
          const code = pending.readInt32BE(4);
          pending = pending.subarray(length);
          if (code === 80877103) {
            socket.write("N"); // no TLS
            continue;
          }
          if (code !== 196608) return socket.end();
          started = true;
          const param = (k, v) => message("S", Buffer.from(`${k}\0${v}\0`));
          socket.write(
            Buffer.concat([
              message("R", int32(0)),
              param("server_version", "17.0"),
              param("client_encoding", "UTF8"),
              param("DateStyle", "ISO, MDY"),
              param("standard_conforming_strings", "on"),
              message("K", Buffer.concat([int32(stats.connections), int32(1)])),
              message("Z", Buffer.from("I")),
            ]),
          );
          continue;
        }
        if (pending.length < 5 || pending.length < pending.readInt32BE(1) + 1) return;
        const length = pending.readInt32BE(1) + 1;
        const type = String.fromCharCode(pending[0]);
        const raw = Buffer.from(pending.subarray(0, length));
        pending = pending.subarray(length);
        work = work
          .then(() => handle(type, raw))
          .catch((e) => {
            console.error("[pglite-server]", e.message);
            done();
            socket.destroy();
          });
      }
    });

    socket.on("error", () => {});
    socket.on("close", () => {
      stats.open--;
      sockets.delete(socket);
      work = work.then(async () => {
        if (release) await db.exec("rollback").catch(() => {});
        done();
      });
    });
  });

  await new Promise((resolve) => server.listen(port, host, resolve));
  const address = server.address();
  return {
    url: `postgresql://postgres:postgres@${host}:${address.port}/postgres?sslmode=disable`,
    stats,
    async close() {
      for (const s of sockets) s.destroy();
      await new Promise((resolve) => server.close(resolve));
      await db.close();
    },
  };
}
