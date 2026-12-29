importScripts("./assets/local43/qpdf.js");
onmessage = async ({ data: { input, password } }) => {
  try {
    const q = await Module({
      noInitialRun: true,
      locateFile: (f) => "./assets/local43/" + f,
      print: () => {},
      printErr: () => {},
    });
    q.FS.writeFile("/input.pdf", new Uint8Array(input));
    const owner = Array.from(crypto.getRandomValues(new Uint8Array(32)), (n) =>
      n.toString(16).padStart(2, "0"),
    ).join("");
    const code = q.callMain([
      "/input.pdf",
      "--encrypt",
      password,
      owner,
      "256",
      "--",
      "/locked.pdf",
    ]);
    if (code && code !== 3) throw Error();
    const out = q.FS.readFile("/locked.pdf");
    postMessage(out, [out.buffer]);
  } catch {
    postMessage(null);
  }
};
