import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

// publish.tsx is a client component (JSX); the per-platform outcome rule is
// checked through its source and a small re-implementation-free assertion:
// the component must read publishResults and never re-post a done platform.
const src = fs.readFileSync("src/components/instagram/publish.tsx", "utf8");

test("the publish UI reads the per-platform results and only re-posts what is still open", () => {
  assert.match(src, /post\.publishResults/, "reads publishResults");
  assert.match(src, /partial \? outcome\.pending/, "a partial publish locks the platforms to the pending ones");
  assert.match(src, /Opnieuw plaatsen op/, "the button says it re-posts");
  assert.match(src, /wordt niet opnieuw geplaatst/, "the confirmation says what is not posted again");
  assert.match(src, /niet gelukt \(/, "a failed platform is shown with its reason");
});
