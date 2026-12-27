// What counts as a test run, a build or a look through the code (src/core/proof.ts).

import assert from "node:assert/strict";
import test from "node:test";

const { proofOf } = await import("../src/core/proof.ts");
const kind = (line) => proofOf(line)?.kind ?? null;

test("the usual runs are known, whatever stands around them", () => {
  for (const [line, is] of [
    ["npm test", "test"], ["npm t", "test"], ["npm run test:unit -- --run", "test"], ["npm --prefix web test", "test"],
    ["pnpm test", "test"], ["pnpm -r run build", "build"], ["yarn workspace web test", "test"], ["yarn lint", "lint"], ["bun test", "test"],
    ["pnpm --filter web test", "test"], ["pnpm exec vitest run", "test"], ["npx --yes vitest run", "test"], ["npx tsc --noEmit -p .", "lint"],
    ["node --import ./tests/setup.mjs --test 'tests/**/*.test.mjs'", "test"], ["./node_modules/.bin/jest src", "test"],
    ["cargo test --workspace", "test"], ["cargo nextest run", "test"], ["cargo build --release", "build"], ["cargo clippy -- -D warnings", "lint"], ["cargo fmt --check", "lint"],
    ["python -m pytest -k x", "test"], ["python3 -m unittest", "test"], ["uv run pytest -q", "test"], ["python manage.py test", "test"], ["poetry run mypy .", "lint"],
    ["go test ./...", "test"], ["go vet ./...", "lint"], ["go build ./cmd/x", "build"], ["dotnet test", "test"], ["swift build", "build"],
    ["mvn -q test", "test"], ["./gradlew :app:testDebug", null], ["./gradlew test", "test"], ["./mvnw -DskipTests package", "build"], ["gradle assembleDebug", "build"],
    ["bundle exec rspec", "test"], ["php artisan test", "test"], ["vendor/bin/phpunit", "test"], ["make test", "test"], ["make", "build"], ["make -C lib check", "test"],
    ["cd web && pnpm test", "test"], ["CI=1 timeout 60 npm test", "test"], ["timeout -k 5 60 npm test", "test"], ["time npm test", "test"], ["(cd web && npm test)", "test"],
    ["npm ci\nnpm test", "test"], ["npm test # all of them", "test"], ["npm run build && npm test", "test"], ["npm run typecheck", "lint"], ["ruff check .", "lint"],
    ["C:\\tools\\pytest.exe -q", null], ['"C:/tools/pytest.exe" -q', "test"], ["npm.cmd test", "test"],
  ]) assert.equal(kind(line), is, line);
});

test("what only speaks of one is none", () => {
  for (const line of [
    "", "ls", 'echo "12 passed"', "cat test.log", 'git commit -m "tests pass; npm test"', "echo npm test", "grep -r 'npm test' .", "npm install", "npm check",
    "vim tests/a.test.ts", "npm test -- --watch", "vitest --help", "jest --listTests", "cargo test --no-run", "pytest --collect-only", "docker compose build",
    "cat <<EOF\nnpm test\nEOF", "node test.js", "cargo fmt", "prettier --write .", "npm run dev", "make install", "'unfinished", "echo $(npm test)", "echo `npm test`", "x".repeat(5000) + "; npm test",
  ]) assert.equal(kind(line), null, line);
});

test("a line that ends well whatever the run did says so", () => {
  for (const line of [
    "npm test || true", "npm test | tail -20", "npm test; echo done", "npm test 2>&1 | tee log", "npm test & sleep 5", "! npm test", "npm test |& cat", "npm test\necho $?", "npm test && echo ok || echo bad", "(npm test) || true",
  ]) assert.equal(proofOf(line)?.masked, true, line);
  for (const line of [
    "npm test", "npm test 2>&1", "npm test > log", "cd a && npm test && echo ok", "set -o pipefail; npm test | tail", "npm ci; npm test", "npm test;", "npm test &> log", "npm test\n",
  ]) assert.equal(proofOf(line)?.masked, false, line);
});

test("the part that ran is told, not the whole line", () => {
  assert.equal(proofOf("cd web && pnpm test --run 2>&1 | tail -5").command, "pnpm test --run");
  assert.equal(proofOf("(cd web && npm test)").command, "npm test");
  assert.equal(proofOf("CI=1 npm test && echo ok").command, "CI=1 npm test");
});
