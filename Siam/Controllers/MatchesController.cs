using Microsoft.AspNetCore.Mvc;
using Siam.Api.Models;
using Siam.Api.Services;
using Siam.Game.Actions;
using Siam.Game.Engine;

namespace Siam.Api.Controllers;

[ApiController]
[Route("matches")]
public class MatchesController : ControllerBase
{
    private readonly InMemoryMatchStore _store;
    private readonly GameEngine _engine;

    public MatchesController(InMemoryMatchStore store, GameEngine engine)
    {
        _store = store;
        _engine = engine;
    }

    [HttpPost]
    public IActionResult CreateMatch()
    {
        var match = _store.Create();
        return Ok(CreateResponse(match));
    }

    [HttpGet("{id:guid}")]
    public IActionResult GetMatch(Guid id)
    {
        var match = _store.Get(id);

        if (match == null)
            return NotFound();

        lock (match)
            return Ok(CreateResponse(match));
    }

    [HttpPost("{id:guid}/actions")]
    public IActionResult SubmitAction(Guid id, [FromBody] SubmitActionRequest request)
    {
        var match = _store.Get(id);

        if (match == null)
            return NotFound();

        lock (match)
        {
            try
            {
                var action = MapAction(request);
                // A rejected action must not leave a partially modified live match.
                match.State = _engine.ApplyAction(match.State.Clone(), action);
                return Ok(CreateResponse(match));
            }
            catch (Exception ex)
            {
                return BadRequest(new { error = ex.Message });
            }
        }
    }

    private object CreateResponse(Match match)
    {
        var state = match.State.Clone();
        return new
        {
            match.Id,
            State = state,
            LegalActions = _engine.GetLegalActions(state).Select(ToRequest).ToArray()
        };
    }

    private static SubmitActionRequest ToRequest(GameAction action) => action switch
    {
        EnterAction a => new() { ActionType = "enter", Position = a.Position, Facing = a.Facing },
        MoveAction a => new() { ActionType = "move", From = a.From, To = a.To },
        RotateAction a => new() { ActionType = "rotate", Position = a.Position, Facing = a.Facing },
        MoveAndRotateAction a => new()
        {
            ActionType = "moveandrotate", From = a.From, To = a.To, Facing = a.Facing
        },
        _ => throw new InvalidOperationException("Unknown action")
    };

    private static GameAction MapAction(SubmitActionRequest request)
    {
        return request.ActionType.ToLower() switch
        {
            "enter" => new EnterAction
            {
                Position = request.Position ?? throw new Exception("Position required"),
                Facing = request.Facing ?? throw new Exception("Facing required")
            },
            "move" => new MoveAction
            {
                From = request.From ?? throw new Exception("From required"),
                To = request.To ?? throw new Exception("To required")
            },
            "rotate" => new RotateAction
            {
                Position = request.Position ?? throw new Exception("Position required"),
                Facing = request.Facing ?? throw new Exception("Facing required")
            },
            "moveandrotate" => new MoveAndRotateAction
            {
                From = request.From ?? throw new Exception("From required"),
                To = request.To ?? throw new Exception("To required"),
                Facing = request.Facing ?? throw new Exception("Facing required")
            },
            _ => throw new Exception("Unknown action type")
        };
    }
}
