using Microsoft.VisualBasic;
using Siam.Game.Actions;
using Siam.Game.Engine;
using Siam.Game.Models;
using Xunit;

namespace Siam.Tests
{
    public class GameEngineTests
    {
        [Fact]
        public void OneAnimal_CannotPush_OneMountain()
        {
            var state = GameState.CreateInitial();
            var engine = new GameEngine();

            state.Board[2, 0] = new Piece
            {
                Type = PieceType.Elephant,
                Owner = PlayerSide.Elephant,
                Facing = Direction.East
            };

            var action = new MoveAction
            {
                From = new Position(2, 0),
                To = new Position(2, 1)
            };

            Assert.Throws<Exception>(() => engine.ApplyAction(state, action));
        }

        [Fact]
        public void TwoAnimals_CanPush_OneMountain()
        {
            var state = new GameState();
            var engine = new GameEngine();

            state.Board[2, 0] = new Piece
            {
                Type = PieceType.Elephant,
                Owner = PlayerSide.Elephant,
                Facing = Direction.East
            };

            state.Board[2, 1] = new Piece
            {
                Type = PieceType.Elephant,
                Owner = PlayerSide.Elephant,
                Facing = Direction.East
            };

            state.Board[2, 2] = new Piece { Type = PieceType.Mountain };

            var action = new MoveAction
            {
                From = new Position(2, 1),
                To = new Position(2, 2)
            };

            var result = engine.ApplyAction(state, action);

            Assert.NotNull(result.Board[2, 3]);
        }

        [Fact]
        public void Enter_CanPush()
        {
            var state = GameState.CreateInitial();
            var engine = new GameEngine();

            var action = new EnterAction
            {
                Position = new Position(2, 0),
                Facing = Direction.East
            };

            var result = engine.ApplyAction(state, action);

            Assert.NotNull(result.Board[2, 1]);
        }

        [Fact]
        public void PushingMountainOffBoard_WinsGame()
        {
            var state = new GameState();
            var engine = new GameEngine();

            state.Board[2, 2] = new Piece { Type = PieceType.Mountain };

            state.Board[2, 1] = new Piece
            {
                Type = PieceType.Elephant,
                Owner = PlayerSide.Elephant,
                Facing = Direction.East
            };

            state.Board[2, 0] = new Piece
            {
                Type = PieceType.Elephant,
                Owner = PlayerSide.Elephant,
                Facing = Direction.East
            };

            var action = new MoveAction
            {
                From = new Position(2, 1),
                To = new Position(2, 2)
            };

            var result = engine.ApplyAction(state, action);

            Assert.Equal(PlayerSide.Elephant, result.Winner);
        }
    }
}