import { spawn } from "child_process";

const SERVER_URL = "http://localhost:3000";
const SYNTAX_FILES = ["script.js", "firebase.js", "payment.js", "server.js"];

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function spawnNode(args, options = {}) {
  return spawn(process.platform === "win32" ? "node" : process.execPath, args, {
    cwd: process.cwd(),
    shell: process.platform === "win32",
    ...options
  });
}

async function runSyntaxCheck(file) {
  await new Promise((resolve, reject) => {
    const child = spawnNode(["--check", file], {
      stdio: ["ignore", "pipe", "pipe"]
    });

    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });

    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) {
        resolve();
        return;
      }
      reject(new Error(`Syntax check failed for ${file}${stderr ? `\n${stderr.trim()}` : ""}`));
    });
  });
}

async function fetchText(url) {
  const response = await fetch(url);
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`${url} returned ${response.status}`);
  }
  return {
    status: response.status,
    contentType: response.headers.get("content-type") || "",
    text
  };
}

async function waitForHealth(url, timeoutMs = 12000) {
  const startedAt = Date.now();
  while (Date.now() - startedAt < timeoutMs) {
    try {
      const response = await fetch(`${url}/health`);
      if (response.ok) {
        return await response.text();
      }
    } catch (_error) {
      // Keep polling until timeout.
    }
    await wait(500);
  }
  throw new Error(`Server did not become healthy within ${timeoutMs}ms.`);
}

async function stopServer(child) {
  if (!child || child.killed) {
    return;
  }

  child.kill("SIGTERM");
  await Promise.race([
    new Promise((resolve) => child.once("exit", resolve)),
    wait(2500)
  ]);

  if (!child.killed) {
    child.kill("SIGKILL");
  }
}

async function main() {
  console.log("Running syntax checks...");
  for (const file of SYNTAX_FILES) {
    await runSyntaxCheck(file);
    console.log(`  OK ${file}`);
  }

  console.log(`Starting server briefly for verification at ${SERVER_URL} ...`);
  const server = spawnNode(["server.js"], {
    stdio: ["ignore", "pipe", "pipe"]
  });

  let stdout = "";
  let stderr = "";
  server.stdout.on("data", (chunk) => {
    stdout += chunk.toString();
  });
  server.stderr.on("data", (chunk) => {
    stderr += chunk.toString();
  });

  try {
    const health = await waitForHealth(SERVER_URL);
    const root = await fetchText(`${SERVER_URL}/`);
    const js = await fetchText(`${SERVER_URL}/script.js`);
    const css = await fetchText(`${SERVER_URL}/style.css`);

    console.log(`Health OK: ${health}`);
    console.log(`Root OK: ${root.status} ${root.contentType}`);
    console.log(`JS OK: ${js.status} ${js.contentType}`);
    console.log(`CSS OK: ${css.status} ${css.contentType}`);
    console.log(`Root contains app title: ${root.text.includes("<title>Nexify Connect</title>")}`);
    console.log(`Root contains splash screen: ${root.text.includes('id="splash-screen"')}`);
    console.log(`Root contains main script: ${root.text.includes("./script.js")}`);
    console.log(`Open locally: ${SERVER_URL}`);

    if (stderr.trim()) {
      console.log("Server stderr during boot:");
      console.log(stderr.trim());
    }

    if (stdout.trim()) {
      console.log("Server stdout during boot:");
      console.log(stdout.trim());
    }
  } finally {
    await stopServer(server);
    console.log("Server stopped after verification.");
  }
}

main().catch((error) => {
  console.error("Local verification failed.");
  if (error?.code === "EPERM") {
    console.error("This environment blocked child-process launching. Run `npm run verify:local` in your normal local terminal to perform the full start-check-stop workflow.");
  }
  console.error(error?.stack || error?.message || error);
  process.exitCode = 1;
});
