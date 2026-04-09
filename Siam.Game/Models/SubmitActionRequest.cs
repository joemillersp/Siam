using Siam.Game.Models;

namespace Siam.Api.Models;

public class SubmitActionRequest
{
    public string ActionType { get; set; } = string.Empty;

    public Position? From { get; set; }
    public Position? To { get; set; }
    public Position? Position { get; set; }
    public Direction? Facing { get; set; }
}