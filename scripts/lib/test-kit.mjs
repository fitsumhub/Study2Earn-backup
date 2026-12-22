/** Small helpers shared by the platform test scripts (plain JS so every runner can import it). */

/** A tiny but valid text PDF (offsets computed, so pdf.js reads it without repair). Different `lines` → different bytes. */
export function makeTextPdf(lines, pages = 2) {
  const objs = [];
  objs[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objs[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>";
  const kids = [];
  let id = 4;
  for (let p = 0; p < pages; p++) {
    const pageId = id++;
    const contentId = id++;
    kids.push(`${pageId} 0 R`);
    const stream = `BT /F1 12 Tf 72 720 Td 16 TL ${lines.map((l) => `(${l}) Tj T*`).join(" ")} ET`;
    objs[pageId] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentId} 0 R >>`;
    objs[contentId] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
  }
  objs[2] = `<< /Type /Pages /Kids [${kids.join(" ")}] /Count ${pages} >>`;
  let out = "%PDF-1.4\n";
  const offsets = [];
  for (let i = 1; i < objs.length; i++) {
    offsets[i] = out.length;
    out += `${i} 0 obj\n${objs[i]}\nendobj\n`;
  }
  const xref = out.length;
  out += `xref\n0 ${objs.length}\n0000000000 65535 f \n`;
  for (let i = 1; i < objs.length; i++) out += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  out += `trailer\n<< /Size ${objs.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new Uint8Array(Buffer.from(out, "latin1"));
}

/** A tiny assertion toolkit with the same output format in every platform test. */
export function makeHarness() {
  const results = [];
  let failed = 0;
  const harness = {
    results,
    get failed() {
      return failed;
    },
    async check(name, fn) {
      try {
        await fn();
        results.push(`  ok   ${name}`);
      } catch (e) {
        failed++;
        results.push(
          `  FAIL ${name}\n         ${(e && e.stack ? e.stack.split("\n").slice(0, 3).join(" | ") : e) || e}`,
        );
      }
    },
    assert(cond, msg) {
      if (!cond) throw new Error(msg || "assertion failed");
    },
    eq(a, b, msg) {
      if (a !== b)
        throw new Error(
          `${msg ?? "expected equal"}: got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`,
        );
    },
    async rejects(fn, code, status) {
      try {
        await fn();
      } catch (e) {
        if (!(e && e.name === "ApiError"))
          throw new Error(`expected ApiError, got ${e && e.name}: ${e && e.message}`);
        if (code && e.code !== code)
          throw new Error(
            `error code: got ${JSON.stringify(e.code)}, want ${JSON.stringify(code)}`,
          );
        if (status && e.status !== status)
          throw new Error(`error status: got ${e.status}, want ${status}`);
        return e;
      }
      throw new Error(`expected rejection${code ? ` (${code})` : ""}`);
    },
    finish(t0) {
      console.log(results.join("\n"));
      console.log(`\n${results.length - failed}/${results.length} passed in ${Date.now() - t0}ms`);
      process.exit(failed ? 1 : 0);
    },
  };
  return harness;
}
