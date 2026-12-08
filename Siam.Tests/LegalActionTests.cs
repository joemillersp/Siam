using System.Text.Json;
using Siam.Game.Actions;
using Siam.Game.Engine;
using Siam.Game.Models;

namespace Siam.Tests;

public class LegalActionTests
{
    private readonly GameEngine _engine = new();

    [Fact]
    public void InitialBoard_OffersTwentyInwardEntries_AndDoesNotChangeState()
    {
        var state = GameState.CreateInitial();
        var before = JsonSerializer.Serialize(state);

        var actions = _engine.GetLegalActions(state);

        Assert.Equal(20, actions.Count);
        Assert.All(actions, action => Assert.IsType<EnterAction>(action));
        Assert.Equal(2, actions.OfType<EnterAction>().Count(a => a.Position == new Position(0, 0)));
        Assert.Equal(before, JsonSerializer.Serialize(state));
    }

    [Fact]
    public void SelectingAnimal_OffersMovesAndChangedFacings_OnlyForCurrentPlayer()
    {
        var state = new GameState();
        state.Board[1][1] = Animal(PlayerSide.Elephant, Direction.East);
        state.Board[3][3] = Animal(PlayerSide.Rhino, Direction.West);

        var actions = _engine.GetLegalActions(state);

        Assert.Equal(3, actions.OfType<RotateAction>().Count());
        Assert.Equal(4, actions.OfType<MoveAction>().Count());
        Assert.Equal(12, actions.OfType<MoveAndRotateAction>().Count());
        Assert.All(actions.OfType<RotateAction>(), action =>
        {
            Assert.Equal(new Position(1, 1), action.Position);
            Assert.NotEqual(Direction.East, action.Facing);
        });
        Assert.All(actions.OfType<MoveAndRotateAction>(), action =>
        {
            Assert.Equal(new Position(1, 1), action.From);
            Assert.NotEqual(Direction.East, action.Facing);
        });
    }

    [Fact]
    public void WeakPush_IsAbsentUntilSupportIsAvailable()
    {
        var state = new GameState();
        state.Board[2][2] = Animal(PlayerSide.Elephant, Direction.East);
        state.Board[2][3] = new Piece { Type = PieceType.Mountain };
        var destination = new Position(2, 3);

        var unsupported = _engine.GetLegalActions(state);
        Assert.DoesNotContain(unsupported.OfType<MoveAction>(), a => a.To == destination);
        Assert.DoesNotContain(unsupported.OfType<MoveAndRotateAction>(), a => a.To == destination);

        state.Board[2][1] = Animal(PlayerSide.Elephant, Direction.East);
        var supported = _engine.GetLegalActions(state);
        Assert.Contains(supported.OfType<MoveAction>(), a => a.To == destination);
        Assert.Equal(3, supported.OfType<MoveAndRotateAction>().Count(a => a.To == destination));
    }

    [Fact]
    public void OccupiedEntry_IsOfferedOnlyWhenPushCanSucceed()
    {
        var state = new GameState();
        state.Board[2][0] = Animal(PlayerSide.Rhino, Direction.West);
        var edge = new Position(2, 0);

        Assert.DoesNotContain(_engine.GetLegalActions(state).OfType<EnterAction>(), a => a.Position == edge);

        state.Board[2][0]!.Facing = Direction.North;
        Assert.Contains(_engine.GetLegalActions(state).OfType<EnterAction>(),
            a => a.Position == edge && a.Facing == Direction.East);
    }

    [Fact]
    public void FiveAnimals_PreventEntry_ButStillAllowBoardActions()
    {
        var state = new GameState();
        for (var col = 0; col < 5; col++)
            state.Board[0][col] = Animal(PlayerSide.Elephant, Direction.South);

        var actions = _engine.GetLegalActions(state);

        Assert.NotEmpty(actions);
        Assert.Empty(actions.OfType<EnterAction>());
        Assert.NotEmpty(actions.OfType<MoveAction>());
    }

    [Fact]
    public void WinningPush_IsOfferedWithoutChangingBoardOrWinner()
    {
        var state = new GameState();
        state.Board[2][2] = Animal(PlayerSide.Elephant, Direction.East);
        state.Board[2][3] = Animal(PlayerSide.Elephant, Direction.East);
        state.Board[2][4] = new Piece { Type = PieceType.Mountain };
        var before = JsonSerializer.Serialize(state);

        var action = Assert.Single(_engine.GetLegalActions(state).OfType<MoveAction>(),
            a => a.From == new Position(2, 3) && a.To == new Position(2, 4));

        Assert.Equal(before, JsonSerializer.Serialize(state));
        var result = _engine.ApplyAction(state.Clone(), action);
        Assert.Equal(PlayerSide.Elephant, result.Winner);
        Assert.Empty(_engine.GetLegalActions(result));
    }

    [Fact]
    public void WinningEntry_IsOfferedWithoutChangingLivePieces()
    {
        var state = new GameState();
        for (var col = 0; col < 4; col++)
            state.Board[2][col] = Animal(PlayerSide.Elephant, Direction.East);
        state.Board[2][4] = new Piece { Type = PieceType.Mountain };
        var before = JsonSerializer.Serialize(state);

        var action = Assert.Single(_engine.GetLegalActions(state).OfType<EnterAction>(),
            a => a.Position == new Position(2, 0) && a.Facing == Direction.East);

        Assert.Equal(before, JsonSerializer.Serialize(state));
        Assert.Equal(PlayerSide.Elephant, _engine.ApplyAction(state.Clone(), action).Winner);
    }

    [Fact]
    public void AnimalAtCorner_OffersOnlyInBoardMoves()
    {
        var state = new GameState();
        state.Board[0][0] = Animal(PlayerSide.Elephant, Direction.North);

        var moves = _engine.GetLegalActions(state).OfType<MoveAction>().ToArray();

        Assert.Equal(2, moves.Length);
        Assert.Contains(moves, a => a.To == new Position(0, 1));
        Assert.Contains(moves, a => a.To == new Position(1, 0));
    }

    [Fact]
    public void EveryAdvertisedOptionCanBeApplied_AndPreviewsLeaveMatchUntouched()
    {
        var state = GameState.CreateInitial();
        var random = new Random(42);

        for (var turn = 0; turn < 60 && state.Winner == null; turn++)
        {
            var before = JsonSerializer.Serialize(state);
            var actions = _engine.GetLegalActions(state);
            Assert.NotEmpty(actions);

            foreach (var action in actions)
            {
                var result = _engine.ApplyAction(state.Clone(), action);
                Assert.NotEqual(state.CurrentPlayer, result.CurrentPlayer);
                Assert.Equal(before, JsonSerializer.Serialize(state));
            }

            state = _engine.ApplyAction(state, actions[random.Next(actions.Count)]);
        }
    }

    private static Piece Animal(PlayerSide owner, Direction facing) => new()
    {
        Type = owner == PlayerSide.Elephant ? PieceType.Elephant : PieceType.Rhino,
        Owner = owner,
        Facing = facing
    };
}
