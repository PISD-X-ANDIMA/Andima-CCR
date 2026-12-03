import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

test("README.md follows reference structure, documents CCR completely, and contains no emojis, semicolons, or em-dashes", () => {
  const readme = fs.readFileSync("README.md", "utf8");

  assert.match(readme, /<div align="center">/);
  assert.match(readme, /## Daftar Isi/);
  assert.match(readme, /## Tech Stack & Versi Software/);
  assert.match(readme, /## Struktur Direktori/);
  assert.match(readme, /## Skema Database & Arsitektur Pure Neon/);
  assert.match(readme, /## Panduan Instalasi, Migrasi & Pengembangan Lokal/);
  assert.match(readme, /## Menjalankan Aplikasi & Verifikasi/);
  assert.match(readme, /## Integrasi API MID/);

  assert.match(readme, /16\.3\.5/);
  assert.match(readme, /19\.2\.8/);
  assert.match(readme, /6\.19\.3/);
  assert.match(readme, /20\.9\.0/);
  assert.match(readme, /10\.12\.4/);

  assert.doesNotMatch(readme, /;/, "README.md must not contain semicolons");
  assert.doesNotMatch(readme, /—/, "README.md must not contain em-dashes");
  assert.doesNotMatch(readme, /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u, "README.md must not contain emojis");
});
