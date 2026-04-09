using Siam.Game.Models;

namespace Siam.Api.Models;

public class Match
{
    public Guid Id { get; set; }
    public GameState State { get; set; } = new();
}