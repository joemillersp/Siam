# Siam

A C# implementation of a two-player board game. Elephants and rhinos enter a five-by-five board and try to push a mountain off the edge. Facing matters. A piece behind a push can lend support, while one facing the other way can resist.

## Try a turn

1. With the .NET 8 SDK installed, run `dotnet test Siam.sln`.
2. Start the API with `dotnet run --project Siam --launch-profile https`. Use a trusted local ASP.NET development certificate.
3. In a second terminal, open `siam-ui`, run `npm ci` and `npm run dev`, then open the Vite URL.
4. Select **New Match**, then **Submit Action**. The example places an elephant on the west edge. The board redraws and the turn passes to Rhino.

The API also accepts the requests in [Siam.http](Siam/Siam.http). Matches live in memory and expire when the server restarts.

## Read the implementation

- [Game engine](Siam.Game/Engine/GameEngine.cs) applies turns, calculates pushing force and resolves pieces leaving the board.
- [Rule tests](Siam.Tests/GameEngineTests.cs) cover resistance, sideways pieces, piece limits and winning moves.
- [Match API](Siam/Controllers/MatchesController.cs) creates matches and translates HTTP requests into game actions.
