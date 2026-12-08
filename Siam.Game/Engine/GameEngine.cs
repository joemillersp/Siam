using Siam.Game.Models;
using Siam.Game.Actions;

namespace Siam.Game.Engine;

public class GameEngine
{
    // Validate previews with the same rules as submitted turns, on isolated boards.
    public IReadOnlyList<GameAction> GetLegalActions(GameState state)
    {
        if (state.Winner != null)
            return Array.Empty<GameAction>();

        var legalActions = new List<GameAction>();
        foreach (var candidate in GetCandidates(state))
        {
            try
            {
                ApplyAction(state.Clone(), candidate);
                legalActions.Add(candidate);
            }
            catch (Exception ex) when (ex.GetType() == typeof(Exception))
            {
                // The engine rejects this candidate. Unexpected runtime errors still surface.
            }
        }

        return legalActions;
    }

    private IEnumerable<GameAction> GetCandidates(GameState state)
    {
        var directions = Enum.GetValues<Direction>();
        for (var row = 0; row < 5; row++)
        {
            for (var col = 0; col < 5; col++)
            {
                var position = new Position(row, col);
                if (IsEdge(position))
                {
                    foreach (var direction in directions)
                    {
                        if (IsFacingIntoBoard(position, direction))
                            yield return new EnterAction { Position = position, Facing = direction };
                    }
                }

                var piece = state.Board[row][col];
                if (piece?.Owner != state.CurrentPlayer)
                    continue;

                foreach (var direction in directions)
                {
                    if (direction != piece.Facing)
                        yield return new RotateAction { Position = position, Facing = direction };

                    var destination = GetNextPosition(position, direction);
                    if (!IsInBounds(destination))
                        continue;

                    yield return new MoveAction { From = position, To = destination };
                    foreach (var facing in directions)
                    {
                        if (facing != piece.Facing)
                            yield return new MoveAndRotateAction
                            {
                                From = position,
                                To = destination,
                                Facing = facing
                            };
                    }
                }
            }
        }
    }

    public GameState ApplyAction(GameState state, GameAction action)
    {
        if (state.Winner != null)
            throw new Exception("Game is already over");

        return action switch
        {
            EnterAction a => ApplyEnter(state, a),
            MoveAction a => ApplyMove(state, a),
            RotateAction a => ApplyRotate(state, a),
            MoveAndRotateAction a => ApplyMoveAndRotate(state, a),
            _ => throw new Exception("Unknown action")
        };
    }


    /*
    * Action Handlers
    */
    private GameState ApplyEnter(GameState state, EnterAction action)
    {
        var pos = action.Position;

        if (!IsEdge(pos))
            throw new Exception("Must enter from edge");

        if (!IsFacingIntoBoard(pos, action.Facing))
            throw new Exception("Must face into board");

        if (CountPiecesOnBoard(state, state.CurrentPlayer) >= 5)
            throw new Exception("No pieces remaining to enter");

        var piece = new Piece
        {
            Type = state.CurrentPlayer == PlayerSide.Elephant
                ? PieceType.Elephant
                : PieceType.Rhino,
            Owner = state.CurrentPlayer,
            Facing = action.Facing
        };

        if (state.Board[pos.Row][pos.Col] != null)
        {
            var newState = ApplyEnterPush(state, pos, action.Facing, piece);
            SwitchTurn(newState);
            return newState;
        }

        state.Board[pos.Row][pos.Col] = piece;

        SwitchTurn(state);
        return state;
    }
    private GameState ApplyEnterPush(GameState state, Position entryPos, Direction direction, Piece enteringPiece)
    {
        var line = GetLineIncludingStart(state, entryPos, direction);
        var force = CalculateForce(enteringPiece, line, direction);

        if (force <= 0)
            throw new Exception("Push not strong enough");

        ShiftLineFromEntry(state, entryPos, direction, line, enteringPiece);

        return state;
    }

    private GameState ApplyMove(GameState state, MoveAction action)
    {
        var from = action.From;
        var to = action.To;

        var piece = state.Board[from.Row][from.Col];

        if (piece == null)
            throw new Exception("No piece at source");

        if (piece.Owner != state.CurrentPlayer)
            throw new Exception("Not your piece");

        if (!IsAdjacent(from, to))
            throw new Exception("Must move 1 square");

        // attempt push only if moving into the square directly in front
        if (state.Board[to.Row][to.Col] != null)
        {
            if (piece.Facing == null)
                throw new Exception("Piece has no facing");

            var forward = GetNextPosition(from, piece.Facing.Value);

            if (to != forward)
                throw new Exception("Can only push forward");

            var newState = ApplyPush(state, from, piece.Facing.Value);
            SwitchTurn(newState);
            return newState;
        }

        // normal move
        state.Board[to.Row][to.Col] = piece;
        state.Board[from.Row][from.Col] = null;

        SwitchTurn(state);
        return state;
    }

    private GameState ApplyRotate(GameState state, RotateAction action)
    {
        var piece = state.Board[action.Position.Row][action.Position.Col];

        if (piece == null)
            throw new Exception("No piece at position");

        if (piece.Owner != state.CurrentPlayer)
            throw new Exception("Not your piece");

        if (piece.Type == PieceType.Mountain)
            throw new Exception("Mountains cannot rotate");

        piece.Facing = action.Facing;

        SwitchTurn(state);
        return state;
    }

    private GameState ApplyMoveAndRotate(GameState state, MoveAndRotateAction action)
    {
        var from = action.From;
        var to = action.To;

        var piece = state.Board[from.Row][from.Col];

        if (piece == null)
            throw new Exception("No piece at source");

        if (piece.Owner != state.CurrentPlayer)
            throw new Exception("Not your piece");

        if (!IsAdjacent(from, to))
            throw new Exception("Must move 1 square");

        if (state.Board[to.Row][to.Col] != null)
        {
            if (piece.Facing == null)
                throw new Exception("Piece has no facing");

            var forward = GetNextPosition(from, piece.Facing.Value);

            if (to != forward)
                throw new Exception("Can only push forward");

            ApplyPush(state, from, piece.Facing.Value);

            var movedPiece = state.Board[to.Row][to.Col];
            if (movedPiece == null)
                throw new Exception("Expected moved piece after push");

            movedPiece.Facing = action.Facing;

            SwitchTurn(state);
            return state;
        }

        state.Board[to.Row][to.Col] = piece;
        state.Board[from.Row][from.Col] = null;
        piece.Facing = action.Facing;

        SwitchTurn(state);
        return state;
    }

    private GameState ApplyPush(GameState state, Position start, Direction direction)
    {
        var pushingPiece = state.Board[start.Row][start.Col];

        if (pushingPiece == null)
            throw new Exception("No pushing piece at start");

        var line = GetLine(state, start, direction);
        var force = CalculateForce(pushingPiece, line, direction);
        force += CountSupportBehind(state, start, direction);

        if (force <= 0)
            throw new Exception("Push not strong enough");

        ShiftLine(state, start, direction, line);

        return state;
    }

    private void ShiftLine(GameState state, Position start, Direction direction, List<(Position pos, Piece piece)> line)
    {
        var pushingPiece = state.Board[start.Row][start.Col];

        if (pushingPiece == null || pushingPiece.Owner == null)
            throw new Exception("No pushing piece at start");

        for (int i = line.Count - 1; i >= 0; i--)
        {
            var (pos, piece) = line[i];
            var next = GetNextPosition(pos, direction);

            if (IsInBounds(next))
            {
                state.Board[next.Row][next.Col] = piece;
            }
            else
            {
                HandleEjectedPiece(state, piece, pushingPiece.Owner.Value);
            }

            state.Board[pos.Row][pos.Col] = null;
        }

        var first = GetNextPosition(start, direction);
        state.Board[first.Row][first.Col] = pushingPiece;
        state.Board[start.Row][start.Col] = null;
    }

    /*
    * Push Logic
    */

    private List<(Position pos, Piece piece)> GetLine(GameState state, Position start, Direction dir)
    {
        var result = new List<(Position, Piece)>();

        var current = GetNextPosition(start, dir);

        while (IsInBounds(current))
        {
            var piece = state.Board[current.Row][current.Col];

            if (piece == null)
                break;

            result.Add((current, piece));
            current = GetNextPosition(current, dir);
        }

        return result;
    }

    private int CalculateForce(Piece pushingPiece, List<(Position pos, Piece piece)> line, Direction dir)
    {
        int force = 1; // pushing piece

        foreach (var (_, piece) in line)
        {
            if (piece.Type == PieceType.Mountain)
            {
                force -= 1;
            }
            else if (piece.Facing == dir)
            {
                force += 1;
            }
            else if (piece.Facing == Opposite(dir))
            {
                force -= 1;
            }
            // sideways = 0
        }

        return force;
    }


    /*
     * General Helpers
     */
    private bool IsAdjacent(Position a, Position b)
    {
        int dr = Math.Abs(a.Row - b.Row);
        int dc = Math.Abs(a.Col - b.Col);
        return (dr + dc) == 1;
    }

    private bool IsEdge(Position p)
    {
        return p.Row == 0 || p.Row == 4 || p.Col == 0 || p.Col == 4;
    }

    private bool IsFacingIntoBoard(Position p, Direction d)
    {
        return (p.Row == 0 && d == Direction.South) ||
               (p.Row == 4 && d == Direction.North) ||
               (p.Col == 0 && d == Direction.East) ||
               (p.Col == 4 && d == Direction.West);
    }

    private void SwitchTurn(GameState state)
    {
        state.CurrentPlayer = state.CurrentPlayer == PlayerSide.Elephant
            ? PlayerSide.Rhino
            : PlayerSide.Elephant;
    }

    private Position GetNextPosition(Position pos, Direction dir)
    {
        return dir switch
        {
            Direction.North => new Position(pos.Row - 1, pos.Col),
            Direction.South => new Position(pos.Row + 1, pos.Col),
            Direction.East => new Position(pos.Row, pos.Col + 1),
            Direction.West => new Position(pos.Row, pos.Col - 1),
            _ => throw new Exception("Invalid direction")
        };
    }

    private bool IsInBounds(Position pos)
    {
        return pos.Row >= 0 && pos.Row < 5 && pos.Col >= 0 && pos.Col < 5;
    }

    private List<(Position pos, Piece piece)> GetLineIncludingStart(GameState state, Position start, Direction dir)
    {
        var result = new List<(Position, Piece)>();
        var current = start;

        while (IsInBounds(current))
        {
            var piece = state.Board[current.Row][current.Col];

            if (piece == null)
                break;

            result.Add((current, piece));
            current = GetNextPosition(current, dir);
        }

        return result;
    }

    private void ShiftLineFromEntry(
        GameState state,
        Position entryPos,
        Direction direction,
        List<(Position pos, Piece piece)> line,
        Piece enteringPiece)
    {
        if (enteringPiece.Owner == null)
            throw new Exception("Entering piece must have an owner");

        for (int i = line.Count - 1; i >= 0; i--)
        {
            var (pos, piece) = line[i];
            var next = GetNextPosition(pos, direction);

            if (IsInBounds(next))
            {
                state.Board[next.Row][next.Col] = piece;
            }
            else
            {
                HandleEjectedPiece(state, piece, enteringPiece.Owner.Value);
            }

            state.Board[pos.Row][pos.Col] = null;
        }

        state.Board[entryPos.Row][entryPos.Col] = enteringPiece;
    }

    private void HandleEjectedPiece(GameState state, Piece piece, PlayerSide pushingSide)
    {
        if (piece.Type == PieceType.Mountain)
        {
            state.Winner = pushingSide;
        }
    }

    private Direction Opposite(Direction dir)
    {
        return dir switch
        {
            Direction.North => Direction.South,
            Direction.South => Direction.North,
            Direction.East => Direction.West,
            Direction.West => Direction.East,
            _ => throw new Exception("Invalid direction")
        };
    }

    private int CountSupportBehind(GameState state, Position start, Direction dir)
    {
        int support = 0;
        var current = GetNextPosition(start, Opposite(dir));

        while (IsInBounds(current))
        {
            var piece = state.Board[current.Row][current.Col];

            if (piece == null)
                break;

            if (piece.Facing == dir)
                support++;
            else
                break;

            current = GetNextPosition(current, Opposite(dir));
        }

        return support;
    }

    private int CountPiecesOnBoard(GameState state, PlayerSide side)
    {
        int count = 0;

        for (int r = 0; r < 5; r++)
        {
            for (int c = 0; c < 5; c++)
            {
                var piece = state.Board[r][c];
                if (piece != null && piece.Owner == side)
                {
                    count++;
                }
            }
        }
        return count;
    }
}
