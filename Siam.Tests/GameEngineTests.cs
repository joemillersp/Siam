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

            state.Board[2][0] = new Piece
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

            state.Board[2][0] = new Piece
            {
                Type = PieceType.Elephant,
                Owner = PlayerSide.Elephant,
                Facing = Direction.East
            };

            state.Board[2][1] = new Piece
            {
                Type = PieceType.Elephant,
                Owner = PlayerSide.Elephant,
                Facing = Direction.East
            };

            state.Board[2][2] = new Piece { Type = PieceType.Mountain };

            var action = new MoveAction
            {
                From = new Position(2, 1),
                To = new Position(2, 2)
            };

            var result = engine.ApplyAction(state, action);

            Assert.NotNull(result.Board[2][3]);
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

            Assert.NotNull(result.Board[2][1]);
        }

        [Fact]
        public void PushingMountainOffBoard_WinsGame()
        {
            var state = new GameState();
            var engine = new GameEngine();

            state.Board[2][2] = new Piece
            {
                Type = PieceType.Elephant,
                Owner = PlayerSide.Elephant,
                Facing = Direction.East
            };

            state.Board[2][3] = new Piece
            {
                Type = PieceType.Elephant,
                Owner = PlayerSide.Elephant,
                Facing = Direction.East
            };

            state.Board[2][4] = new Piece
            {
                Type = PieceType.Mountain
            };

            var action = new MoveAction
            {
                From = new Position(2, 3),
                To = new Position(2, 4)
            };

            var result = engine.ApplyAction(state, action);

            Assert.Equal(PlayerSide.Elephant, result.Winner);
        }

        [Fact]
        public void CannotEnterWhenFivePiecesAlreadyOnBoard()
        {
            var state = new GameState();
            var engine = new GameEngine();

            state.Board[0][0] = new Piece { Type = PieceType.Elephant, Owner = PlayerSide.Elephant, Facing = Direction.South };
            state.Board[0][1] = new Piece { Type = PieceType.Elephant, Owner = PlayerSide.Elephant, Facing = Direction.South };
            state.Board[0][2] = new Piece { Type = PieceType.Elephant, Owner = PlayerSide.Elephant, Facing = Direction.South };
            state.Board[0][3] = new Piece { Type = PieceType.Elephant, Owner = PlayerSide.Elephant, Facing = Direction.South };
            state.Board[0][4] = new Piece { Type = PieceType.Elephant, Owner = PlayerSide.Elephant, Facing = Direction.South };

            var action = new EnterAction
            {
                Position = new Position(4, 0),
                Facing = Direction.North
            };

            Assert.Throws<Exception>(() => engine.ApplyAction(state, action));
        }

        [Fact]
        public void CannotActAfterWin()
        {
            var state = new GameState
            {
                Winner = PlayerSide.Elephant
            };

            var engine = new GameEngine();

            var action = new RotateAction
            {
                Position = new Position(0, 0),
                Facing = Direction.East
            };

            Assert.Throws<Exception>(() => engine.ApplyAction(state, action));
        }

        [Fact]
        public void SidewaysPiece_DoesNotAddSupport()
        {
            var state = new GameState();
            var engine = new GameEngine();

            state.Board[2][0] = new Piece
            {
                Type = PieceType.Elephant,
                Owner = PlayerSide.Elephant,
                Facing = Direction.North
            };

            state.Board[2][1] = new Piece
            {
                Type = PieceType.Elephant,
                Owner = PlayerSide.Elephant,
                Facing = Direction.East
            };

            state.Board[2][2] = new Piece
            {
                Type = PieceType.Mountain
            };

            var action = new MoveAction
            {
                From = new Position(2, 1),
                To = new Position(2, 2)
            };

            Assert.Throws<Exception>(() => engine.ApplyAction(state, action));
        }

        [Fact]
        public void OpposingPiece_ResistsPush()
        {
            var state = new GameState();
            var engine = new GameEngine();

            state.Board[2][1] = new Piece
            {
                Type = PieceType.Elephant,
                Owner = PlayerSide.Elephant,
                Facing = Direction.East
            };

            state.Board[2][2] = new Piece
            {
                Type = PieceType.Rhino,
                Owner = PlayerSide.Rhino,
                Facing = Direction.West
            };

            var action = new MoveAction
            {
                From = new Position(2, 1),
                To = new Position(2, 2)
            };

            Assert.Throws<Exception>(() => engine.ApplyAction(state, action));
        }

        [Fact]
        public void MoveAndRotate_ChangesPositionFacingAndTurn()
        {
            var state = new GameState();
            var engine = new GameEngine();

            state.Board[2][2] = new Piece
            {
                Type = PieceType.Elephant,
                Owner = PlayerSide.Elephant,
                Facing = Direction.East
            };

            var action = new MoveAndRotateAction
            {
                From = new Position(2, 2),
                To = new Position(2, 3),
                Facing = Direction.North
            };

            var result = engine.ApplyAction(state, action);

            Assert.Null(result.Board[2][2]);
            Assert.NotNull(result.Board[2][3]);
            Assert.Equal(Direction.North, result.Board[2][3]!.Facing);
            Assert.Equal(PlayerSide.Rhino, result.CurrentPlayer);
        }

        [Fact]
        public void EnterPush_CanEjectMountainAndWin()
        {
            var state = new GameState();
            var engine = new GameEngine();

            state.Board[2][0] = new Piece
            {
                Type = PieceType.Elephant,
                Owner = PlayerSide.Elephant,
                Facing = Direction.East
            };

            state.Board[2][1] = new Piece
            {
                Type = PieceType.Elephant,
                Owner = PlayerSide.Elephant,
                Facing = Direction.East
            };

            state.Board[2][2] = new Piece
            {
                Type = PieceType.Elephant,
                Owner = PlayerSide.Elephant,
                Facing = Direction.East
            };

            state.Board[2][3] = new Piece
            {
                Type = PieceType.Elephant,
                Owner = PlayerSide.Elephant,
                Facing = Direction.East
            };

            state.Board[2][4] = new Piece
            {
                Type = PieceType.Mountain
            };

            var action = new EnterAction
            {
                Position = new Position(2, 0),
                Facing = Direction.East
            };

            var result = engine.ApplyAction(state, action);

            Assert.Equal(PlayerSide.Elephant, result.Winner);
        }
    }
}
