namespace Siam.Game.Models;

public class GameState
{
    public Piece?[,] Board { get; set; } = new Piece?[5, 5];

    public PlayerSide CurrentPlayer { get; set; } = PlayerSide.Elephant;

    public static GameState CreateInitial()
    {
        var state = new GameState();

        // middle row (row index 2)
        state.Board[2, 1] = new Piece { Type = PieceType.Mountain };
        state.Board[2, 2] = new Piece { Type = PieceType.Mountain };
        state.Board[2, 3] = new Piece { Type = PieceType.Mountain };

        return state;
    }

    public PlayerSide? Winner { get; set; }
}