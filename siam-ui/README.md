# Siam UI

React + TypeScript board for the Siam API, with a tilted WebGL board and original low-poly elephant, rhino, and mountain models. Rendering uses browser APIs with no additional packages or downloaded assets. A flat, playable board is used when WebGL is unavailable.

Hover a piece to see legal destinations, then drag or click to prepare a move. The model turns as you choose its facing; compass labels show the board directions. Confirm the move to finish the turn. Reserve trays contain only the remaining pieces.

## Run

Use [Start-Siam.cmd](../Start-Siam.cmd) from the repository root, or open the repository in VS Code and press **F5** with **Play Siam** selected. See the [main README](../README.md) for prerequisites, stopping the servers, and tests. These launch paths use existing dependencies and never install packages automatically.

For manual development with dependencies already present, start the API using `dotnet run --project Siam --no-restore --launch-profile http` from the repository root, then run `npm run dev` from this folder. Vite listens on `http://127.0.0.1:5173` and proxies `/matches` to `http://127.0.0.1:5256`.
