using Siam.Game.Models;

namespace Siam.Game.Actions;

public class MoveAndRotateAction : GameAction
{
    public Position From { get; set; } = default!;
    public Position To { get; set; } = default!;
    public Direction Facing { get; set; }
}