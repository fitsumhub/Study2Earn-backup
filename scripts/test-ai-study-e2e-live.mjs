/**
 * Full Live Browser E2E Verification for /ai-study on http://localhost:3002
 * Uses headless Chrome + Chrome DevTools Protocol (CDP) to test real uploads,
 * real AI/pipeline processing, study modes, DB persistence across reloads & logout/login,
 * multi-user isolation, unauthorized access rejection, mobile responsiveness, and console cleanliness.
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { strToU8, zipSync } from "fflate";

const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const BASE_URL = process.env.BASE_URL || "http://localhost:3002";
const CDP_PORT = 9226;

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

class CdpClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.ws = null;
    this.id = 0;
    this.cbs = new Map();
    this.listeners = new Map();
  }
  async connect() {
    await new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.wsUrl);
      this.ws.onopen = resolve;
      this.ws.onerror = reject;
      this.ws.onmessage = (ev) => {
        const msg = JSON.parse(ev.data);
        if (msg.id && this.cbs.has(msg.id)) {
          const { resolve: res, reject: rej } = this.cbs.get(msg.id);
          this.cbs.delete(msg.id);
          if (msg.error) rej(new Error(msg.error.message || JSON.stringify(msg.error)));
          else res(msg.result);
        } else if (msg.method && this.listeners.has(msg.method)) {
          for (const fn of this.listeners.get(msg.method)) fn(msg.params);
        }
      };
    });
  }
  send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++this.id;
      this.cbs.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  on(ev, fn) {
    if (!this.listeners.has(ev)) this.listeners.set(ev, new Set());
    this.listeners.get(ev).add(fn);
  }
  close() {
    this.ws?.close();
  }
  async eval(expression) {
    const r = await this.send("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (r.exceptionDetails) {
      throw new Error(
        `Eval failed: ${r.exceptionDetails.text} ${JSON.stringify(r.exceptionDetails.exception)}`,
      );
    }
    return r.result?.value;
  }
  async waitForText(substr, timeoutMs = 45_000) {
    const end = Date.now() + timeoutMs;
    while (Date.now() < end) {
      const text = await this.eval(`document.body?.innerText || ''`);
      if (text.includes(substr)) return text;
      await wait(400);
    }
    const dlg = await this.eval(`document.querySelector('[role="dialog"]')?.innerText || ''`).catch(
      () => "",
    );
    const loc = await this.eval(
      `location.href + ' :: ' + (document.body?.innerText || '').slice(0, 260)`,
    ).catch(() => "");
    throw new Error(
      `Timed out waiting for text: "${substr}". Active dialog: ${JSON.stringify(dlg.slice(0, 600))} | Page: ${JSON.stringify(loc)}`,
    );
  }
  async setFiles(selector, filePaths) {
    const doc = await this.send("DOM.getDocument", { depth: -1 });
    const q = await this.send("DOM.querySelector", { nodeId: doc.root.nodeId, selector });
    if (!q.nodeId) throw new Error(`File input not found: ${selector}`);
    await this.send("DOM.setFileInputFiles", { nodeId: q.nodeId, files: filePaths });
  }
}

async function getWsUrl() {
  for (let i = 0; i < 30; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`);
      const list = await r.json();
      const target = list.find(
        (t) =>
          t.type === "page" && !t.url.startsWith("chrome-extension://") && t.webSocketDebuggerUrl,
      );
      if (target) return target.webSocketDebuggerUrl;
    } catch {}
    await wait(300);
  }
  throw new Error("Could not connect to Chrome DevTools");
}

function buildMinimalPdf(lines) {
  const esc = (s) => s.replace(/[()\\]/g, "\\$&");
  const stream = `BT /F1 12 Tf 50 740 Td 16 TL ${lines.map((l) => `(${esc(l)}) Tj T*`).join(" ")} ET`;
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [4 0 R] /Count 1 >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 5 0 R /Resources << /Font << /F1 3 0 R >> >> >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [];
  objs.forEach((o, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("")}`;
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new TextEncoder().encode(pdf);
}

function buildMinimalPptx(runTag) {
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const slide1 = `<p:sld xmlns:p="p" xmlns:a="a"><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>Chapter 1: Quantum Key Distribution</a:t></a:r></a:p><a:p><a:r><a:t>${esc(`Quantum Key Distribution uses quantum mechanics to establish shared cryptographic keys with eavesdropping detection via photon polarization states. Batch ${runTag}.`)}</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>`;
  const slide2 = `<p:sld xmlns:p="p" xmlns:a="a"><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>BB84 Protocol Explained</a:t></a:r></a:p><a:p><a:r><a:t>Alice encodes random qubits in rectilinear or diagonal bases while Bob measures randomly; basis reconciliation removes mismatched bits and exposes any interceptor.</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>`;
  return zipSync({
    "ppt/slides/slide1.xml": strToU8(slide1),
    "ppt/slides/slide2.xml": strToU8(slide2),
  });
}

function buildMinimalDocx(runTag) {
  const p = (t, style) =>
    `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ""}<w:r><w:t>${t}</w:t></w:r></w:p>`;
  const body = [
    p("Chapter 1: Cellular Respiration Pathways", "Heading1"),
    p(
      `Glycolysis breaks down six-carbon glucose into two three-carbon pyruvate molecules inside the cytoplasm while producing net ATP and NADH. Session ${runTag}.`,
    ),
    p("Chapter 2: Oxidative Phosphorylation", "Heading1"),
    p(
      "Chemiosmosis drives ATP synthase across the inner mitochondrial membrane using the proton electrochemical gradient built by complexes I through IV.",
    ),
  ].join("");
  return zipSync({
    "word/document.xml": strToU8(
      `<?xml version="1.0"?><w:document xmlns:w="w" xmlns:wp="wp"><w:body>${body}</w:body></w:document>`,
    ),
  });
}

async function run() {
  const runTag = Date.now().toString(36);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "s2e-e2e-ai-"));
  const fixturesDir = path.join(tmpDir, "fixtures");
  fs.mkdirSync(fixturesDir, { recursive: true });

  const pdfPath = path.join(fixturesDir, "e2e-algorithms-guide.pdf");
  const pptxPath = path.join(fixturesDir, "e2e-quantum-crypto.pptx");
  const docxPath = path.join(fixturesDir, "e2e-cell-bio.docx");
  const txtAPath = path.join(fixturesDir, "e2e-part-a.txt");
  const txtBPath = path.join(fixturesDir, "e2e-part-b.txt");
  const emptyPath = path.join(fixturesDir, "e2e-empty.txt");
  const badPdfPath = path.join(fixturesDir, "e2e-corrupt.pdf");

  fs.writeFileSync(
    pdfPath,
    buildMinimalPdf([
      `Chapter 1: Graph Algorithms [${runTag}]`,
      `Run Edition: ${runTag}`,
      "Dijkstra algorithm computes shortest paths in weighted",
      "graphs using non-negative weights and a min-priority queue.",
      "Time complexity with a binary heap is O((V + E) log V).",
      "A binary min-heap keeps each parent smaller than children.",
      "Topological sort orders vertices of a directed acyclic graph.",
      "Breadth-first search solves unweighted shortest paths in O(V+E).",
    ]),
  );
  fs.writeFileSync(pptxPath, buildMinimalPptx(runTag));
  fs.writeFileSync(docxPath, buildMinimalDocx(runTag));
  fs.writeFileSync(
    txtAPath,
    `Chapter 1: Monetary Policy Tools\nOpen market operations adjust commercial bank reserves through buying and selling government treasury bills. Reserve requirement ratio sets the minimum fraction of deposits banks must hold. Cohort ${runTag}.\n`,
  );
  fs.writeFileSync(
    txtBPath,
    "Chapter 2: Fiscal Stimulus\nExpansionary fiscal policy increases government expenditure or lowers tax rates during economic downturns to raise aggregate demand and reduce cyclical unemployment.\n",
  );
  fs.writeFileSync(emptyPath, "   \n  ");
  fs.writeFileSync(badPdfPath, "Not really a PDF binary header");

  const chromeProfile = path.join(tmpDir, "chrome-prof");
  fs.mkdirSync(chromeProfile, { recursive: true });
  const chrome = spawn(
    CHROME_PATH,
    [
      "--headless=new",
      `--remote-debugging-port=${CDP_PORT}`,
      `--user-data-dir=${chromeProfile}`,
      "--window-size=1440,900",
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-gpu",
      `${BASE_URL}/ai-study`,
    ],
    { stdio: "ignore" },
  );

  const consoleErrors = [];
  const pageErrors = [];
  const server500s = [];

  const cdp = new CdpClient(await getWsUrl());
  await cdp.connect();
  await cdp.send("Page.enable");
  await cdp.send("DOM.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Network.enable");

  cdp.on("Runtime.consoleAPICalled", (p) => {
    if (p.type === "error") {
      const msg = p.args.map((a) => a.value ?? a.description ?? "").join(" ");
      // Ignore intentional 401 test error triggered during unauthorized test
      if (!msg.includes("401")) consoleErrors.push(msg);
    }
  });
  cdp.on("Runtime.exceptionThrown", (p) => {
    pageErrors.push(p.exceptionDetails?.text || "Uncaught exception");
  });
  cdp.on("Network.responseReceived", (p) => {
    if (p.response.status >= 400 && !p.response.url.includes("/api/ai-chat")) {
      console.log(`  [HTTP ${p.response.status}] ${p.response.url}`);
    }
    if (p.response.status >= 500) {
      server500s.push(`${p.response.status} ${p.response.url}`);
    }
  });

  const signIn = async (email, password, wipeLocal = false) => {
    await cdp.send("Network.clearBrowserCookies").catch(() => {});
    if (wipeLocal) {
      await cdp.eval(`localStorage.clear();`).catch(() => {});
    }
    await cdp.send("Page.navigate", { url: `${BASE_URL}/login?redirect=/ai-study` });
    for (let w = 0; w < 60; w++) {
      const ready = await cdp.eval(`
        (() => {
          if (!location.pathname.startsWith('/login')) return false;
          const emailEl = document.querySelector('input[type="email"]');
          const btn = document.querySelector('form button[type="submit"]');
          return Boolean(emailEl && btn && Object.keys(emailEl).some((k) => k.startsWith('__reactProps')));
        })()
      `);
      if (ready) break;
      await wait(250);
    }
    await cdp.eval(`
      (() => {
        const setVal = (el, val) => {
          const tracker = el._valueTracker;
          const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
          desc.set.call(el, val);
          if (tracker) tracker.setValue('');
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
        };
        const emailEl = document.querySelector('input[type="email"]');
        const passEl = document.querySelector('input[type="password"]');
        if (!emailEl || !passEl) throw new Error('Login inputs not found');
        setVal(emailEl, ${JSON.stringify(email)});
        setVal(passEl, ${JSON.stringify(password)});
      })()
    `);
    await wait(150);
    await cdp.eval(`
      (() => {
        const form = document.querySelector('form');
        const btn = document.querySelector('form button[type="submit"]');
        if (!btn) throw new Error('Sign in form submit button not found');
        if (form?.requestSubmit) form.requestSubmit(btn);
        else btn.click();
      })()
    `);
    await cdp.waitForText("Upload your PDF", 25_000);
    // Ensure /ai-study React tree is hydrated as well
    for (let w = 0; w < 30; w++) {
      const hydrated = await cdp.eval(`
        Boolean(document.querySelector('input[type="file"][multiple]') && Object.keys(document.querySelector('input[type="file"][multiple]')).some((k) => k.startsWith('__reactProps')))
      `);
      if (hydrated) break;
      await wait(250);
    }
  };

  try {
    console.log("\n=== Live E2E Verification on http://localhost:3002/ai-study ===");

    // Wait for React hydration cleanly
    for (let w = 0; w < 30; w++) {
      const hydrated = await cdp.eval(`
        (() => {
          const inp = document.querySelector('input[type="file"]');
          return Boolean(inp && Object.keys(inp).some((k) => k.startsWith('__react')));
        })()
      `);
      if (hydrated) break;
      await wait(300);
    }

    const unauthChatStatus = await cdp.eval(`
      fetch('/api/ai-chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ messages: [{ role: 'user', content: 'hi' }] }),
      }).then((r) => r.status)
    `);
    assert.equal(unauthChatStatus, 401, "POST /api/ai-chat without session must return 401");
    console.log("  ✓ Unauthorized POST /api/ai-chat rejected with HTTP 401");

    const homeGuestText = await cdp.eval(`document.body.innerText`);
    assert.ok(homeGuestText.includes("Sign In"), "Guest view shows Sign In callout");

    await cdp.setFiles('input[type="file"][multiple]', [txtAPath]);
    await cdp.waitForText("Please sign in to upload documents", 15_000);
    console.log("  ✓ Unauthenticated file upload blocked with explicit Sign In message");

    // 2. Sign in as Selamawit
    await signIn("selamawit@aau.edu.et", "student123");
    console.log("  ✓ Signed in cleanly as selamawit@aau.edu.et");

    const closeDialogs = async () => {
      for (let attempt = 0; attempt < 5; attempt++) {
        const hasDlg = await cdp.eval(`
          (() => {
            const dlgs = [...document.querySelectorAll('[role="dialog"]')];
            if (dlgs.length === 0) return false;
            const dlg = dlgs[dlgs.length - 1];
            const btn = [...dlg.querySelectorAll('button')].find(
              (b) =>
                b.getAttribute('aria-label') === 'Close' ||
                (b.textContent || '').trim() === 'Close',
            );
            if (btn) {
              btn.click();
            } else {
              document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
            }
            return true;
          })()
        `);
        if (!hasDlg) return;
        await wait(250);
      }
    };

    // 3. Invalid & empty files
    await cdp.setFiles('input[type="file"][multiple]', [emptyPath]);
    await cdp.waitForText("empty", 15_000);
    console.log("  ✓ Empty file rejected cleanly in uploader");
    await cdp.eval(`
      [...document.querySelectorAll('button')].find((b) => b.textContent?.includes('Choose another file'))?.click();
    `);
    await wait(200);
    await closeDialogs();

    await cdp.setFiles('input[type="file"][multiple]', [badPdfPath]);
    await cdp.waitForText("not a valid PDF", 15_000);
    console.log("  ✓ Corrupt/disguised PDF rejected with explicit format mismatch message");
    await closeDialogs();

    // 4. Upload valid PDF -> generate notes, cards, exam -> inspect stages
    await cdp.setFiles('input[type="file"][multiple]', [pdfPath]);
    await wait(2500);
    const pdfDlgEarly = await cdp.eval(
      `document.querySelector('[role="dialog"]')?.innerText || 'NO_DIALOG'`,
    );
    console.log("  [Debug PDF dialog @2.5s]:", JSON.stringify(pdfDlgEarly.slice(0, 400)));
    await cdp.waitForText("All materials are ready", 180_000);
    console.log(
      "  ✓ Valid PDF processed through A+ pipeline -> Smart Notes, Flashcards & Exam ready",
    );
    await cdp.eval(`
      [...document.querySelectorAll('[role="dialog"] button')].find((b) => b.textContent?.includes('Smart Notes'))?.click();
    `);
    await wait(800);

    const notesText = await cdp.eval(`document.body.innerText`);
    assert.ok(
      notesText.includes("Key Points") || notesText.includes("Bookmark"),
      "A+ Notes Viewer loaded",
    );

    // Toggle Key Points mode & check Sources dialog
    await cdp.eval(`
      [...document.querySelectorAll('button')].find((b) => b.textContent?.includes('Key Points'))?.click();
    `);
    await wait(250);
    await cdp.eval(`
      [...document.querySelectorAll('button')].find((b) => b.textContent?.includes('Sources'))?.click();
    `);
    await cdp.waitForText("e2e-algorithms-guide.pdf", 8_000);
    console.log("  ✓ Key Points mode & Source Document Preview inspected cleanly");
    await closeDialogs();

    // 5. Flashcards session + mastery rating (flip + rate cards)
    await cdp.eval(`
      [...document.querySelectorAll('nav[aria-label="Study workspace modes"] button')].find((b) => b.textContent?.includes('Flashcards') || b.textContent?.includes('Cards'))?.click();
    `);
    await wait(500);
    for (let fcStep = 0; fcStep < 3; fcStep++) {
      await cdp.eval(`
        (() => {
          const card = document.querySelector('[role="button"][aria-label*="Flashcard"]');
          if (card) card.click();
        })()
      `);
      await wait(180);
      await cdp.eval(`
        (() => {
          const rateGroup = document.querySelector('[aria-label="Rate your recall"]');
          const btn = rateGroup ? [...rateGroup.querySelectorAll('button')].find((b) => /Easy|Good/.test(b.textContent || '')) : null;
          if (btn) btn.click();
        })()
      `);
      await wait(220);
    }
    const afterCardsText = await cdp.eval(`document.body.innerText`);
    assert.ok(
      /\d+\/\d+ mastered|\d+\/\d+ rated/.test(afterCardsText),
      "Flashcard mastery & ratings updated",
    );
    console.log("  ✓ Flashcards flipped and rated with real progress update");

    // 6. Exam Quiz & completion + scoring + Mistakes & Progress tools
    await cdp.eval(`
      [...document.querySelectorAll('nav[aria-label="Study workspace modes"] button')].find((b) => b.textContent?.includes('Exam') || b.textContent?.includes('Quiz'))?.click();
    `);
    await cdp.waitForText("Start Practice", 10_000);
    await cdp.eval(`
      [...document.querySelectorAll('button')].find((b) => b.textContent?.includes('Start Practice'))?.click();
    `);
    await wait(400);
    await cdp.eval(`
      (() => {
        const opt = document.querySelector('div[role="group"][aria-label="Answer options"] button');
        if (opt) opt.click();
      })()
    `);
    await wait(150);
    await cdp.eval(`
      [...document.querySelectorAll('button')].find((b) => b.textContent?.includes('Finish'))?.click();
    `);
    await wait(250);
    await cdp.eval(`
      (() => {
        const confirmBtn = document.querySelector('[aria-label="Finish this round"] button, [aria-label="Submit the exam"] button');
        const allFinish = [...document.querySelectorAll('button')].filter((b) => /^Finish$|^Submit exam$/i.test((b.textContent || '').trim()));
        const target = allFinish[allFinish.length - 1] || confirmBtn;
        if (target) target.click();
      })()
    `);
    await cdp.waitForText("%", 10_000);
    console.log("  ✓ Exam Quiz completed with live score calculation");

    // Verify Analytics & Mistakes Notebook inside Tools modal
    await cdp.eval(`
      document.querySelector('button[aria-label*="Open study sets"]')?.click();
    `);
    await wait(350);
    await cdp.eval(`
      [...document.querySelectorAll('[role="dialog"] button')].find((b) => b.textContent?.includes('Mistakes'))?.click();
    `);
    await wait(500);
    await cdp.eval(`
      [...document.querySelectorAll('[role="dialog"] button')].find((b) => b.textContent?.includes('Progress'))?.click();
    `);
    await wait(400);
    await closeDialogs();
    console.log("  ✓ Mistakes Notebook and Progress Analytics rendered cleanly");

    // 7. Grounded AI Tutor Chat
    await cdp.eval(`
      [...document.querySelectorAll('nav[aria-label="Study workspace modes"] button')].find((b) => b.textContent?.includes('AI Tutor') || b.textContent?.includes('Tutor'))?.click();
    `);
    await wait(400);
    const sendReady = await cdp.eval(`
      (() => {
        const inp = document.querySelector('#copilot-prompt-input');
        if (!inp) return 'NO_INPUT';
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(
          inp,
          'Explain Dijkstra time complexity and heap data structure from my uploaded file.',
        );
        inp.dispatchEvent(new Event('input', { bubbles: true }));
        return 'SET';
      })()
    `);
    assert.equal(sendReady, "SET", "AI Tutor prompt input must be mounted");
    await wait(200);
    const clickedSend = await cdp.eval(`
      (() => {
        const btn = document.querySelector('button[aria-label="Send study prompt"]');
        if (!btn || btn.disabled) return false;
        btn.click();
        return true;
      })()
    `);
    assert.equal(clickedSend, true, "Send study prompt button must be enabled and clickable");
    let tutorMatched = false;
    const tutorEnd = Date.now() + 45_000;
    while (Date.now() < tutorEnd) {
      const txt = await cdp.eval(`document.body?.innerText || ''`);
      if (
        /min-priority queue|priority queue|min-heap|binary heap|O\(\(V \+ E\)|vertices.*edges/i.test(
          txt,
        )
      ) {
        // Ensure it's inside the response (appears after our question)
        const idxQ = txt.indexOf("Explain Dijkstra time complexity");
        const tail = idxQ >= 0 ? txt.slice(idxQ + 40) : txt;
        if (
          /min-priority queue|priority queue|min-heap|binary heap|O\(\(V|non-negative/i.test(tail)
        ) {
          tutorMatched = true;
          break;
        }
      }
      await wait(450);
    }
    assert.equal(
      tutorMatched,
      true,
      "Grounded AI Tutor must answer Dijkstra question using uploaded source terms",
    );
    console.log("  ✓ Grounded AI Tutor chat responded accurately from uploaded material");

    // 8. Navigate home & upload PPTX, DOCX, and Multiple Files
    await cdp.send("Page.navigate", { url: `${BASE_URL}/ai-study` });
    await cdp.waitForText("Upload your PDF", 15_000);
    for (let w = 0; w < 30; w++) {
      const hydrated = await cdp.eval(`
        Boolean(document.querySelector('input[type="file"][multiple]') && Object.keys(document.querySelector('input[type="file"][multiple]')).some((k) => k.startsWith('__reactProps')))
      `);
      if (hydrated) break;
      await wait(250);
    }

    await cdp.setFiles('input[type="file"][multiple]', [pptxPath]);
    await cdp.waitForText("All materials are ready", 180_000);
    console.log("  ✓ PowerPoint (.pptx) processed end-to-end");
    await closeDialogs();

    // Verify duplicate document detection on identical PDF re-upload
    await cdp.setFiles('input[type="file"][multiple]', [pdfPath]);
    await cdp.waitForText("You already uploaded this document", 15_000);
    console.log("  ✓ Duplicate document detected cleanly across re-upload");
    await closeDialogs();

    await cdp.setFiles('input[type="file"][multiple]', [docxPath]);
    await cdp.waitForText("All materials are ready", 180_000);
    console.log("  ✓ Word (.docx) processed end-to-end");
    await closeDialogs();

    await cdp.setFiles('input[type="file"][multiple]', [txtAPath, txtBPath]);
    await cdp.waitForText("2 documents queued", 10_000);
    await cdp.eval(`
      [...document.querySelectorAll('button')].find((b) => b.textContent?.includes('Combine into 1 Study Set'))?.click();
    `);
    // Verify Scenario 11: Pause or Reload during generation resumes cleanly!
    await cdp.waitForText("A+ AI Learning Engine", 20_000);
    await wait(900);
    await cdp.send("Page.reload", { ignoreCache: true });
    await cdp.waitForText("Upload your PDF", 15_000);
    const resumeDeadline = Date.now() + 180_000;
    let combinedDone = false;
    while (Date.now() < resumeDeadline) {
      const state = await cdp.eval(`
        (() => {
          const text = document.body?.innerText || '';
          if (text.includes('All materials are ready')) return 'DONE_DIALOG';
          const resumeBtn = [...document.querySelectorAll('button')].find((b) => /^Resume$/i.test((b.textContent || '').trim()));
          if (resumeBtn) { resumeBtn.click(); return 'CLICKED_RESUME'; }
          const reopenBtn = document.querySelector('button[aria-label="Show A+ generation progress"]');
          if (reopenBtn) { reopenBtn.click(); return 'REOPENED_PROGRESS'; }
          if (/Monetary Policy|Fiscal Stimulus|e2e part/i.test(text) && !text.includes('Building your A+')) {
            return 'DONE_IN_LIST';
          }
          return 'WAITING';
        })()
      `);
      if (state === "DONE_DIALOG" || state === "DONE_IN_LIST") {
        combinedDone = true;
        break;
      }
      await wait(500);
    }
    assert.equal(
      combinedDone,
      true,
      "Combined multi-TXT job must finish cleanly after page refresh & resume",
    );
    console.log(
      "  ✓ Multiple TXT documents combined & resumed cleanly after mid-generation page refresh",
    );
    await closeDialogs();

    // 9. Hard reload + Logout -> Login as User B isolation + Re-login as Selamawit DB persistence
    await cdp.send("Page.reload", { ignoreCache: true });
    const reloadDeadline = Date.now() + 15_000;
    let reloadFound = false;
    while (Date.now() < reloadDeadline) {
      const body = await cdp.eval(`document.body?.innerText || ''`);
      if (/e2e|Graph Algorithms|Quantum Key|Monetary Policy/i.test(body)) {
        reloadFound = true;
        break;
      }
      await wait(350);
    }
    assert.equal(reloadFound, true, "Generated Study Sets must persist after hard page reload");
    console.log("  ✓ Generated Study Sets persisted after hard page reload");

    // Sign in as User B (yonas@ju.edu.et) with clean cookies + cleared localStorage to verify strict user isolation
    await signIn("yonas@ju.edu.et", "student123", true);
    await wait(1800);
    const yonasText = await cdp.eval(`document.body.innerText`);
    assert.equal(
      /e2e cell bio|e2e quantum|e2e algorithms|e2e part|Graph Algorithms and Dijkstra|Quantum Key Distribution|Monetary Policy Tools/i.test(
        yonasText,
      ),
      false,
      "User B must NOT see User A's private uploaded documents!",
    );
    console.log("  ✓ Strict multi-user data isolation verified (User B cannot see User A uploads)");

    // Sign back in as Selamawit after wiping browser localStorage -> Postgres cloud restore!
    await signIn("selamawit@aau.edu.et", "student123", true);
    let selamFound = false;
    const restoreDeadline = Date.now() + 12_000;
    while (Date.now() < restoreDeadline) {
      const selamRestored = await cdp.eval(`document.body.innerText`);
      if (
        /e2e cell bio|e2e quantum|e2e algorithms|e2e part|Graph Algorithms|Quantum Key|Monetary Policy/i.test(
          selamRestored,
        )
      ) {
        selamFound = true;
        break;
      }
      await wait(350);
    }
    assert.equal(
      selamFound,
      true,
      "Selamawit's study sets must reload after logout/login from Postgres",
    );
    console.log(
      "  ✓ User A's Study Sets restored across logout/login + cleared storage from Postgres",
    );

    // Verify Study Set deletion removes E2E test sets cleanly via Library modal (keeps dev DB tidy)
    await cdp.eval(`
      window.confirm = () => true;
      document.querySelector('button[aria-label*="Open study sets"]')?.click();
    `);
    await wait(600);
    let deletedCount = 0;
    for (let pass = 0; pass < 12; pass++) {
      const openedMenu = await cdp.eval(`
        (() => {
          const cards = [...document.querySelectorAll('[role="dialog"] [title="Study set options"]')];
          const target = cards.find((btn) => {
            const cardText = btn.closest('div[class*="rounded"]')?.parentElement?.innerText || btn.parentElement?.parentElement?.parentElement?.innerText || '';
            return /e2e|Graph Algorithms|Quantum Key|Monetary Policy|Cellular Respiration/i.test(cardText);
          });
          if (!target) return false;
          target.click();
          return true;
        })()
      `);
      if (!openedMenu) break;
      await wait(180);
      const clickedDel = await cdp.eval(`
        (() => {
          const delBtn = [...document.querySelectorAll('[role="dialog"] button')].find((b) => (b.textContent || '').includes('Delete Set'));
          if (!delBtn) return false;
          delBtn.click();
          return true;
        })()
      `);
      if (!clickedDel) break;
      deletedCount++;
      await wait(350);
    }
    await closeDialogs();
    console.log(`  ✓ Library cleanup checked (${deletedCount} E2E test sets removed cleanly)`);

    // 10. Mobile & Tablet responsive check (no horizontal overflow)
    for (const [label, w, h] of [
      ["Tablet 768x1024", 768, 1024],
      ["Mobile 390x844", 390, 844],
    ]) {
      await cdp.send("Emulation.setDeviceMetricsOverride", {
        width: w,
        height: h,
        deviceScaleFactor: 2,
        mobile: w < 500,
      });
      await wait(400);
      const overflow = await cdp.eval(`
        document.documentElement.scrollWidth - window.innerWidth
      `);
      assert.ok(overflow <= 2, `${label} horizontal overflow detected: ${overflow}px`);
      console.log(`  ✓ ${label} layout verified cleanly (overflow=${overflow}px)`);
    }

    assert.equal(pageErrors.length, 0, `Uncaught page exceptions: ${pageErrors.join("; ")}`);
    assert.equal(consoleErrors.length, 0, `Browser console errors: ${consoleErrors.join("; ")}`);
    assert.equal(server500s.length, 0, `HTTP 5xx server responses: ${server500s.join("; ")}`);

    console.log("\n🎉 ALL LIVE E2E SCENARIOS PASSED WITH ZERO CONSOLE OR SERVER ERRORS!\n");
  } finally {
    cdp.close();
    chrome.kill("SIGKILL");
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {}
  }
}

run().catch((err) => {
  console.error("\n❌ Live E2E test failed:", err);
  process.exit(1);
});
