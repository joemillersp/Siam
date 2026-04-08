using Siam.Game.Models;

namespace Siam.Game.Actions;

public class EnterAction : GameAction
{
    public Position Position { get; set; } = default!;
    public Direction Facing { get; set; }
}