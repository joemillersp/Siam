using Siam.Game.Models;

namespace Siam.Game.Actions;

public class MoveAction : GameAction
{
    public Position From { get; set; } = default!;
    public Position To { get; set; } = default!;
}