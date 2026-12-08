namespace Siam.Game.Models;

public class GameState
{
    public Piece?[][] Board { get; set; } =
    [
        new Piece?[5],
        new Piece?[5],
        new Piece?[5],
        new Piece?[5],
        new Piece?[5]
    ];

    public PlayerSide CurrentPlayer { get; set; } = PlayerSide.Elephant;
    public PlayerSide? Winner { get; set; }

    public GameState Clone() => new()
    {
        CurrentPlayer = CurrentPlayer,
        Winner = Winner,
        Board = Board.Select(row => row.Select(piece => piece == null ? null : new Piece
        {
            Type = piece.Type,
            Owner = piece.Owner,
            Facing = piece.Facing
        }).ToArray()).ToArray()
    };

    public static GameState CreateInitial()
    {
        var state = new GameState();

        state.Board[2][1] = new Piece { Type = PieceType.Mountain };
        state.Board[2][2] = new Piece { Type = PieceType.Mountain };
        state.Board[2][3] = new Piece { Type = PieceType.Mountain };

        return state;
    }
}
