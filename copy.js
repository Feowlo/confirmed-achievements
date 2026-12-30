// SPDX-License-Identifier: GPL-3.0-or-later
// The mirror of the confirmed achievements, as a plain file for a host such as GitHub Pages; the archive that is not public runs it too.
//
//   node copy.js <the server's address> <folder> [<the mirror's address>]      writes <folder>/v1/confirmed.json
//
// The list's version only ever goes up, also when one is taken back. So a list with a lower version, or an empty one after one that was not,
// is a server that has lost its own: it takes nothing away here. When the server does not answer nothing is changed (the program ends with 3).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const HEX = /^[0-9A-F]{16}$/, ID = /^[A-Za-z0-9_.:-]{1,80}$/, isObject = (one) => one !== null && typeof one === "object" && !Array.isArray(one);
// The list, if the app would take it (sharing.h, ListVersion).
export function listIn(text) {
  const list = JSON.parse(text);
  const entry = (one) => isObject(one) && HEX.test(one.rule) && (one.builds === undefined || (Array.isArray(one.builds) && one.builds.length > 0 && one.builds.every((build) => HEX.test(build))));
  if (!isObject(list) || !Number.isInteger(list.version) || list.version < 1 || !isObject(list.confirmed) ||
    !Object.entries(list.confirmed).every(([title, game]) => HEX.test(title) && isObject(game) && Object.entries(game).every(([id, one]) => ID.test(id) && entry(one)))) throw new Error("this is no list");
  return { version: list.version, games: Object.keys(list.confirmed).length };
}

export async function copy(server, folder, { get = fetch, mirror = "" } = {}) {
  const file = join(folder, "v1", "confirmed.json");
  const ask = async (host) => {
    const answer = await get(`${host}/v1/confirmed.json`, { signal: AbortSignal.timeout(20000) });
    if (!answer.ok) throw Object.assign(new Error(`${host}: ${answer.status}`), { status: answer.status });
    const text = await answer.text();
    return { text, ...listIn(text) };
  };
  let one = await ask(server), old = null;
  if (existsSync(file)) {
    const text = readFileSync(file, "utf8");
    old = { text, ...listIn(text) };
  } else if (mirror) {
    old = await ask(mirror).catch((error) => {
      if (error.status !== 404) throw error; // (404: there was none yet)
      return null;
    });
  }
  if (old && (one.version < old.version || (!one.games && old.games))) {
    console.log(`The server has version ${one.version} with ${one.games} games, here is ${old.version} with ${old.games}: it stays`);
    one = old;
  }
  mkdirSync(join(folder, "v1"), { recursive: true });
  writeFileSync(file, one.text), writeFileSync(join(folder, ".nojekyll"), "");
  writeFileSync(join(folder, "index.html"), `<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="robots" content="noindex"><title>Confirmed achievements</title>
<p>The achievements that enough players of Tengu have earned, for the times when its server is down: <a href="v1/confirmed.json">the list</a>.</p></html>\n`);
  return one;
}

if (process.argv[1]?.endsWith("copy.js")) {
  const [server, folder, mirror] = process.argv.slice(2);
  try {
    const { version, games } = await copy(server.replace(/\/$/, ""), folder, { mirror });
    console.log(`Version ${version}, ${games} games`);
  } catch (error) {
    console.log(`Nothing changed: ${error.message}`);
    process.exitCode = 3;
  }
}
