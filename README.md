# Math Input for LearnHarness

Type math directly in a [LearnHarness](https://github.com/amosblomqvist/learnharness) teaching or practice draft. Type `$x/2$` to enter a stacked fraction, then keep writing in the same box.

<img src="docs/inline.png" width="468" alt="Practice draft in a test fixture showing a rendered column vector, prose and an editable fraction">

**[Download Math Input 1.3.0](releases/math-input-1.3.0.zip?raw=true)** · [SHA-256](releases/math-input-1.3.0.zip.sha256) · [Build and test](#development)

<p>
  <img src="docs/calculus.png" width="320" alt="Calculus keypad in the dark theme with an exponential">
  <img src="docs/basic.png" width="320" alt="Basic keypad with a fraction in the light theme">
</p>

## Install

1. Download the plugin ZIP above. Extract it to get a folder named `math-input`. No build tools or API keys are required.
2. In LearnHarness 0.8.0 or later, open **Settings → Community plugins**. Community plugins run as trusted code. If you trust this package, exit Restricted mode and open the folder beside **Installed plugins**.
3. Place the extracted folder there. The manifest should be at `math-input/dist/manifest.json` inside the plugins directory.
4. Refresh the list and enable **Math Input**. In a teaching or practice session, look for **Σ Math Input** in the top bar or its overflow menu.

**Upgrading?** Quit LearnHarness completely, replace just the `dist` folder inside `math-input`, then reopen the app. Keep any existing `data` folder.

## Type in the draft

1. In **Your thinking**, an answer or a message, type `$` at the cursor to start an equation. Try `x/2`, `sqrt` or `y^2`. Use the right arrow to move out of a fraction or exponent.
2. Press **Enter** or type another `$` to finish the equation and return to prose. Enter inside an equation only finishes it. The usual LearnHarness shortcuts apply when you return to text.
3. Click an equation to revise it, or place the cursor next to it and press **F2**. Press **Escape** to cancel the edit. Clicking away commits it. Backspace just after an equation removes the whole equation. Use the draft’s undo shortcut to restore it.

**Already typed the LaTeX?** Select a single line of plain text such as `\frac{1}{2}` and press `$`. Press **Enter** to keep it inline, or **Shift+Enter** to put it on its own line. Escape restores the original text and selection. You can also use **Shift+Enter** while editing an existing equation to switch between inline and display math.

Paste LaTeX wrapped in `$...$` or `$$...$$` to render inline or display math. For a literal dollar sign, type `$` twice with nothing in between. Unsupported notation stays visible as source. Finish editing before switching sessions. The saved draft and clipboard retain LaTeX.

## Use the optional keypad

Place the cursor in a draft and press **Cmd+Shift+M** on macOS or **Ctrl+Shift+M** on Windows or Linux. Type `x/2` to see a stacked fraction. Choose **Inline**, **Display**, or **Raw LaTeX**, then click **Insert** or press **Cmd/Ctrl+Enter**. Selected text in the draft will be replaced. Insertion never submits an answer.

**Find a symbol.** With the keypad focused, click the magnifying glass or press **Cmd/Ctrl+F**. Search all six tabs by name, LaTeX command or common symbol. Try `integral`, `\frac`, `π` or `less equal`. Use the up and down arrows and **Enter** to add a result to the expression. **Escape** returns to the previous tab.

<img src="docs/search.png" width="320" alt="Search results for integral, including definite, double, triple and contour integrals">

| To do this | Use |
| --- | --- |
| Start a root, exponent, or subscript | `sqrt`, `^`, or `_` |
| Fill an integral, derivative, or sum | Choose a template, then press Tab between slots |
| Leave a fraction or exponent | Right arrow |
| Create a matrix | Choose Matrix, then set 1 to 6 rows and columns |
| Edit the source with live preview | LaTeX |
| Move the floating panel | Drag its title bar |
| Resize or reset it | Drag any edge or corner, or double-click a grip to reset |
| Keep an unfinished formula | Minimize the editor before returning to the lesson |

The floating panel remembers its size while the plugin is active. LearnHarness builds with a native side panel use the host’s resize divider. The keypad adapts to the available width. Text sizes, fonts and colors follow the host theme. The editor is for entering notation. It does not solve equations or plot graphs.

## Compatibility and privacy

- Tested in Chromium with the [0.8.0 plugin manager](https://github.com/amosblomqvist/learnharness/blob/v0.8.0/components/plugin-manager.ts) and native text input in a test harness. Full desktop builds and third-party editors may behave differently.
- The plugin renders equations inside the host’s contenteditable draft using its source-preserving token convention. It listens for edits and restores plain LaTeX on disable. This integration depends on the current draft DOM and can break if LearnHarness changes its editor.
- The [session API](https://github.com/amosblomqvist/learnharness/blob/v0.8.0/docs/plugin-view-context.md) provides read-only drafts. Insert sends a plain-text paste event to the visible [PathInput](https://github.com/amosblomqvist/learnharness/blob/v0.8.0/components/path-input.tsx). If the destination is ambiguous, click the intended draft first. If an editor does not accept insertion, use Copy and paste manually.
- The plugin bundles [MathLive](https://github.com/arnog/mathlive), [KaTeX](https://github.com/KaTeX/KaTeX) and math fonts locally. It has no backend or telemetry. Closing the panel or leaving a session discards the editor draft. LearnHarness manages any content you insert or submit.

## Development

Use Node 24 and npm. Run `npm ci` and `npm run build` to generate `dist/`. Run `npm run package` to rebuild and write the installable ZIP and checksum to `releases/`. For a standalone browser preview with Copy, run `node build.mjs --preview` and open `Math-Input.html`.

```sh
export CHROMIUM=/path/to/chromium
npm test
git clone --branch v0.8.0 --depth 1 https://github.com/amosblomqvist/learnharness.git ../learnharness-0.8.0
export LEARNHARNESS=../learnharness-0.8.0
RELEASE_MANAGER=1 npm test
node check-package.mjs releases/math-input-1.3.0.zip
```

The first test uses a simulated side panel. The optional `SHOTS=1` flag captures screenshots from the test fixture. The second uses the tagged release’s plugin manager, shortcut validator, text field, history and token parser. Unrelated submission services and chip views are stubbed. The final command checks the ZIP with LearnHarness’s archive and manifest readers and compares the executable with the local build.

## License

[MIT](LICENSE). The generated bundle includes notices for MathLive and KaTeX.
