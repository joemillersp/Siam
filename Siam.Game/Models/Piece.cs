using Siam.Game.Models;

public class Piece
{
    public PieceType Type { get; set; }
    public PlayerSide? Owner { get; set; } // null for mountains
    public Direction? Facing { get; set; } // null for mountains
}