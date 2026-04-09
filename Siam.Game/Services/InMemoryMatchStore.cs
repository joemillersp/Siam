using Siam.Api.Models;
using Siam.Game.Models;

namespace Siam.Api.Services;

public class InMemoryMatchStore
{
    private readonly Dictionary<Guid, Match> _matches = new();

    public Match Create()
    {
        var match = new Match
        {
            Id = Guid.NewGuid(),
            State = GameState.CreateInitial()
        };

        _matches[match.Id] = match;
        return match;
    }

    public Match? Get(Guid id)
    {
        _matches.TryGetValue(id, out var match);
        return match;
    }
}