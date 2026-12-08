# Siam

A C# implementation of a two-player board game. Elephants and rhinos enter a five-by-five board and try to push a mountain off the edge. Facing matters. A piece behind a push can lend support, while one facing the other way can resist.

## Play on Windows

Double-click [Start-Siam.cmd](Start-Siam.cmd). It builds the API, starts both servers, waits until they are ready, and opens the game at <http://127.0.0.1:5173>. Keep the launcher window open while playing. Press **Ctrl+C** or close that window to stop its servers. Closing only the browser leaves the game running.

The launcher uses the existing .NET SDK, .NET 8 runtime, Node.js, cached NuGet packages, and `siam-ui/node_modules`. It never installs dependencies or restores packages automatically. If a prerequisite is missing, it stops with an explanation. Startup errors remain visible; server logs are saved in the ignored `.siam` directory. Ports **5256** (API) and **5173** (UI) must be free. Both servers listen only on this computer, and no development certificate is needed.

Select **New match**, then hover over an animal on the board or in reserve to see its legal destinations. Drag it onto a highlighted square, choose its facing, and use **Place**, **Move**, or **Push** to complete the turn. You can also click a piece and destination, or click a board animal to **Rotate** it. A drop prepares a preview; **Cancel** discards it, and illegal drops leave the board unchanged. Reserve trays show only the pieces remaining. Each completed action passes the turn to the other player. Legal choices come from the same engine that applies turns.

The board uses a fixed tilted 3D view with original low-poly animals and mountains, inspired by the sculpted pieces in [Ferti's Siam](https://www.ferti-games.com/siam-travel). The compass labels and the animal's trunk or horn show its facing. Facing changes appear in the move preview. Rendering runs locally in WebGL without extra dependencies; browsers without WebGL use the flat board.

## Run with F5 in VS Code

Open this repository folder in VS Code and press **F5** with **Play Siam** selected. The launch configuration starts both servers and opens Microsoft Edge using VS Code's built-in JavaScript debugger; it does not install an extension. **Shift+F5** stops debugging and both servers. This configuration supports browser/TypeScript breakpoints; it does not attach a C# debugger to the API. Do not start the double-click launcher and F5 session at the same time.

If a debug launch is cancelled, run **Tasks: Run Task → Siam: stop** or close the **Siam: start** task terminal to stop its servers. The Windows job also cleans up server processes if that terminal is terminated.

## Test using existing dependencies

From the repository root, run:

```powershell
dotnet test Siam.sln --no-restore
npm --prefix siam-ui test
npm --prefix siam-ui run build
```

These commands use the dependencies already available locally. The launch scripts and VS Code configuration make no changes to GitHub visibility and do not publish or push the repository.

The API also accepts the requests in [Siam.http](Siam/Siam.http). Matches live in memory and expire when the server restarts.

## Read the implementation

- [Game engine](Siam.Game/Engine/GameEngine.cs) applies turns, calculates pushing force and resolves pieces leaving the board.
- [Rule tests](Siam.Tests/GameEngineTests.cs) cover resistance, sideways pieces, piece limits and winning moves.
- [Match API](Siam/Controllers/MatchesController.cs) creates matches and translates HTTP requests into game actions.
